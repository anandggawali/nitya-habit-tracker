import { getDb } from './db.js';
import { generateId } from './crypto.js';
import { addDays, isHabitScheduledOnDate, parseJsonSafe, todayIso } from './utils.js';

export const BADGE_DEFS = [
  { key: 'first_step', icon: 'sparkle', color: '#14B8A6', check: (s) => s.totalDone >= 1 },
  { key: 'streak_3', icon: 'flame', color: '#F97316', check: (s) => s.bestStreak >= 3 },
  { key: 'streak_7', icon: 'flame', color: '#EF4444', check: (s) => s.bestStreak >= 7 },
  { key: 'streak_21', icon: 'crown', color: '#EAB308', check: (s) => s.bestStreak >= 21 },
  { key: 'streak_30', icon: 'trophy', color: '#8B5CF6', check: (s) => s.bestStreak >= 30 },
  { key: 'med_guardian', icon: 'pill', color: '#EC4899', check: (s) => s.medicineDone >= 10 },
  { key: 'perfect_day', icon: 'sun', color: '#F59E0B', check: (s) => s.perfectDays >= 1 },
  { key: 'century_club', icon: 'award', color: '#0F766E', check: (s) => s.totalDone >= 100 }
];

export function computeUserAnalytics(userId, days = 30) {
  const db = getDb();
  const today = todayIso();
  const habits = db.prepare('SELECT * FROM Habits WHERE user_id = ?').all(userId).map((h) => ({
    ...h,
    days_of_week: parseJsonSafe(h.days_of_week, [0, 1, 2, 3, 4, 5, 6]),
    times_of_day: parseJsonSafe(h.times_of_day, ['08:00'])
  }));

  const heatmapStart = addDays(today, -83); // 12 weeks (84 days)
  const logs = db.prepare('SELECT * FROM HabitLogs WHERE user_id = ? AND log_date >= ?').all(userId, heatmapStart);
  const userRow = db.prepare('SELECT streak_freeze_until FROM Users WHERE id = ?').get(userId);
  const freezeUntil = userRow?.streak_freeze_until || null;

  const logMap = new Map();
  for (const log of logs) {
    logMap.set(`${log.habit_id}|${log.log_date}|${log.scheduled_time}`, log);
  }

  // Daily breakdown for the past 84 days
  const dailySeries = [];
  let perfectDays = 0;
  for (let i = -83; i <= 0; i++) {
    const d = addDays(today, i);
    let scheduled = 0;
    let done = 0;
    let missed = 0;
    let skipped = 0;
    for (const h of habits) {
      if (!isHabitScheduledOnDate(h, d)) continue;
      for (const tm of h.times_of_day) {
        scheduled++;
        const log = logMap.get(`${h.id}|${d}|${tm}`);
        if (log?.status === 'done') done++;
        else if (log?.status === 'skipped' || log?.status === 'snoozed') skipped++;
        else if (d < today || log?.status === 'not_done') missed++;
      }
    }
    const rate = scheduled > 0 ? Math.round((done / scheduled) * 100) : 0;
    if (scheduled > 0 && done === scheduled) perfectDays++;
    dailySeries.push({ date: d, scheduled, done, missed, skipped, rate });
  }

  const windowSlice = dailySeries.slice(-days);
  const windowScheduled = windowSlice.reduce((s, d) => s + d.scheduled, 0);
  const windowDone = windowSlice.reduce((s, d) => s + d.done, 0);
  const windowMissed = windowSlice.reduce((s, d) => s + d.missed, 0);
  const windowSkipped = windowSlice.reduce((s, d) => s + d.skipped, 0);
  const completionRate = windowScheduled > 0 ? Math.round((windowDone / windowScheduled) * 100) : 0;

  // Today's summary
  const todayStats = dailySeries[dailySeries.length - 1] || { scheduled: 0, done: 0, missed: 0, skipped: 0, rate: 0 };

  // Last 7 days summary
  const last7 = dailySeries.slice(-7);
  const last7Sched = last7.reduce((s, d) => s + d.scheduled, 0);
  const last7Done = last7.reduce((s, d) => s + d.done, 0);
  const weeklyRate = last7Sched > 0 ? Math.round((last7Done / last7Sched) * 100) : 0;

  // Streak calculation (days with >= 50% completion or all done; if today is still in progress and 0 done, check starting yesterday)
  let currentStreak = 0;
  let bestStreak = 0;
  let running = 0;
  for (let i = 0; i < dailySeries.length; i++) {
    const d = dailySeries[i];
    if (d.scheduled > 0 && d.rate >= 60) {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else if (d.scheduled > 0 && d.date < today) {
      running = 0;
    }
  }
  // Walk backwards for current streak (respecting active Streak Freeze / Sick Day mode!)
  let idx = dailySeries.length - 1;
  if (dailySeries[idx] && dailySeries[idx].rate < 60 && dailySeries[idx].date === today) {
    idx--;
  }
  while (idx >= 0) {
    const d = dailySeries[idx];
    if (d.scheduled === 0 || (freezeUntil && d.date <= freezeUntil && d.date >= addDays(today, -7))) {
      idx--;
      continue;
    }
    if (d.rate >= 60) {
      currentStreak++;
      idx--;
    } else {
      break;
    }
  }

  // Missed-reason breakdown (powers Insights chart!)
  const reasonCounts = { too_busy: 0, forgot: 0, unwell: 0, out_of_stock: 0 };
  const windowStart = addDays(today, -(days - 1));
  for (const log of logs) {
    if (log.log_date >= windowStart && log.status === 'not_done' && log.miss_reason && reasonCounts[log.miss_reason] !== undefined) {
      reasonCounts[log.miss_reason]++;
    }
  }
  const totalReasons = Object.values(reasonCounts).reduce((a, b) => a + b, 0);
  const missedReasons = Object.entries(reasonCounts).map(([reason, count]) => ({
    reason,
    count,
    pct: totalReasons > 0 ? Math.round((count / totalReasons) * 100) : 0
  }));

  // Smart Rescheduling Suggestions (finds habits frequently missed/snoozed at their scheduled hour)
  const rescheduleSuggestions = [];
  for (const h of habits.filter((x) => x.status === 'active')) {
    const tm = h.times_of_day[0] || '08:00';
    let misses = 0;
    let total = 0;
    for (let i = -13; i <= 0; i++) {
      const d = addDays(today, i);
      if (!isHabitScheduledOnDate(h, d)) continue;
      total++;
      const l = logMap.get(`${h.id}|${d}|${tm}`);
      if (l?.status === 'not_done' || l?.status === 'snoozed' || l?.status === 'skipped' || (d < today && !l)) {
        misses++;
      }
    }
    if (total >= 4 && misses / total >= 0.25) {
      const [hh, mm] = tm.split(':').map(Number);
      const suggestedH = (hh >= 20 ? hh - 1 : hh < 7 ? hh + 1 : hh + 1) % 24;
      const suggestedTime = `${String(suggestedH).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      rescheduleSuggestions.push({
        habitId: h.id,
        title: h.title,
        currentTime: tm,
        suggestedTime,
        missRate: Math.round((misses / total) * 100)
      });
    }
  }

  // Low-stock medicine refill alerts
  const lowStockMeds = db.prepare(`
    SELECT m.*, h.title AS habit_title
    FROM MedicineInventory m
    JOIN Habits h ON h.id = m.habit_id
    WHERE m.user_id = ? AND m.remaining_count <= m.low_stock_threshold
    ORDER BY m.remaining_count ASC
  `).all(userId);

  // Category breakdown (last `days`)
  const categoryStats = {};
  const cats = ['general', 'routine', 'medicine', 'health', 'diet'];
  for (const c of cats) {
    categoryStats[c] = { category: c, scheduled: 0, done: 0, missed: 0, rate: 0 };
  }
  for (const h of habits) {
    const cat = categoryStats[h.category] || categoryStats.general;
    for (let i = -(days - 1); i <= 0; i++) {
      const d = addDays(today, i);
      if (!isHabitScheduledOnDate(h, d)) continue;
      for (const tm of h.times_of_day) {
        cat.scheduled++;
        const log = logMap.get(`${h.id}|${d}|${tm}`);
        if (log?.status === 'done') cat.done++;
        else if (d < today || log?.status === 'not_done') cat.missed++;
      }
    }
  }
  for (const c of cats) {
    const cat = categoryStats[c];
    cat.rate = cat.scheduled > 0 ? Math.round((cat.done / cat.scheduled) * 100) : 0;
  }

  // Total all-time done & medicine done
  const totalDoneRow = db.prepare("SELECT COUNT(*) AS cnt FROM HabitLogs WHERE user_id = ? AND status = 'done'").get(userId);
  const medDoneRow = db.prepare(`
    SELECT COUNT(*) AS cnt FROM HabitLogs l
    JOIN Habits h ON h.id = l.habit_id
    WHERE l.user_id = ? AND l.status = 'done' AND h.category = 'medicine'
  `).get(userId);
  const totalDone = totalDoneRow?.cnt || 0;
  const medicineDone = medDoneRow?.cnt || 0;

  // Missed critical medicines in last 7 days
  const missedMedicines = [];
  for (const h of habits.filter((x) => x.category === 'medicine' && x.status === 'active')) {
    for (let i = -6; i <= 0; i++) {
      const d = addDays(today, i);
      if (!isHabitScheduledOnDate(h, d)) continue;
      for (const tm of h.times_of_day) {
        const log = logMap.get(`${h.id}|${d}|${tm}`);
        if (log?.status === 'not_done' || (d < today && !log)) {
          missedMedicines.push({ habitId: h.id, title: h.title, date: d, time: tm });
        }
      }
    }
  }

  // Unlock achievements
  const statsForBadges = { totalDone, bestStreak, medicineDone, perfectDays };
  const unlockedNow = [];
  const existingBadges = new Set(
    db.prepare('SELECT badge_key FROM Achievements WHERE user_id = ?').all(userId).map((r) => r.badge_key)
  );
  const nowIso = new Date().toISOString();
  for (const b of BADGE_DEFS) {
    if (b.check(statsForBadges) && !existingBadges.has(b.key)) {
      db.prepare('INSERT OR IGNORE INTO Achievements (id, user_id, badge_key, unlocked_at) VALUES (?, ?, ?, ?)').run(
        generateId('ach'),
        userId,
        b.key,
        nowIso
      );
      unlockedNow.push(b.key);
      existingBadges.add(b.key);
    }
  }
  const badgeRows = db.prepare('SELECT badge_key, unlocked_at FROM Achievements WHERE user_id = ?').all(userId);
  const unlockedMap = new Map(badgeRows.map((r) => [r.badge_key, r.unlocked_at]));
  const achievements = BADGE_DEFS.map((b) => ({
    key: b.key,
    icon: b.icon,
    color: b.color,
    unlocked: unlockedMap.has(b.key),
    unlockedAt: unlockedMap.get(b.key) || null
  }));

  // Empathetic coaching message key (never guilt-tripping!)
  let coaching;
  if (todayStats.scheduled > 0 && todayStats.done === todayStats.scheduled) {
    coaching = { tone: 'celebrate', key: 'coach.perfect_today', tipKey: 'coach.tip_celebrate' };
  } else if (missedMedicines.length >= 2) {
    coaching = { tone: 'gentle_care', key: 'coach.missed_meds', tipKey: 'coach.tip_med_anchor' };
  } else if (currentStreak >= 7) {
    coaching = { tone: 'momentum', key: 'coach.strong_streak', tipKey: 'coach.tip_keep_steady' };
  } else if (weeklyRate < 60 && windowScheduled > 0) {
    coaching = { tone: 'empathetic', key: 'coach.gentle_restart', tipKey: 'coach.tip_tiny_step' };
  } else if (todayStats.missed > 0) {
    coaching = { tone: 'supportive', key: 'coach.midday_check', tipKey: 'coach.tip_next_win' };
  } else {
    coaching = { tone: 'calm', key: 'coach.steady_progress', tipKey: 'coach.tip_hydrate' };
  }

  return {
    today: todayStats,
    weeklyRate,
    completionRate,
    windowDays: days,
    windowScheduled,
    windowDone,
    windowMissed,
    windowSkipped,
    currentStreak,
    bestStreak,
    totalDone,
    perfectDays,
    activeHabitsCount: habits.filter((h) => h.status === 'active').length,
    pausedHabitsCount: habits.filter((h) => h.status === 'paused').length,
    heatmap: dailySeries,
    chartSeries: windowSlice,
    categories: Object.values(categoryStats),
    missedMedicines,
    missedReasons,
    rescheduleSuggestions: rescheduleSuggestions.slice(0, 3),
    lowStockMeds,
    streakFreezeUntil: freezeUntil,
    achievements,
    newlyUnlocked: unlockedNow,
    coaching
  };
}

export function computeGoalProgress(goal, userId) {
  const db = getDb();
  const today = todayIso();
  const habits = db.prepare('SELECT * FROM Habits WHERE user_id = ? AND goal_id = ?').all(userId, goal.id).map((h) => ({
    ...h,
    days_of_week: parseJsonSafe(h.days_of_week, [0, 1, 2, 3, 4, 5, 6]),
    times_of_day: parseJsonSafe(h.times_of_day, ['08:00']),
    _ignoreCreatedAt: true
  }));

  const start = goal.start_date;
  const end = goal.end_date;
  const effectiveEnd = today < end ? today : end;

  const totalDays = Math.max(1, Math.round((new Date(end) - new Date(start)) / 86400000) + 1);
  const elapsedDays = Math.max(0, Math.min(totalDays, Math.round((new Date(effectiveEnd) - new Date(start)) / 86400000) + 1));
  const timeProgress = Math.round((elapsedDays / totalDays) * 100);

  if (habits.length === 0) {
    return {
      totalDays,
      elapsedDays,
      remainingDays: Math.max(0, totalDays - elapsedDays),
      timeProgress,
      scheduledCount: 0,
      doneCount: 0,
      completionRate: 0,
      linkedHabits: []
    };
  }

  const habitIds = habits.map((h) => h.id);
  const logs = db.prepare(
    `SELECT * FROM HabitLogs WHERE user_id = ? AND log_date >= ? AND log_date <= ? AND habit_id IN (${habitIds.map(() => '?').join(',')})`
  ).all(userId, start, effectiveEnd, ...habitIds);
  const logMap = new Map(logs.map((l) => [`${l.habit_id}|${l.log_date}|${l.scheduled_time}`, l]));

  let scheduledCount = 0;
  let doneCount = 0;
  let cursor = start;
  while (cursor <= effectiveEnd) {
    for (const h of habits) {
      if (!isHabitScheduledOnDate(h, cursor)) continue;
      for (const tm of h.times_of_day) {
        scheduledCount++;
        if (logMap.get(`${h.id}|${cursor}|${tm}`)?.status === 'done') doneCount++;
      }
    }
    cursor = addDays(cursor, 1);
  }

  return {
    totalDays,
    elapsedDays,
    remainingDays: Math.max(0, totalDays - elapsedDays),
    timeProgress,
    scheduledCount,
    doneCount,
    completionRate: scheduledCount > 0 ? Math.round((doneCount / scheduledCount) * 100) : 0,
    linkedHabits: habits.map((h) => ({ id: h.id, title: h.title, category: h.category, color: h.color }))
  };
}
