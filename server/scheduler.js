import { getDb } from './db.js';
import { generateId } from './crypto.js';
import { addDays, isHabitScheduledOnDate, parseJsonSafe, todayIso } from './utils.js';
import { computeUserAnalytics } from './analytics.js';

function combineDateAndTime(isoDate, hhmm, offsetMinutes = 0) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const [hh, mm] = String(hhmm || '08:00').split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh, mm + offsetMinutes, 0, 0);
  return dt;
}

// Ensure dual-stage notifications (Pre: 0-15 min before, Post: 10-15 min after) exist for today's active habits
export function syncDualStageNotificationsForUser(userId) {
  const db = getDb();
  const user = db.prepare('SELECT id, language, push_enabled FROM Users WHERE id = ?').get(userId);
  if (!user) return [];

  const today = todayIso();
  const habits = db.prepare("SELECT * FROM Habits WHERE user_id = ? AND status = 'active' AND reminder_enabled = 1").all(userId);
  const existingLogs = db.prepare('SELECT habit_id, scheduled_time, status FROM HabitLogs WHERE user_id = ? AND log_date = ?').all(userId, today);
  const logSet = new Map(existingLogs.map((l) => [`${l.habit_id}|${l.scheduled_time}`, l.status]));

  const created = [];
  const nowIso = new Date().toISOString();

  for (const h of habits) {
    const parsedHabit = {
      ...h,
      days_of_week: parseJsonSafe(h.days_of_week, [0, 1, 2, 3, 4, 5, 6]),
      times_of_day: parseJsonSafe(h.times_of_day, ['08:00'])
    };
    if (!isHabitScheduledOnDate(parsedHabit, today)) continue;

    for (const tm of parsedHabit.times_of_day) {
      const loggedStatus = logSet.get(`${h.id}|${tm}`);
      // Pre-task reminder (0 to 15 minutes before)
      const preMin = Math.max(0, Math.min(15, Number(h.pre_reminder_min ?? 10)));
      const preExists = db.prepare(`
        SELECT id FROM Notifications WHERE user_id = ? AND habit_id = ? AND log_date = ? AND scheduled_time = ? AND stage = 'pre'
      `).get(userId, h.id, today, tm);

      if (!preExists && !loggedStatus) {
        const preTime = combineDateAndTime(today, tm, -preMin);
        const nowMs = Date.now();
        // Exact-time rule: only ring if scheduled within the last 2 minutes; past alerts stay expired quietly!
        const status = preTime.getTime() > nowMs ? 'pending' : (nowMs - preTime.getTime() <= 120_000 ? 'delivered' : 'expired');
        const titleKey = h.category === 'medicine' ? 'Upcoming Medicine' : 'Upcoming Habit';
        const body = `${h.title} — ${preMin === 0 ? 'scheduled now' : `in ${preMin} min`} (${tm})`;
        const id = generateId('ntf');
        db.prepare(`
          INSERT INTO Notifications (id, user_id, habit_id, stage, title, body, scheduled_for, status, log_date, scheduled_time, created_at)
          VALUES (?, ?, ?, 'pre', ?, ?, ?, ?, ?, ?, ?)
        `).run(id, userId, h.id, titleKey, body, preTime.toISOString(), status, today, tm, nowIso);
        created.push(id);
      }

      // Post-task follow-up (10 to 15 minutes after)
      const postMin = Math.max(10, Math.min(15, Number(h.post_followup_min ?? 15)));
      const postExists = db.prepare(`
        SELECT id FROM Notifications WHERE user_id = ? AND habit_id = ? AND log_date = ? AND scheduled_time = ? AND stage = 'post'
      `).get(userId, h.id, today, tm);

      if (!postExists && loggedStatus !== 'done' && loggedStatus !== 'skipped') {
        const postTime = combineDateAndTime(today, tm, postMin);
        const nowMs = Date.now();
        const status = postTime.getTime() > nowMs ? 'pending' : (nowMs - postTime.getTime() <= 120_000 ? 'delivered' : 'expired');
        const title = h.category === 'medicine' ? 'Medicine Check-In' : 'Did you complete this?';
        const body = `Have you completed "${h.title}" scheduled at ${tm}?`;
        const id = generateId('ntf');
        db.prepare(`
          INSERT INTO Notifications (id, user_id, habit_id, stage, title, body, scheduled_for, status, log_date, scheduled_time, created_at)
          VALUES (?, ?, ?, 'post', ?, ?, ?, ?, ?, ?, ?)
        `).run(id, userId, h.id, title, body, postTime.toISOString(), status, today, tm, nowIso);
        created.push(id);
      }
    }
  }

  return created;
}

// Generate an automated summary report for a mentor link
export function generateMentorReport(link, period = 'weekly') {
  const db = getDb();
  const today = todayIso();
  const days = period === 'daily' ? 1 : period === 'monthly' ? 30 : 7;
  const periodStart = addDays(today, -(days - 1));
  const analytics = computeUserAnalytics(link.dependent_id, days);

  const dependent = db.prepare('SELECT id, name, email FROM Users WHERE id = ?').get(link.dependent_id);
  const habits = db.prepare('SELECT * FROM Habits WHERE user_id = ?').all(link.dependent_id).map((h) => ({
    ...h,
    times_of_day: parseJsonSafe(h.times_of_day, ['08:00']),
    days_of_week: parseJsonSafe(h.days_of_week, [0, 1, 2, 3, 4, 5, 6])
  }));

  const logs = db.prepare('SELECT * FROM HabitLogs WHERE user_id = ? AND log_date >= ? AND log_date <= ?').all(
    link.dependent_id,
    periodStart,
    today
  );
  const logMap = new Map(logs.map((l) => [`${l.habit_id}|${l.log_date}|${l.scheduled_time}`, l]));

  const missedItems = [];
  for (const h of habits) {
    // Enforce granular per-habit privacy toggle!
    if (h.share_with_mentor === 0) continue;
    if (h.category === 'medicine' && !link.share_medicines) continue;
    let cursor = periodStart;
    while (cursor <= today) {
      if (isHabitScheduledOnDate(h, cursor)) {
        for (const tm of h.times_of_day) {
          const log = logMap.get(`${h.id}|${cursor}|${tm}`);
          if (log?.status === 'not_done' || (cursor < today && !log)) {
            missedItems.push({
              title: h.title,
              category: h.category,
              isCritical: Boolean(h.is_critical),
              date: cursor,
              time: tm
            });
          }
        }
      }
      cursor = addDays(cursor, 1);
    }
  }

  const categoryBreakdown = analytics.categories
    .filter((c) => c.scheduled > 0)
    .filter((c) => !(c.category === 'medicine' && !link.share_medicines));

  const summary = {
    dependentName: dependent?.name || 'Dependent',
    period,
    periodStart,
    periodEnd: today,
    completionRate: analytics.completionRate,
    currentStreak: analytics.currentStreak,
    bestStreak: analytics.bestStreak,
    categoryBreakdown,
    missedItems: missedItems.slice(0, 15),
    missedMedicinesCount: missedItems.filter((m) => m.category === 'medicine').length,
    encouragement:
      analytics.completionRate >= 80
        ? 'Wonderful consistency! Keep celebrating the wins together.'
        : analytics.completionRate >= 55
        ? 'Steady effort this period. A warm check-in can help boost momentum.'
        : 'Could use gentle encouragement and a simpler daily routine this week.'
  };

  const now = new Date().toISOString();
  const reportId = generateId('rpt');
  db.prepare(`
    INSERT INTO Reports (
      id, mentor_link_id, dependent_id, mentor_id, period, period_start, period_end,
      completion_rate, total_scheduled, total_done, total_missed, total_skipped, current_streak,
      summary_json, delivery_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?)
  `).run(
    reportId,
    link.id,
    link.dependent_id,
    link.mentor_id,
    period,
    periodStart,
    today,
    analytics.completionRate,
    analytics.windowScheduled,
    analytics.windowDone,
    analytics.windowMissed,
    analytics.windowSkipped,
    analytics.currentStreak,
    JSON.stringify(summary),
    now
  );

  db.prepare('UPDATE MentorLinks SET last_report_at = ?, updated_at = ? WHERE id = ?').run(now, now, link.id);

  // Notify mentor if linked
  if (link.mentor_id) {
    db.prepare(`
      INSERT INTO Notifications (id, user_id, stage, title, body, scheduled_for, status, created_at)
      VALUES (?, ?, 'report', ?, ?, ?, 'delivered', ?)
    `).run(
      generateId('ntf'),
      link.mentor_id,
      `${period[0].toUpperCase() + period.slice(1)} Report: ${summary.dependentName}`,
      `${summary.completionRate}% completed · ${summary.missedMedicinesCount} missed medicines · ${summary.currentStreak}d streak`,
      now,
      now
    );
  }

  return {
    id: reportId,
    mentorLinkId: link.id,
    period,
    periodStart,
    periodEnd: today,
    completionRate: analytics.completionRate,
    totalScheduled: analytics.windowScheduled,
    totalDone: analytics.windowDone,
    totalMissed: analytics.windowMissed,
    totalSkipped: analytics.windowSkipped,
    currentStreak: analytics.currentStreak,
    summary,
    deliveryStatus: 'sent',
    createdAt: now
  };
}

let schedulerTimer = null;

export function startBackgroundScheduler() {
  if (schedulerTimer) return;
  const tick = () => {
    try {
      const db = getDb();
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const graceIso = new Date(nowMs - 120_000).toISOString();

      // Exact-time rule: ONLY ring notifications whose scheduled time falls inside the current 2-minute window!
      db.prepare("UPDATE Notifications SET status = 'delivered' WHERE status = 'pending' AND scheduled_for <= ? AND scheduled_for >= ?").run(nowIso, graceIso);
      // Quietly expire stale past-due alerts so opening the app later never dumps all old notifications at once
      db.prepare("UPDATE Notifications SET status = 'expired' WHERE status = 'pending' AND scheduled_for < ?").run(graceIso);

      // Sync daily dual-stage notifications for active users
      const users = db.prepare('SELECT id FROM Users').all();
      for (const u of users) {
        syncDualStageNotificationsForUser(u.id);
      }

      // Check automated mentor report schedules
      const links = db.prepare("SELECT * FROM MentorLinks WHERE status = 'approved'").all();
      for (const link of links) {
        const lastMs = link.last_report_at ? new Date(link.last_report_at).getTime() : 0;
        const intervalHours = link.report_frequency === 'daily' ? 24 : link.report_frequency === 'monthly' ? 24 * 30 : 24 * 7;
        if (nowMs - lastMs >= intervalHours * 3600 * 1000) {
          generateMentorReport(link, link.report_frequency);
        }
      }
    } catch (err) {
      console.error('[Scheduler] Error:', err.message);
    }
  };
  tick();
  schedulerTimer = setInterval(tick, 15 * 1000);
  if (schedulerTimer.unref) schedulerTimer.unref();
}
