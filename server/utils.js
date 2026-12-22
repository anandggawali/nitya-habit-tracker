export function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

export function sendError(res, status, message, code = 'ERROR') {
  sendJson(res, status, { error: message, code });
}

export function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

export function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader) return map;
  cookieHeader.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    map[k] = decodeURIComponent(v);
  });
  return map;
}

export function todayIso(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(isoDate, delta) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return todayIso(dt);
}

export function parseJsonSafe(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export function isHabitScheduledOnDate(habit, isoDate) {
  if (!habit || habit.status === 'paused') return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay(); // 0=Sun..6=Sat
  const createdDate = habit.created_at ? habit.created_at.slice(0, 10) : '2000-01-01';
  if (isoDate < createdDate && !habit._ignoreCreatedAt) return false;

  if (habit.frequency === 'daily') return true;
  if (habit.frequency === 'monthly') {
    const targetDay = Math.min(Number(habit.day_of_month) || 1, new Date(y, m, 0).getDate());
    return d === targetDay;
  }
  // weekly or custom
  const days = Array.isArray(habit.days_of_week)
    ? habit.days_of_week
    : parseJsonSafe(habit.days_of_week, [0, 1, 2, 3, 4, 5, 6]);
  return days.includes(dow);
}

export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    language: user.language,
    theme: user.theme,
    inviteCode: user.invite_code,
    onboardingDone: Boolean(user.onboarding_done),
    timezone: user.timezone,
    defaultPreReminderMin: user.default_pre_reminder_min,
    defaultPostFollowupMin: user.default_post_followup_min,
    pushEnabled: Boolean(user.push_enabled),
    reportFrequency: user.report_frequency,
    shareMedicineDetails: Boolean(user.share_medicine_details),
    shareHealthNotes: Boolean(user.share_health_notes),
    quietHoursEnabled: user.quiet_hours_enabled !== undefined ? Boolean(user.quiet_hours_enabled) : true,
    quietStart: user.quiet_start || '22:30',
    quietEnd: user.quiet_end || '06:30',
    criticalBypassQuiet: user.critical_bypass_quiet !== undefined ? Boolean(user.critical_bypass_quiet) : true,
    voiceReadAloud: Boolean(user.voice_read_aloud),
    streakFreezeUntil: user.streak_freeze_until || null,
    streakFreezeReason: user.streak_freeze_reason || '',
    biometricEnabled: Boolean(user.biometric_enabled),
    biometricCredId: user.biometric_cred_id || null,
    createdAt: user.created_at
  };
}

export function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function isValidTime(t) {
  return typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}

export function isValidDate(d) {
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
}
