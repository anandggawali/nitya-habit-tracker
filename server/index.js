import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb } from './db.js';
import { seedDatabase } from './seed.js';
import { handleAuthRoute } from './auth.js';
import { handleApiRoute } from './routes/api.js';
import { startBackgroundScheduler } from './scheduler.js';
import { sendError } from './utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const PORT = Number(process.env.PORT || 3456);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2'
};

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self';"
  );
}

// Simple in-memory rate limiter for auth endpoints (100 req / 5 min per IP)
const authRateMap = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const entry = authRateMap.get(ip) || { count: 0, start: now };
  if (now - entry.start > windowMs) {
    authRateMap.set(ip, { count: 1, start: now });
    return false;
  }
  entry.count++;
  authRateMap.set(ip, entry);
  return entry.count > 120;
}

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  // Normalize & prevent directory traversal
  const safePath = path.normalize(path.join(PUBLIC_DIR, decodeURIComponent(rel)));
  if (!safePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let filePath = safePath;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback for client routes without file extensions
    if (!path.extname(rel)) {
      filePath = path.join(PUBLIC_DIR, 'index.html');
    } else {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const cacheHeader = ext === '.html' || path.basename(filePath) === 'sw.js'
    ? 'no-cache'
    : 'public, max-age=3600';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheHeader
  });
  fs.createReadStream(filePath).pipe(res);
}

// Initialize DB, ensure translations & demo seed exist
getDb();
seedDatabase(false);
startBackgroundScheduler();

const server = http.createServer(async (req, res) => {
  setSecurityHeaders(res);
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  try {
    if (pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, service: 'nitya-habit-tracker', time: new Date().toISOString() }));
    }

    if (pathname.startsWith('/api/auth/')) {
      const ip = req.socket.remoteAddress || 'local';
      if (isRateLimited(ip)) {
        return sendError(res, 429, 'Too many requests, please wait a moment.', 'RATE_LIMITED');
      }
      const handled = await handleAuthRoute(req, res, pathname);
      if (handled !== false) return;
      return sendError(res, 404, 'Auth endpoint not found', 'NOT_FOUND');
    }

    if (pathname.startsWith('/api/')) {
      const handled = await handleApiRoute(req, res, urlObj);
      if (handled !== false) return;
      return sendError(res, 404, 'API endpoint not found', 'NOT_FOUND');
    }

    serveStatic(req, res, pathname);
  } catch (err) {
    if (err.message === 'INVALID_JSON') return sendError(res, 400, 'Invalid JSON payload', 'INVALID_JSON');
    if (err.message === 'PAYLOAD_TOO_LARGE') return sendError(res, 413, 'Request body too large', 'PAYLOAD_TOO_LARGE');
    console.error('[Server Error]', pathname, err);
    return sendError(res, 500, 'An unexpected server error occurred', 'INTERNAL_ERROR');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  NityaM Habit Tracker running at http://${HOST}:${PORT}`);
  console.log('  Demo User:   aarav@nitya.app  / PIN: 123456');
  console.log('  Demo Mentor: meera@nitya.app  / PIN: 654321\n');
});
