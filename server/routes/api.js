import { getDb } from '../db.js';
import { decryptField, encryptField, generateId } from '../crypto.js';
import { requireAuth } from '../auth.js';
import { HABIT_TEMPLATES } from '../data/templates.js';
import { computeGoalProgress, computeUserAnalytics } from '../analytics.js';
import { generateMentorReport, syncDualStageNotificationsForUser } from '../scheduler.js';
import {
  addDays,
  clampInt,
  isHabitScheduledOnDate,
  isValidDate,
  isValidEmail,
  isValidTime,
  parseJsonSafe,
  readJsonBody,
  sanitizeUser,
  sendError,
  sendJson,
  todayIso
} from '../utils.js';

const CATEGORIES = new Set(['general', 'routine', 'medicine', 'health', 'diet']);
const FREQUENCIES = new Set(['daily', 'weekly', 'monthly', 'custom']);
const LOG_STATUSES = new Set(['done', 'not_done', 'snoozed', 'skipped']);
const CATEGORY_COLORS = {
  general: '#0F766E',
  routine: '#6366F1',
  medicine: '#E11D48',
  health: '#059669',
  diet: '#D97706'
};

const MISS_REASONS = new Set(['too_busy', 'forgot', 'unwell', 'out_of_stock', '']);

function getInventoryForHabit(db, habitId) {
  const inv = db.prepare('SELECT remaining_count, low_stock_threshold, unit_label, last_refill_at FROM MedicineInventory WHERE habit_id = ?').get(habitId);
  if (!inv) return null;
  return {
    remainingCount: inv.remaining_count,
    lowStockThreshold: inv.low_stock_threshold,
    unitLabel: inv.unit_label,
    lastRefillAt: inv.last_refill_at,
    lowStock: inv.remaining_count <= inv.low_stock_threshold
  };
}

function serializeHabit(row) {
  const database = getDb();
  const inv = row.category === 'medicine' ? getInventoryForHabit(database, row.id) : null;
  return {
    id: row.id,
    goalId: row.goal_id,
    anchorHabitId: row.anchor_habit_id || null,
    title: row.title,
    category: row.category,
    notes: decryptField(row.notes_enc),
    encrypted: Boolean(row.notes_enc && row.notes_enc.startsWith('enc:v1:')),
    frequency: row.frequency,
    daysOfWeek: parseJsonSafe(row.days_of_week, [0, 1, 2, 3, 4, 5, 6]),
    dayOfMonth: row.day_of_month || 1,
    timesOfDay: parseJsonSafe(row.times_of_day, ['08:00']),
    preReminderMin: row.pre_reminder_min,
    postFollowupMin: row.post_followup_min,
    reminderEnabled: Boolean(row.reminder_enabled),
    isCritical: Boolean(row.is_critical),
    shareWithMentor: row.share_with_mentor !== undefined ? Boolean(row.share_with_mentor) : true,
    inventory: inv,
    status: row.status,
    color: row.color || CATEGORY_COLORS[row.category] || '#0F766E',
    icon: row.icon || 'check',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function serializeGoal(row, userId) {
  const progress = computeGoalProgress(row, userId);
  return {
    id: row.id,
    title: row.title,
    description: decryptField(row.description_enc),
    category: row.category,
    horizon: row.horizon,
    durationDays: row.duration_days,
    targetRate: row.target_rate,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status,
    color: row.color,
    createdAt: row.created_at,
    ...progress
  };
}

function upsertHabitLog(db, { userId, habitId, logDate, scheduledTime, status, missReason = '', source = 'app', note = '' }) {
  const nowIso = new Date().toISOString();
  const completedAt = status === 'done' ? nowIso : null;
  const noteEnc = note ? encryptField(note) : '';
  const cleanReason = status === 'not_done' && MISS_REASONS.has(missReason) ? missReason : '';

  const existing = db.prepare(
    'SELECT id, status FROM HabitLogs WHERE habit_id = ? AND log_date = ? AND scheduled_time = ?'
  ).get(habitId, logDate, scheduledTime);
  const prevStatus = existing?.status || null;

  let logId;
  if (existing) {
    db.prepare(`
      UPDATE HabitLogs SET status = ?, miss_reason = ?, source = ?, completed_at = ?, updated_at = ?,
        note_enc = CASE WHEN ? != '' THEN ? ELSE note_enc END
      WHERE id = ?
    `).run(status, cleanReason, source, completedAt, nowIso, noteEnc, noteEnc, existing.id);
    logId = existing.id;
  } else {
    logId = generateId('log');
    db.prepare(`
      INSERT INTO HabitLogs (id, habit_id, user_id, log_date, scheduled_time, status, miss_reason, source, note_enc, completed_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(logId, habitId, userId, logDate, scheduledTime, status, cleanReason, source, noteEnc, completedAt, nowIso, nowIso);
  }

  // Smart Refill Inventory auto-decrement / restore on medicine logs
  if (prevStatus !== status) {
    const inv = db.prepare('SELECT * FROM MedicineInventory WHERE habit_id = ? AND user_id = ?').get(habitId, userId);
    if (inv) {
      let nextCount = inv.remaining_count;
      if (status === 'done' && prevStatus !== 'done') nextCount = Math.max(0, inv.remaining_count - 1);
      else if (prevStatus === 'done' && status !== 'done') nextCount = inv.remaining_count + 1;
      if (nextCount !== inv.remaining_count) {
        db.prepare('UPDATE MedicineInventory SET remaining_count = ?, updated_at = ? WHERE id = ?').run(nextCount, nowIso, inv.id);
        if (nextCount <= inv.low_stock_threshold) {
          const habit = db.prepare('SELECT title, share_with_mentor FROM Habits WHERE id = ?').get(habitId);
          db.prepare(`
            INSERT INTO Notifications (id, user_id, habit_id, stage, title, body, scheduled_for, status, created_at)
            VALUES (?, ?, ?, 'refill', 'Refill Soon', ?, ?, 'delivered', ?)
          `).run(generateId('ntf'), userId, habitId, `${habit?.title || 'Medicine'} — only ${nextCount} ${inv.unit_label} left!`, nowIso, nowIso);
          if (habit?.share_with_mentor) {
            const links = db.prepare("SELECT mentor_id FROM MentorLinks WHERE dependent_id = ? AND status = 'approved' AND share_medicines = 1 AND mentor_id IS NOT NULL").all(userId);
            const user = db.prepare('SELECT name FROM Users WHERE id = ?').get(userId);
            for (const l of links) {
              db.prepare(`
                INSERT INTO Notifications (id, user_id, habit_id, stage, title, body, scheduled_for, status, created_at)
                VALUES (?, ?, ?, 'refill', 'Refill Alert', ?, ?, 'delivered', ?)
              `).run(generateId('ntf'), l.mentor_id, habitId, `${user?.name || 'Dependent'}: ${habit.title} has only ${nextCount} ${inv.unit_label} left.`, nowIso, nowIso);
            }
          }
        }
      }
    }
  }

  // Critical Task Escalation: instant alert to approved mentor if critical shared habit is Not Done!
  if (status === 'not_done') {
    const habit = db.prepare('SELECT title, is_critical, share_with_mentor FROM Habits WHERE id = ? AND user_id = ?').get(habitId, userId);
    if (habit && habit.is_critical && habit.share_with_mentor) {
      const user = db.prepare('SELECT name FROM Users WHERE id = ?').get(userId);
      const links = db.prepare("SELECT mentor_id FROM MentorLinks WHERE dependent_id = ? AND status = 'approved' AND mentor_id IS NOT NULL").all(userId);
      const reasonSuffix = cleanReason ? ` (${cleanReason.replace('_', ' ')})` : '';
      for (const l of links) {
        db.prepare(`
          INSERT INTO Notifications (id, user_id, habit_id, stage, title, body, scheduled_for, status, created_at)
          VALUES (?, ?, ?, 'escalation', 'Critical Task Missed', ?, ?, 'delivered', ?)
        `).run(generateId('ntf'), l.mentor_id, habitId, `${user?.name || 'Dependent'} marked "${habit.title}" (${scheduledTime}) Not Done${reasonSuffix}.`, nowIso, nowIso);
      }
    }
  }

  return logId;
}

export async function handleApiRoute(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const db = getDb();

  // Public: Translations endpoint backed by Translations DB table
  if (req.method === 'GET' && pathname === '/api/i18n') {
    const langParam = urlObj.searchParams.get('lang');
    const lang = ['en', 'hi', 'mr'].includes(langParam) ? langParam : 'en';
    const rows = db.prepare('SELECT key, value FROM Translations WHERE lang = ?').all(lang);
    const dict = {};
    for (const r of rows) dict[r.key] = r.value;
    return sendJson(res, 200, { lang, messages: dict });
  }

  // Public: Templates catalog
  if (req.method === 'GET' && pathname === '/api/templates') {
    return sendJson(res, 200, { templates: HABIT_TEMPLATES });
  }

  // Everything below requires authentication
  const auth = requireAuth(req, res);
  if (!auth) return true;
  const userId = auth.user.id;

  // ---------------- DASHBOARD BOOTSTRAP ----------------
  if (req.method === 'GET' && pathname === '/api/dashboard') {
    const dateParam = urlObj.searchParams.get('date');
    const targetDate = isValidDate(dateParam) ? dateParam : todayIso();
    syncDualStageNotificationsForUser(userId);

    const habitsRaw = db.prepare('SELECT * FROM Habits WHERE user_id = ? ORDER BY status ASC, times_of_day ASC, created_at ASC').all(userId);
    const habits = habitsRaw.map(serializeHabit);
    const logs = db.prepare('SELECT * FROM HabitLogs WHERE user_id = ? AND log_date = ?').all(userId, targetDate);
    const logMap = new Map(logs.map((l) => [`${l.habit_id}|${l.scheduled_time}`, l]));

    const schedule = [];
    for (const h of habitsRaw) {
      const parsed = {
        ...h,
        days_of_week: parseJsonSafe(h.days_of_week, [0, 1, 2, 3, 4, 5, 6]),
        times_of_day: parseJsonSafe(h.times_of_day, ['08:00']),
        _ignoreCreatedAt: true
      };
      if (!isHabitScheduledOnDate(parsed, targetDate)) continue;
      for (const tm of parsed.times_of_day) {
        const log = logMap.get(`${h.id}|${tm}`);
        schedule.push({
          habitId: h.id,
          title: h.title,
          category: h.category,
          icon: h.icon,
          color: h.color,
          isCritical: Boolean(h.is_critical),
          anchorHabitId: h.anchor_habit_id || null,
          anchorHabitTitle: h.anchor_habit_id ? (habitsRaw.find((x) => x.id === h.anchor_habit_id)?.title || null) : null,
          shareWithMentor: h.share_with_mentor !== undefined ? Boolean(h.share_with_mentor) : true,
          inventory: h.category === 'medicine' ? getInventoryForHabit(db, h.id) : null,
          notes: decryptField(h.notes_enc),
          preReminderMin: h.pre_reminder_min,
          postFollowupMin: h.post_followup_min,
          reminderEnabled: Boolean(h.reminder_enabled),
          scheduledTime: tm,
          logDate: targetDate,
          status: log?.status || 'pending',
          missReason: log?.miss_reason || '',
          source: log?.source || null,
          completedAt: log?.completed_at || null
        });
      }
    }
    schedule.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));

    const analytics = computeUserAnalytics(userId, 30);
    const goals = db.prepare("SELECT * FROM Goals WHERE user_id = ? AND status = 'active' ORDER BY end_date ASC LIMIT 3")
      .all(userId).map((g) => serializeGoal(g, userId));
    const notifications = db.prepare(`
      SELECT * FROM Notifications WHERE user_id = ? AND status = 'delivered'
      ORDER BY scheduled_for DESC LIMIT 12
    `).all(userId);

    const pendingMentorInvites = db.prepare(`
      SELECT COUNT(*) AS cnt FROM MentorLinks
      WHERE (mentor_id = ? OR lower(mentor_email) = lower(?)) AND status = 'pending' AND initiated_by = 'dependent'
      OR (dependent_id = ? AND status = 'pending' AND initiated_by = 'mentor')
    `).get(userId, auth.user.email, userId);

    return sendJson(res, 200, {
      user: sanitizeUser(auth.user),
      date: targetDate,
      schedule,
      habits,
      analytics,
      goals,
      notifications,
      pendingMentorInvites: pendingMentorInvites?.cnt || 0
    });
  }

  // ---------------- HABITS CRUD ----------------
  if (req.method === 'GET' && pathname === '/api/habits') {
    const rows = db.prepare('SELECT * FROM Habits WHERE user_id = ? ORDER BY status ASC, category ASC, created_at DESC').all(userId);
    return sendJson(res, 200, { habits: rows.map(serializeHabit) });
  }

  if (req.method === 'POST' && pathname === '/api/habits') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 120);
    if (!title) return sendError(res, 400, 'Habit title is required', 'INVALID_TITLE');

    const category = CATEGORIES.has(body.category) ? body.category : 'general';
    const frequency = FREQUENCIES.has(body.frequency) ? body.frequency : 'daily';
    const daysOfWeek = Array.isArray(body.daysOfWeek)
      ? body.daysOfWeek.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      : [0, 1, 2, 3, 4, 5, 6];
    const dayOfMonth = clampInt(body.dayOfMonth, 1, 31, 1);
    const rawTimes = Array.isArray(body.timesOfDay) ? body.timesOfDay : ['08:00'];
    const timesOfDay = rawTimes.filter(isValidTime).slice(0, 6);
    if (timesOfDay.length === 0) timesOfDay.push('08:00');
    const preMin = clampInt(body.preReminderMin, 0, 15, auth.user.default_pre_reminder_min ?? 10);
    const postMin = clampInt(body.postFollowupMin, 10, 15, auth.user.default_post_followup_min ?? 15);
    const reminderEnabled = body.reminderEnabled === false ? 0 : 1;
    const isCritical = body.isCritical ? 1 : 0;
    const shareWithMentor = body.shareWithMentor === false ? 0 : 1;
    const anchorHabitId = body.anchorHabitId ? String(body.anchorHabitId) : null;
    const notes = String(body.notes || '').trim().slice(0, 1000);
    const goalId = body.goalId ? String(body.goalId) : null;
    if (goalId) {
      const ownGoal = db.prepare('SELECT id FROM Goals WHERE id = ? AND user_id = ?').get(goalId, userId);
      if (!ownGoal) return sendError(res, 400, 'Invalid goal reference', 'INVALID_GOAL');
    }
    const color = typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color)
      ? body.color
      : CATEGORY_COLORS[category];
    const icon = String(body.icon || (category === 'medicine' ? 'pill' : category === 'diet' ? 'utensils' : category === 'health' ? 'activity' : category === 'routine' ? 'sun' : 'check')).slice(0, 24);

    const id = generateId('hab');
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO Habits (
        id, user_id, goal_id, anchor_habit_id, title, category, notes_enc, frequency, days_of_week, day_of_month,
        times_of_day, pre_reminder_min, post_followup_min, reminder_enabled, is_critical, share_with_mentor,
        status, color, icon, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
    `).run(
      id, userId, goalId, anchorHabitId, title, category, encryptField(notes), frequency,
      JSON.stringify(daysOfWeek.length ? daysOfWeek : [0, 1, 2, 3, 4, 5, 6]),
      dayOfMonth, JSON.stringify(timesOfDay), preMin, postMin, reminderEnabled, isCritical, shareWithMentor,
      color, icon, now, now
    );

    if (category === 'medicine') {
      const remaining = clampInt(body.remainingCount, 0, 1000, 30);
      const threshold = clampInt(body.lowStockThreshold, 1, 100, 5);
      const unitLabel = String(body.unitLabel || 'tablets').slice(0, 20);
      db.prepare(`
        INSERT OR REPLACE INTO MedicineInventory (id, habit_id, user_id, remaining_count, low_stock_threshold, unit_label, last_refill_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(generateId('inv'), id, userId, remaining, threshold, unitLabel, now, now);
    }

    syncDualStageNotificationsForUser(userId);
    const created = db.prepare('SELECT * FROM Habits WHERE id = ?').get(id);
    return sendJson(res, 201, { habit: serializeHabit(created, db) });
  }

  const habitMatch = pathname.match(/^\/api\/habits\/([^/]+)$/);
  if (habitMatch) {
    const habitId = decodeURIComponent(habitMatch[1]);
    const existing = db.prepare('SELECT * FROM Habits WHERE id = ? AND user_id = ?').get(habitId, userId);
    if (!existing) return sendError(res, 404, 'Habit not found', 'NOT_FOUND');

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const title = body.title !== undefined ? String(body.title).trim().slice(0, 120) : existing.title;
      if (!title) return sendError(res, 400, 'Habit title is required', 'INVALID_TITLE');
      const category = body.category && CATEGORIES.has(body.category) ? body.category : existing.category;
      const frequency = body.frequency && FREQUENCIES.has(body.frequency) ? body.frequency : existing.frequency;
      const daysOfWeek = Array.isArray(body.daysOfWeek)
        ? JSON.stringify(body.daysOfWeek.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
        : existing.days_of_week;
      const dayOfMonth = body.dayOfMonth !== undefined ? clampInt(body.dayOfMonth, 1, 31, 1) : existing.day_of_month;
      const timesOfDay = Array.isArray(body.timesOfDay)
        ? JSON.stringify(body.timesOfDay.filter(isValidTime).slice(0, 6).length ? body.timesOfDay.filter(isValidTime).slice(0, 6) : ['08:00'])
        : existing.times_of_day;
      const preMin = body.preReminderMin !== undefined ? clampInt(body.preReminderMin, 0, 15, existing.pre_reminder_min) : existing.pre_reminder_min;
      const postMin = body.postFollowupMin !== undefined ? clampInt(body.postFollowupMin, 10, 15, existing.post_followup_min) : existing.post_followup_min;
      const reminderEnabled = body.reminderEnabled !== undefined ? (body.reminderEnabled ? 1 : 0) : existing.reminder_enabled;
      const isCritical = body.isCritical !== undefined ? (body.isCritical ? 1 : 0) : existing.is_critical;
      const shareWithMentor = body.shareWithMentor !== undefined ? (body.shareWithMentor ? 1 : 0) : existing.share_with_mentor;
      const anchorHabitId = body.anchorHabitId !== undefined ? (body.anchorHabitId ? String(body.anchorHabitId) : null) : existing.anchor_habit_id;
      const status = body.status === 'paused' || body.status === 'active' ? body.status : existing.status;
      const notesEnc = body.notes !== undefined ? encryptField(String(body.notes).trim().slice(0, 1000)) : existing.notes_enc;
      const color = typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : existing.color;
      const icon = body.icon ? String(body.icon).slice(0, 24) : existing.icon;

      let goalId = existing.goal_id;
      if (body.goalId !== undefined) {
        if (!body.goalId) goalId = null;
        else {
          const ownGoal = db.prepare('SELECT id FROM Goals WHERE id = ? AND user_id = ?').get(String(body.goalId), userId);
          if (ownGoal) goalId = ownGoal.id;
        }
      }

      db.prepare(`
        UPDATE Habits SET
          goal_id = ?, anchor_habit_id = ?, title = ?, category = ?, notes_enc = ?, frequency = ?, days_of_week = ?,
          day_of_month = ?, times_of_day = ?, pre_reminder_min = ?, post_followup_min = ?,
          reminder_enabled = ?, is_critical = ?, share_with_mentor = ?, status = ?, color = ?, icon = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
      `).run(
        goalId, anchorHabitId, title, category, notesEnc, frequency, daysOfWeek, dayOfMonth, timesOfDay,
        preMin, postMin, reminderEnabled, isCritical, shareWithMentor, status, color, icon,
        new Date().toISOString(), habitId, userId
      );

      if (category === 'medicine' && body.remainingCount !== undefined) {
        const now = new Date().toISOString();
        const remaining = clampInt(body.remainingCount, 0, 1000, 30);
        const threshold = clampInt(body.lowStockThreshold, 1, 100, 5);
        const unitLabel = String(body.unitLabel || 'tablets').slice(0, 20);
        const hasInv = db.prepare('SELECT id FROM MedicineInventory WHERE habit_id = ?').get(habitId);
        if (hasInv) {
          db.prepare('UPDATE MedicineInventory SET remaining_count = ?, low_stock_threshold = ?, unit_label = ?, updated_at = ? WHERE id = ?')
            .run(remaining, threshold, unitLabel, now, hasInv.id);
        } else {
          db.prepare('INSERT INTO MedicineInventory (id, habit_id, user_id, remaining_count, low_stock_threshold, unit_label, last_refill_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            .run(generateId('inv'), habitId, userId, remaining, threshold, unitLabel, now, now);
        }
      }

      syncDualStageNotificationsForUser(userId);
      const updated = db.prepare('SELECT * FROM Habits WHERE id = ?').get(habitId);
      return sendJson(res, 200, { habit: serializeHabit(updated, db) });
    }

    if (req.method === 'DELETE') {
      db.prepare('DELETE FROM Habits WHERE id = ? AND user_id = ?').run(habitId, userId);
      return sendJson(res, 200, { ok: true });
    }
  }

  // POST /api/habits/:id/refill — Smart Refill restock endpoint
  const refillMatch = pathname.match(/^\/api\/habits\/([^/]+)\/refill$/);
  if (req.method === 'POST' && refillMatch) {
    const habitId = decodeURIComponent(refillMatch[1]);
    const habit = db.prepare('SELECT * FROM Habits WHERE id = ? AND user_id = ?').get(habitId, userId);
    if (!habit) return sendError(res, 404, 'Habit not found', 'NOT_FOUND');
    const body = await readJsonBody(req);
    const addCount = clampInt(body.addCount, 1, 500, 30);
    const now = new Date().toISOString();
    const inv = db.prepare('SELECT * FROM MedicineInventory WHERE habit_id = ?').get(habitId);
    if (inv) {
      db.prepare('UPDATE MedicineInventory SET remaining_count = remaining_count + ?, last_refill_at = ?, updated_at = ? WHERE id = ?')
        .run(addCount, now, now, inv.id);
    } else {
      db.prepare('INSERT INTO MedicineInventory (id, habit_id, user_id, remaining_count, low_stock_threshold, unit_label, last_refill_at, updated_at) VALUES (?, ?, ?, ?, 5, ?, ?, ?)')
        .run(generateId('inv'), habitId, userId, addCount, 'tablets', now, now);
    }
    const updated = db.prepare('SELECT * FROM Habits WHERE id = ?').get(habitId);
    return sendJson(res, 200, { habit: serializeHabit(updated, db) });
  }

  // ---------------- HABIT LOGGING ----------------
  if (req.method === 'POST' && pathname === '/api/logs') {
    const body = await readJsonBody(req);
    const habitId = String(body.habitId || '');
    const status = LOG_STATUSES.has(body.status) ? body.status : null;
    if (!habitId || !status) return sendError(res, 400, 'habitId and valid status are required', 'INVALID_LOG');

    const habit = db.prepare('SELECT id FROM Habits WHERE id = ? AND user_id = ?').get(habitId, userId);
    if (!habit) return sendError(res, 404, 'Habit not found', 'NOT_FOUND');

    const logDate = isValidDate(body.logDate) ? body.logDate : todayIso();
    const scheduledTime = isValidTime(body.scheduledTime) ? body.scheduledTime : '08:00';
    const source = ['app', 'notification', 'quick_add', 'widget', 'offline'].includes(body.source) ? body.source : 'app';
    const missReason = MISS_REASONS.has(String(body.missReason || '')) ? String(body.missReason || '') : '';
    const note = String(body.note || '').trim().slice(0, 500);

    const logId = upsertHabitLog(db, { userId, habitId, logDate, scheduledTime, status, missReason, source, note });

    // Mark any pending notification for this habit+date+time as actioned
    db.prepare(`
      UPDATE Notifications SET status = 'actioned', action_taken = ?, actioned_at = ?
      WHERE user_id = ? AND habit_id = ? AND log_date = ? AND scheduled_time = ? AND status IN ('pending', 'delivered')
    `).run(status === 'done' ? 'done' : status === 'not_done' ? 'not_done' : status, new Date().toISOString(), userId, habitId, logDate, scheduledTime);

    const analytics = computeUserAnalytics(userId, 30);
    return sendJson(res, 200, {
      ok: true,
      logId,
      status,
      analytics,
      newlyUnlocked: analytics.newlyUnlocked,
      perfectToday: analytics.today.scheduled > 0 && analytics.today.done === analytics.today.scheduled
    });
  }

  // ---------------- ANALYTICS & INSIGHTS ----------------
  if (req.method === 'GET' && pathname === '/api/analytics') {
    const daysParam = clampInt(urlObj.searchParams.get('days'), 7, 84, 30);
    const analytics = computeUserAnalytics(userId, daysParam);
    return sendJson(res, 200, { analytics });
  }

  // ---------------- GOALS ----------------
  if (req.method === 'GET' && pathname === '/api/goals') {
    const rows = db.prepare('SELECT * FROM Goals WHERE user_id = ? ORDER BY status ASC, end_date ASC').all(userId);
    return sendJson(res, 200, { goals: rows.map((r) => serializeGoal(r, userId)) });
  }

  if (req.method === 'POST' && pathname === '/api/goals') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 120);
    if (!title) return sendError(res, 400, 'Goal title is required', 'INVALID_TITLE');

    const horizon = ['1m', '3m', '6m', 'custom'].includes(body.horizon) ? body.horizon : '3m';
    const durationDays =
      horizon === '1m' ? 30 : horizon === '3m' ? 90 : horizon === '6m' ? 180 : clampInt(body.durationDays, 7, 730, 60);
    const targetRate = clampInt(body.targetRate, 40, 100, 85);
    const category = CATEGORIES.has(body.category) ? body.category : 'health';
    const startDate = isValidDate(body.startDate) ? body.startDate : todayIso();
    const endDate = addDays(startDate, durationDays - 1);
    const color = typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : CATEGORY_COLORS[category];
    const description = String(body.description || '').trim().slice(0, 600);

    const id = generateId('goal');
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO Goals (id, user_id, title, description_enc, category, horizon, duration_days, target_rate, start_date, end_date, status, color, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
    `).run(id, userId, title, encryptField(description), category, horizon, durationDays, targetRate, startDate, endDate, color, now, now);

    // Optionally link selected habitIds to this goal
    if (Array.isArray(body.habitIds)) {
      const linkStmt = db.prepare('UPDATE Habits SET goal_id = ? WHERE id = ? AND user_id = ?');
      for (const hid of body.habitIds) {
        linkStmt.run(id, String(hid), userId);
      }
    }

    const row = db.prepare('SELECT * FROM Goals WHERE id = ?').get(id);
    return sendJson(res, 201, { goal: serializeGoal(row, userId) });
  }

  const goalMatch = pathname.match(/^\/api\/goals\/([^/]+)$/);
  if (goalMatch) {
    const goalId = decodeURIComponent(goalMatch[1]);
    const existing = db.prepare('SELECT * FROM Goals WHERE id = ? AND user_id = ?').get(goalId, userId);
    if (!existing) return sendError(res, 404, 'Goal not found', 'NOT_FOUND');

    if (req.method === 'DELETE') {
      db.prepare('DELETE FROM Goals WHERE id = ? AND user_id = ?').run(goalId, userId);
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const status = ['active', 'completed', 'paused'].includes(body.status) ? body.status : existing.status;
      const title = body.title ? String(body.title).trim().slice(0, 120) : existing.title;
      db.prepare('UPDATE Goals SET title = ?, status = ?, updated_at = ? WHERE id = ? AND user_id = ?')
        .run(title, status, new Date().toISOString(), goalId, userId);
      const updated = db.prepare('SELECT * FROM Goals WHERE id = ?').get(goalId);
      return sendJson(res, 200, { goal: serializeGoal(updated, userId) });
    }
  }

  // ---------------- NOTIFICATIONS & DUAL-STAGE QUICK ACTIONS ----------------
  if (req.method === 'GET' && pathname === '/api/notifications') {
    syncDualStageNotificationsForUser(userId);
    const items = db.prepare(`
      SELECT n.*, h.category AS habit_category, h.is_critical, h.title AS habit_title
      FROM Notifications n
      LEFT JOIN Habits h ON h.id = n.habit_id
      WHERE n.user_id = ?
      ORDER BY CASE WHEN n.status = 'delivered' THEN 0 WHEN n.status = 'pending' THEN 1 ELSE 2 END, n.scheduled_for DESC
      LIMIT 40
    `).all(userId);
    return sendJson(res, 200, { notifications: items });
  }

  if (req.method === 'POST' && pathname === '/api/notifications/simulate') {
    const body = await readJsonBody(req);
    const stage = body.stage === 'post' ? 'post' : 'pre';
    const habit = body.habitId
      ? db.prepare('SELECT * FROM Habits WHERE id = ? AND user_id = ?').get(String(body.habitId), userId)
      : db.prepare("SELECT * FROM Habits WHERE user_id = ? AND status = 'active' ORDER BY is_critical DESC, RANDOM() LIMIT 1").get(userId);

    const today = todayIso();
    const times = habit ? parseJsonSafe(habit.times_of_day, ['08:00']) : ['08:00'];
    const tm = times[0] || '08:00';
    const nowIso = new Date().toISOString();
    const title = stage === 'pre'
      ? (habit?.category === 'medicine' ? 'Upcoming Medicine' : 'Upcoming Habit')
      : (habit?.category === 'medicine' ? 'Medicine Check-In' : 'Did you complete this?');
    const preMin = habit?.pre_reminder_min ?? 10;
    const msg = habit
      ? stage === 'pre'
        ? `${habit.title} — ${preMin === 0 ? 'scheduled now' : `in ${preMin} min`} (${tm})`
        : `Have you completed "${habit.title}" scheduled at ${tm}?`
      : 'Sample hydration check-in — drink 1 glass of water!';

    const id = generateId('ntf');
    db.prepare(`
      INSERT INTO Notifications (id, user_id, habit_id, stage, title, body, scheduled_for, status, log_date, scheduled_time, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'delivered', ?, ?, ?)
    `).run(id, userId, habit?.id || null, stage, title, msg, nowIso, today, tm, nowIso);

    const created = db.prepare(`
      SELECT n.*, h.category AS habit_category, h.is_critical, h.title AS habit_title
      FROM Notifications n LEFT JOIN Habits h ON h.id = n.habit_id WHERE n.id = ?
    `).get(id);
    return sendJson(res, 201, { notification: created });
  }

  const notifActionMatch = pathname.match(/^\/api\/notifications\/([^/]+)\/action$/);
  if (req.method === 'POST' && notifActionMatch) {
    const notifId = decodeURIComponent(notifActionMatch[1]);
    const notif = db.prepare('SELECT * FROM Notifications WHERE id = ? AND user_id = ?').get(notifId, userId);
    if (!notif) return sendError(res, 404, 'Notification not found', 'NOT_FOUND');

    const body = await readJsonBody(req);
    const action = ['done', 'not_done', 'snooze', 'skip', 'dismiss'].includes(body.action) ? body.action : null;
    if (!action) return sendError(res, 400, 'Invalid action', 'INVALID_ACTION');

    const nowIso = new Date().toISOString();
    if (action === 'snooze') {
      const snoozedFor = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      db.prepare("UPDATE Notifications SET status = 'pending', scheduled_for = ?, action_taken = 'snooze', actioned_at = ? WHERE id = ?")
        .run(snoozedFor, nowIso, notifId);
      if (notif.habit_id) {
        upsertHabitLog(db, {
          userId,
          habitId: notif.habit_id,
          logDate: notif.log_date || todayIso(),
          scheduledTime: notif.scheduled_time || '08:00',
          status: 'snoozed',
          source: 'notification'
        });
      }
    } else if (action === 'dismiss') {
      db.prepare("UPDATE Notifications SET status = 'dismissed', action_taken = 'dismiss', actioned_at = ? WHERE id = ?")
        .run(nowIso, notifId);
    } else {
      db.prepare("UPDATE Notifications SET status = 'actioned', action_taken = ?, actioned_at = ? WHERE id = ?")
        .run(action, nowIso, notifId);
      if (notif.habit_id) {
        const logStatus = action === 'skip' ? 'skipped' : action;
        upsertHabitLog(db, {
          userId,
          habitId: notif.habit_id,
          logDate: notif.log_date || todayIso(),
          scheduledTime: notif.scheduled_time || '08:00',
          status: logStatus,
          source: 'notification'
        });
      }
    }

    const analytics = computeUserAnalytics(userId, 30);
    return sendJson(res, 200, { ok: true, action, analytics });
  }

  if (req.method === 'POST' && pathname === '/api/notifications/dismiss-all') {
    db.prepare("UPDATE Notifications SET status = 'dismissed', actioned_at = ? WHERE user_id = ? AND status IN ('delivered', 'pending')")
      .run(new Date().toISOString(), userId);
    return sendJson(res, 200, { ok: true });
  }

  // ---------------- MENTOR & CAREGIVER LINKING + REPORTS ----------------
  if (req.method === 'GET' && pathname === '/api/mentors') {
    const myMentors = db.prepare(`
      SELECT ml.*, u.name AS mentor_name, u.email AS mentor_account_email
      FROM MentorLinks ml
      LEFT JOIN Users u ON u.id = ml.mentor_id
      WHERE ml.dependent_id = ?
      ORDER BY ml.created_at DESC
    `).all(userId);

    const myDependents = db.prepare(`
      SELECT ml.*, u.name AS dependent_name, u.email AS dependent_email
      FROM MentorLinks ml
      JOIN Users u ON u.id = ml.dependent_id
      WHERE (ml.mentor_id = ? OR lower(ml.mentor_email) = lower(?))
      ORDER BY ml.created_at DESC
    `).all(userId, auth.user.email).map((dep) => {
      if (dep.status === 'approved') {
        const a = computeUserAnalytics(dep.dependent_id, 7);
        return {
          ...dep,
          stats: {
            weeklyRate: a.weeklyRate,
            currentStreak: a.currentStreak,
            missedMedicinesCount: dep.share_medicines ? a.missedMedicines.length : 0,
            todayDone: a.today.done,
            todayScheduled: a.today.scheduled
          }
        };
      }
      return { ...dep, stats: null };
    });

    const reports = db.prepare(`
      SELECT r.*, u.name AS dependent_name, mu.name AS mentor_name
      FROM Reports r
      JOIN Users u ON u.id = r.dependent_id
      LEFT JOIN Users mu ON mu.id = r.mentor_id
      WHERE r.dependent_id = ? OR r.mentor_id = ?
      ORDER BY r.created_at DESC
      LIMIT 30
    `).all(userId, userId).map((r) => ({
      id: r.id,
      mentorLinkId: r.mentor_link_id,
      dependentId: r.dependent_id,
      dependentName: r.dependent_name,
      mentorName: r.mentor_name,
      period: r.period,
      periodStart: r.period_start,
      periodEnd: r.period_end,
      completionRate: r.completion_rate,
      totalScheduled: r.total_scheduled,
      totalDone: r.total_done,
      totalMissed: r.total_missed,
      totalSkipped: r.total_skipped,
      currentStreak: r.current_streak,
      summary: parseJsonSafe(r.summary_json, {}),
      deliveryStatus: r.delivery_status,
      createdAt: r.created_at
    }));

    return sendJson(res, 200, {
      inviteCode: auth.user.invite_code,
      myMentors,
      myDependents,
      reports
    });
  }

  // Dependent invites a mentor by email
  if (req.method === 'POST' && pathname === '/api/mentors/invite') {
    const body = await readJsonBody(req);
    const mentorEmail = String(body.mentorEmail || '').trim().toLowerCase();
    if (!isValidEmail(mentorEmail)) return sendError(res, 400, 'Please enter a valid mentor email', 'INVALID_EMAIL');
    if (mentorEmail === auth.user.email) return sendError(res, 400, 'You cannot invite yourself', 'SELF_INVITE');

    const relationship = ['parent', 'caregiver', 'mentor', 'doctor', 'family'].includes(body.relationship)
      ? body.relationship : 'caregiver';
    const reportFrequency = ['daily', 'weekly', 'monthly'].includes(body.reportFrequency)
      ? body.reportFrequency : 'weekly';
    const shareMedicines = body.shareMedicines === false ? 0 : 1;
    const shareNotes = body.shareNotes ? 1 : 0;

    const dup = db.prepare(`
      SELECT id FROM MentorLinks WHERE dependent_id = ? AND lower(mentor_email) = ? AND status IN ('pending', 'approved')
    `).get(userId, mentorEmail);
    if (dup) return sendError(res, 409, 'A link with this mentor already exists', 'LINK_EXISTS');

    const mentorUser = db.prepare('SELECT id FROM Users WHERE lower(email) = ?').get(mentorEmail);
    const now = new Date().toISOString();
    const id = generateId('ml');
    db.prepare(`
      INSERT INTO MentorLinks (
        id, dependent_id, mentor_id, mentor_email, relationship, invite_code,
        status, report_frequency, share_medicines, share_notes, initiated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, 'dependent', ?, ?)
    `).run(id, userId, mentorUser?.id || null, mentorEmail, relationship, auth.user.invite_code, reportFrequency, shareMedicines, shareNotes, now, now);

    if (mentorUser) {
      db.prepare(`
        INSERT INTO Notifications (id, user_id, stage, title, body, scheduled_for, status, created_at)
        VALUES (?, ?, 'mentor', 'Mentor Request', ?, ?, 'delivered', ?)
      `).run(generateId('ntf'), mentorUser.id, `${auth.user.name} invited you as their ${relationship}.`, now, now);
    }

    return sendJson(res, 201, { ok: true, id });
  }

  // Mentor connects to dependent via invite code (requires dependent approval!)
  if (req.method === 'POST' && pathname === '/api/mentors/connect-code') {
    const body = await readJsonBody(req);
    const code = String(body.inviteCode || '').trim().toUpperCase();
    if (!code) return sendError(res, 400, 'Please enter an invite code', 'INVALID_CODE');

    const dependent = db.prepare('SELECT * FROM Users WHERE upper(invite_code) = ?').get(code);
    if (!dependent) return sendError(res, 404, 'No account found with that invite code', 'CODE_NOT_FOUND');
    if (dependent.id === userId) return sendError(res, 400, 'You cannot link to your own account', 'SELF_LINK');

    const dup = db.prepare(`
      SELECT id FROM MentorLinks WHERE dependent_id = ? AND mentor_id = ? AND status IN ('pending', 'approved')
    `).get(dependent.id, userId);
    if (dup) return sendError(res, 409, 'Already linked or pending approval', 'LINK_EXISTS');

    const relationship = ['parent', 'caregiver', 'mentor', 'doctor', 'family'].includes(body.relationship)
      ? body.relationship : 'mentor';
    const now = new Date().toISOString();
    const id = generateId('ml');
    db.prepare(`
      INSERT INTO MentorLinks (
        id, dependent_id, mentor_id, mentor_email, relationship, invite_code,
        status, report_frequency, share_medicines, share_notes, initiated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 'weekly', ?, ?, 'mentor', ?, ?)
    `).run(id, dependent.id, userId, auth.user.email, relationship, code, dependent.share_medicine_details, dependent.share_health_notes, now, now);

    db.prepare(`
      INSERT INTO Notifications (id, user_id, stage, title, body, scheduled_for, status, created_at)
      VALUES (?, ?, 'mentor', 'Caregiver Link Request', ?, ?, 'delivered', ?)
    `).run(generateId('ntf'), dependent.id, `${auth.user.name} requested to connect as your ${relationship}.`, now, now);

    return sendJson(res, 201, { ok: true, id, dependentName: dependent.name });
  }

  const linkRespondMatch = pathname.match(/^\/api\/mentors\/([^/]+)\/respond$/);
  if (req.method === 'POST' && linkRespondMatch) {
    const linkId = decodeURIComponent(linkRespondMatch[1]);
    const link = db.prepare('SELECT * FROM MentorLinks WHERE id = ?').get(linkId);
    if (!link) return sendError(res, 404, 'Link not found', 'NOT_FOUND');

    const isDependent = link.dependent_id === userId;
    const isMentor = link.mentor_id === userId || link.mentor_email.toLowerCase() === auth.user.email.toLowerCase();
    if (!isDependent && !isMentor) return sendError(res, 403, 'Forbidden', 'FORBIDDEN');

    const body = await readJsonBody(req);
    const decision = ['approve', 'decline', 'revoke'].includes(body.decision) ? body.decision : null;
    if (!decision) return sendError(res, 400, 'Invalid decision', 'INVALID_DECISION');

    // Only the receiving party can approve a pending invite; either party can revoke an approved link
    if (decision === 'approve' && link.status === 'pending') {
      if ((link.initiated_by === 'dependent' && !isMentor) || (link.initiated_by === 'mentor' && !isDependent)) {
        return sendError(res, 403, 'Waiting for the other person to approve', 'FORBIDDEN');
      }
    }

    const newStatus = decision === 'approve' ? 'approved' : decision === 'decline' ? 'declined' : 'revoked';
    const mentorIdToSet = link.mentor_id || (isMentor ? userId : null);
    db.prepare('UPDATE MentorLinks SET status = ?, mentor_id = ?, updated_at = ? WHERE id = ?')
      .run(newStatus, mentorIdToSet, new Date().toISOString(), linkId);

    if (newStatus === 'approved') {
      const updated = db.prepare('SELECT * FROM MentorLinks WHERE id = ?').get(linkId);
      generateMentorReport(updated, updated.report_frequency);
    }

    return sendJson(res, 200, { ok: true, status: newStatus });
  }

  const reportGenMatch = pathname.match(/^\/api\/mentors\/([^/]+)\/report$/);
  if (req.method === 'POST' && reportGenMatch) {
    const linkId = decodeURIComponent(reportGenMatch[1]);
    const link = db.prepare('SELECT * FROM MentorLinks WHERE id = ?').get(linkId);
    if (!link) return sendError(res, 404, 'Link not found', 'NOT_FOUND');
    if (link.dependent_id !== userId && link.mentor_id !== userId) {
      return sendError(res, 403, 'Forbidden', 'FORBIDDEN');
    }
    if (link.status !== 'approved') {
      return sendError(res, 400, 'Mentor link must be approved first', 'NOT_APPROVED');
    }
    const body = await readJsonBody(req);
    const period = ['daily', 'weekly', 'monthly'].includes(body.period) ? body.period : link.report_frequency;
    const report = generateMentorReport(link, period);
    return sendJson(res, 201, { report });
  }

  // Two-Way Encouragement: Mentor sends a one-tap cheer directly to dependent's phone
  const cheerMatch = pathname.match(/^\/api\/mentors\/([^/]+)\/cheer$/);
  if (req.method === 'POST' && cheerMatch) {
    const linkId = decodeURIComponent(cheerMatch[1]);
    const link = db.prepare('SELECT * FROM MentorLinks WHERE id = ? AND status = \'approved\'').get(linkId);
    if (!link || (link.mentor_id !== userId && link.dependent_id !== userId)) {
      return sendError(res, 403, 'Forbidden', 'FORBIDDEN');
    }
    const body = await readJsonBody(req);
    const cheerKey = ['great', 'proud', 'med_check'].includes(body.cheerKey) ? body.cheerKey : 'great';
    const targetUser = db.prepare('SELECT id, language FROM Users WHERE id = ?').get(link.dependent_id);
    const cheerMessages = {
      en: { great: 'Great job today! Keep shining!', proud: 'So proud of your consistency!', med_check: 'Gentle check-in: Did you take your medicine?' },
      hi: { great: 'आज बहुत बढ़िया किया! ऐसे ही आगे बढ़ते रहें!', proud: 'आपकी निरंतरता पर गर्व है!', med_check: 'स्नेहपूर्ण याद: क्या आपने अपनी दवा ले ली?' },
      mr: { great: 'आज खूप छान केले! असेच पुढे जात राहा!', proud: 'तुमच्या सातत्याचा अभिमान आहे!', med_check: 'प्रेमळ आठवण: तुम्ही तुमचे औषध घेतले का?' }
    };
    const msg = cheerMessages[targetUser?.language || 'en']?.[cheerKey] || cheerMessages.en.great;
    const now = new Date().toISOString();
    const id = generateId('ntf');
    db.prepare(`
      INSERT INTO Notifications (id, user_id, stage, title, body, scheduled_for, status, created_at)
      VALUES (?, ?, 'cheer', ?, ?, ?, 'delivered', ?)
    `).run(id, link.dependent_id, `Cheer from ${auth.user.name}`, msg, now, now);
    return sendJson(res, 201, { ok: true, id, message: msg });
  }

  // Exportable Doctor-Ready Report (1-month or 3-month summary)
  if (req.method === 'GET' && pathname === '/api/reports/doctor') {
    const days = urlObj.searchParams.get('days') === '90' ? 90 : 30;
    const targetId = urlObj.searchParams.get('userId') || userId;
    if (targetId !== userId) {
      const okLink = db.prepare("SELECT id FROM MentorLinks WHERE dependent_id = ? AND mentor_id = ? AND status = 'approved'").get(targetId, userId);
      if (!okLink) return sendError(res, 403, 'Forbidden', 'FORBIDDEN');
    }
    const patient = db.prepare('SELECT id, name, email, invite_code FROM Users WHERE id = ?').get(targetId);
    const analytics = computeUserAnalytics(targetId, Math.min(days, 84));
    const meds = db.prepare("SELECT * FROM Habits WHERE user_id = ? AND category = 'medicine'").all(targetId).map((h) => serializeHabit(h, db));
    const end = todayIso();
    const start = addDays(end, -(days - 1));
    const medSummaries = meds.map((m) => {
      const total = db.prepare('SELECT COUNT(*) AS cnt FROM HabitLogs WHERE habit_id = ? AND log_date >= ?').get(m.id, start)?.cnt || 0;
      const done = db.prepare("SELECT COUNT(*) AS cnt FROM HabitLogs WHERE habit_id = ? AND log_date >= ? AND status = 'done'").get(m.id, start)?.cnt || 0;
      return {
        title: m.title,
        timesOfDay: m.timesOfDay,
        frequency: m.frequency,
        isCritical: m.isCritical,
        notes: m.notes,
        inventory: m.inventory,
        loggedCount: total,
        doneCount: done,
        adherenceRate: total > 0 ? Math.round((done / total) * 100) : 0
      };
    });
    return sendJson(res, 200, {
      report: {
        generatedAt: new Date().toISOString(),
        patientName: patient?.name || 'Patient',
        patientEmail: patient?.email || '',
        periodDays: days,
        periodStart: start,
        periodEnd: end,
        overallRate: analytics.completionRate,
        currentStreak: analytics.currentStreak,
        bestStreak: analytics.bestStreak,
        categories: analytics.categories,
        missedReasons: analytics.missedReasons,
        medicines: medSummaries
      }
    });
  }

  // ---------------- SETTINGS, PRIVACY & SESSIONS ----------------
  if (req.method === 'GET' && pathname === '/api/settings') {
    const sessions = db.prepare(`
      SELECT id, device_label, created_at, last_seen_at, expires_at
      FROM Sessions WHERE user_id = ? ORDER BY last_seen_at DESC
    `).all(userId).map((s) => ({ ...s, current: s.id === auth.sessionId }));
    return sendJson(res, 200, { user: sanitizeUser(auth.user), sessions });
  }

  if (req.method === 'PATCH' && pathname === '/api/settings') {
    const body = await readJsonBody(req);
    const u = auth.user;
    const name = body.name !== undefined ? String(body.name).trim().slice(0, 80) || u.name : u.name;
    const language = ['en', 'hi', 'mr'].includes(body.language) ? body.language : u.language;
    const theme = ['light', 'dark', 'system'].includes(body.theme) ? body.theme : u.theme;
    const preMin = body.defaultPreReminderMin !== undefined ? clampInt(body.defaultPreReminderMin, 0, 15, u.default_pre_reminder_min) : u.default_pre_reminder_min;
    const postMin = body.defaultPostFollowupMin !== undefined ? clampInt(body.defaultPostFollowupMin, 10, 15, u.default_post_followup_min) : u.default_post_followup_min;
    const pushEnabled = body.pushEnabled !== undefined ? (body.pushEnabled ? 1 : 0) : u.push_enabled;
    const reportFreq = ['daily', 'weekly', 'monthly'].includes(body.reportFrequency) ? body.reportFrequency : u.report_frequency;
    const shareMeds = body.shareMedicineDetails !== undefined ? (body.shareMedicineDetails ? 1 : 0) : u.share_medicine_details;
    const shareNotes = body.shareHealthNotes !== undefined ? (body.shareHealthNotes ? 1 : 0) : u.share_health_notes;
    const onboardingDone = body.onboardingDone !== undefined ? (body.onboardingDone ? 1 : 0) : u.onboarding_done;
    const quietEnabled = body.quietHoursEnabled !== undefined ? (body.quietHoursEnabled ? 1 : 0) : (u.quiet_hours_enabled ?? 1);
    const quietStart = isValidTime(body.quietStart) ? body.quietStart : (u.quiet_start || '22:30');
    const quietEnd = isValidTime(body.quietEnd) ? body.quietEnd : (u.quiet_end || '06:30');
    const bypassQuiet = body.criticalBypassQuiet !== undefined ? (body.criticalBypassQuiet ? 1 : 0) : (u.critical_bypass_quiet ?? 1);
    const voiceReadAloud = body.voiceReadAloud !== undefined ? (body.voiceReadAloud ? 1 : 0) : (u.voice_read_aloud ?? 0);
    const freezeUntil = body.streakFreezeUntil !== undefined ? (body.streakFreezeUntil ? String(body.streakFreezeUntil).slice(0, 10) : null) : u.streak_freeze_until;
    const freezeReason = body.streakFreezeReason !== undefined ? String(body.streakFreezeReason).slice(0, 80) : (u.streak_freeze_reason || '');
    const bioEnabled = body.biometricEnabled !== undefined ? (body.biometricEnabled ? 1 : 0) : (u.biometric_enabled ?? 0);
    const bioCredId = body.biometricCredId !== undefined ? (body.biometricCredId ? String(body.biometricCredId).slice(0, 250) : null) : u.biometric_cred_id;

    db.prepare(`
      UPDATE Users SET
        name = ?, language = ?, theme = ?, default_pre_reminder_min = ?, default_post_followup_min = ?,
        push_enabled = ?, report_frequency = ?, share_medicine_details = ?, share_health_notes = ?,
        quiet_hours_enabled = ?, quiet_start = ?, quiet_end = ?, critical_bypass_quiet = ?,
        voice_read_aloud = ?, streak_freeze_until = ?, streak_freeze_reason = ?,
        biometric_enabled = ?, biometric_cred_id = ?,
        onboarding_done = ?, updated_at = ?
      WHERE id = ?
    `).run(
      name, language, theme, preMin, postMin, pushEnabled, reportFreq, shareMeds, shareNotes,
      quietEnabled, quietStart, quietEnd, bypassQuiet, voiceReadAloud, freezeUntil, freezeReason,
      bioEnabled, bioCredId, onboardingDone, new Date().toISOString(), userId
    );

    const updated = db.prepare('SELECT * FROM Users WHERE id = ?').get(userId);
    return sendJson(res, 200, { user: sanitizeUser(updated) });
  }

  if (req.method === 'POST' && pathname === '/api/settings/revoke-sessions') {
    db.prepare('DELETE FROM Sessions WHERE user_id = ? AND id != ?').run(userId, auth.sessionId);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'GET' && pathname === '/api/settings/export') {
    const habits = db.prepare('SELECT * FROM Habits WHERE user_id = ?').all(userId).map(serializeHabit);
    const goals = db.prepare('SELECT * FROM Goals WHERE user_id = ?').all(userId).map((g) => serializeGoal(g, userId));
    const logs = db.prepare('SELECT habit_id, log_date, scheduled_time, status, source, completed_at FROM HabitLogs WHERE user_id = ? ORDER BY log_date DESC').all(userId);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="nitya-data-export.json"',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify({ exportedAt: new Date().toISOString(), profile: sanitizeUser(auth.user), goals, habits, logs }, null, 2));
    return true;
  }

  if (req.method === 'DELETE' && pathname === '/api/settings/account') {
    db.prepare('DELETE FROM Users WHERE id = ?').run(userId);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': 'nitya_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
  }

  return false;
}
