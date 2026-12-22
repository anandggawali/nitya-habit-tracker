import { getDb } from './db.js';
import {
  generateId,
  generateInviteCode,
  generateToken,
  hashPassword,
  sha256,
  verifyPassword
} from './crypto.js';
import { isValidEmail, parseCookies, readJsonBody, sanitizeUser, sendError, sendJson } from './utils.js';

const SESSION_COOKIE = 'nitya_session';
const SESSION_DAYS = 14;

function makeCookieHeader(token, maxAgeSeconds) {
  const secure = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

export function createSession(userId, deviceLabel = 'Web Browser') {
  const db = getDb();
  const rawToken = generateToken(32);
  const tokenHash = sha256(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400 * 1000);
  const id = generateId('ses');
  db.prepare(`
    INSERT INTO Sessions (id, user_id, token_hash, device_label, expires_at, created_at, last_seen_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, userId, tokenHash, String(deviceLabel).slice(0, 80), expires.toISOString(), now.toISOString(), now.toISOString());
  return { rawToken, sessionId: id, expiresAt: expires.toISOString() };
}

export function getAuthUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  let token = cookies[SESSION_COOKIE] || '';
  if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }
  if (!token) return null;

  const db = getDb();
  const tokenHash = sha256(token);
  const row = db.prepare(`
    SELECT s.id AS session_id, s.expires_at, u.*
    FROM Sessions s
    JOIN Users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `).get(tokenHash);

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM Sessions WHERE id = ?').run(row.session_id);
    return null;
  }

  db.prepare('UPDATE Sessions SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), row.session_id);
  return { user: row, sessionId: row.session_id };
}

export function requireAuth(req, res) {
  const auth = getAuthUser(req);
  if (!auth) {
    sendError(res, 401, 'Authentication required', 'UNAUTHORIZED');
    return null;
  }
  return auth;
}

function isValidPin(val) {
  return /^\d{6}$/.test(String(val || '').trim());
}

export async function handleAuthRoute(req, res, pathname) {
  const db = getDb();

  // POST /api/auth/register
  if (req.method === 'POST' && pathname === '/api/auth/register') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim().slice(0, 80);
    const email = String(body.email || '').trim().toLowerCase();
    const pin = String(body.pin ?? body.password ?? '').trim();
    const role = ['user', 'mentor', 'both'].includes(body.role) ? body.role : 'user';
    const language = ['en', 'hi', 'mr'].includes(body.language) ? body.language : 'en';

    if (!name) return sendError(res, 400, 'Please enter your name', 'INVALID_NAME');
    if (!isValidEmail(email)) return sendError(res, 400, 'Please enter a valid email', 'INVALID_EMAIL');
    if (!isValidPin(pin)) return sendError(res, 400, 'PIN must be exactly 6 digits', 'INVALID_PIN');

    const existing = db.prepare('SELECT id FROM Users WHERE email = ?').get(email);
    if (existing) return sendError(res, 409, 'An account with this email already exists', 'EMAIL_EXISTS');

    const id = generateId('usr');
    let inviteCode = generateInviteCode();
    while (db.prepare('SELECT id FROM Users WHERE invite_code = ?').get(inviteCode)) {
      inviteCode = generateInviteCode();
    }
    const now = new Date().toISOString();
    const hash = hashPassword(pin);

    db.prepare(`
      INSERT INTO Users (id, email, password_hash, name, role, language, theme, invite_code, onboarding_done, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'light', ?, 0, ?, ?)
    `).run(id, email, hash, name, role, language, inviteCode, now, now);

    // Link any pending mentor invites sent to this email
    db.prepare(`UPDATE MentorLinks SET mentor_id = ? WHERE lower(mentor_email) = ? AND mentor_id IS NULL`).run(id, email);

    const user = db.prepare('SELECT * FROM Users WHERE id = ?').get(id);
    const deviceLabel = req.headers['user-agent']?.slice(0, 60) || 'Web Browser';
    const { rawToken } = createSession(id, deviceLabel);

    return sendJson(
      res,
      201,
      { user: sanitizeUser(user), token: rawToken },
      { 'Set-Cookie': makeCookieHeader(rawToken, SESSION_DAYS * 86400) }
    );
  }

  // POST /api/auth/login
  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const pin = String(body.pin ?? body.password ?? '').trim();

    if (!email || !pin) return sendError(res, 400, 'Email and 6-digit PIN are required', 'MISSING_CREDENTIALS');
    if (!isValidPin(pin)) return sendError(res, 400, 'PIN must be exactly 6 digits', 'INVALID_PIN');

    const user = db.prepare('SELECT * FROM Users WHERE email = ?').get(email);
    if (!user || !verifyPassword(pin, user.password_hash)) {
      return sendError(res, 401, 'Invalid email or 6-digit PIN', 'INVALID_CREDENTIALS');
    }

    const deviceLabel = req.headers['user-agent']?.slice(0, 60) || 'Web Browser';
    const { rawToken } = createSession(user.id, deviceLabel);

    return sendJson(
      res,
      200,
      { user: sanitizeUser(user), token: rawToken },
      { 'Set-Cookie': makeCookieHeader(rawToken, SESSION_DAYS * 86400) }
    );
  }

  // POST /api/auth/logout
  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const auth = getAuthUser(req);
    if (auth) {
      db.prepare('DELETE FROM Sessions WHERE id = ?').run(auth.sessionId);
    }
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': makeCookieHeader('', 0) });
  }

  // GET /api/auth/me
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const auth = requireAuth(req, res);
    if (!auth) return;
    return sendJson(res, 200, { user: sanitizeUser(auth.user) });
  }

  // POST /api/auth/forgot-password
  if (req.method === 'POST' && pathname === '/api/auth/forgot-password') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) return sendError(res, 400, 'Please enter a valid email', 'INVALID_EMAIL');

    const user = db.prepare('SELECT id, email FROM Users WHERE email = ?').get(email);
    let previewToken = null;
    if (user) {
      const rawToken = generateToken(24);
      const tokenHash = sha256(rawToken);
      const now = new Date();
      const expires = new Date(now.getTime() + 30 * 60 * 1000); // 30 minutes
      db.prepare(`
        INSERT INTO PasswordResets (id, user_id, token_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(generateId('rst'), user.id, tokenHash, expires.toISOString(), now.toISOString());
      // In production send via email; in local/dev expose token preview so full flow is testable
      if (process.env.NODE_ENV !== 'production') {
        previewToken = rawToken;
      }
    }

    return sendJson(res, 200, {
      ok: true,
      message: 'If an account exists for that email, a password reset link has been generated.',
      ...(previewToken ? { demoResetToken: previewToken } : {})
    });
  }

  // POST /api/auth/reset-password (accepts 6-digit PIN)
  if (req.method === 'POST' && pathname === '/api/auth/reset-password') {
    const body = await readJsonBody(req);
    const token = String(body.token || '').trim();
    const newPin = String(body.newPin ?? body.newPassword ?? '').trim();
    if (!token) return sendError(res, 400, 'Reset token is required', 'INVALID_TOKEN');
    if (!isValidPin(newPin)) return sendError(res, 400, 'New PIN must be exactly 6 digits', 'INVALID_PIN');

    const tokenHash = sha256(token);
    const row = db.prepare('SELECT * FROM PasswordResets WHERE token_hash = ? AND used_at IS NULL').get(tokenHash);
    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      return sendError(res, 400, 'Reset token is invalid or expired', 'INVALID_TOKEN');
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE Users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hashPassword(newPin), now, row.user_id);
    db.prepare('UPDATE PasswordResets SET used_at = ? WHERE id = ?').run(now, row.id);
    db.prepare('DELETE FROM Sessions WHERE user_id = ?').run(row.user_id);

    return sendJson(res, 200, { ok: true, message: 'PIN updated successfully. Please sign in.' });
  }

  return false;
}
