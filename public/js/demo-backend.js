// Client-side Local API Adapter for Static GitHub Pages Live Demo (v3)
// Mirrors the full Node.js + SQLite backend using localStorage including:
// 6-digit PIN auth, MedicineInventory & refill alerts, habit stacking, granular privacy,
// miss reason tags, critical escalations, mentor cheers, streak freeze,
// smart rescheduling suggestions, and doctor-ready 1m/3m PDF reports.

const STORAGE_KEY = 'nitya_demo_db_v3';

function isValidPin(val) {
  return /^\d{6}$/.test(String(val || '').trim());
}

const BADGE_DEFS = [
  { key: 'first_step', icon: 'sparkle', color: '#14B8A6', check: (s) => s.totalDone >= 1 },
  { key: 'streak_3', icon: 'flame', color: '#F97316', check: (s) => s.bestStreak >= 3 },
  { key: 'streak_7', icon: 'flame', color: '#EF4444', check: (s) => s.bestStreak >= 7 },
  { key: 'streak_21', icon: 'crown', color: '#EAB308', check: (s) => s.bestStreak >= 21 },
  { key: 'streak_30', icon: 'trophy', color: '#8B5CF6', check: (s) => s.bestStreak >= 30 },
  { key: 'med_guardian', icon: 'pill', color: '#EC4899', check: (s) => s.medicineDone >= 10 },
  { key: 'perfect_day', icon: 'sun', color: '#F59E0B', check: (s) => s.perfectDays >= 1 },
  { key: 'century_club', icon: 'award', color: '#0F766E', check: (s) => s.totalDone >= 100 }
];

const CAT_COLORS = {
  general: '#0F766E',
  routine: '#6366F1',
  medicine: '#E11D48',
  health: '#059669',
  diet: '#D97706'
};

let staticDataPromise = null;
async function getStaticData() {
  if (!staticDataPromise) {
    staticDataPromise = import('./static-data.js').catch(() => ({
      STATIC_TRANSLATIONS: { en: {}, hi: {}, mr: {} },
      STATIC_TEMPLATES: []
    }));
  }
  return staticDataPromise;
}

function todayIso(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(isoDate, delta) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return todayIso(dt);
}

function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

function isScheduledOn(h, isoDate) {
  if (!h || h.status === 'paused') return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay();
  if (h.frequency === 'daily') return true;
  if (h.frequency === 'monthly') {
    const target = Math.min(Number(h.dayOfMonth) || 1, new Date(y, m, 0).getDate());
    return d === target;
  }
  return (h.daysOfWeek || [0, 1, 2, 3, 4, 5, 6]).includes(dow);
}

function makeSeedDb() {
  const today = todayIso();
  const nowIso = new Date().toISOString();
  const aaravId = 'usr_aarav_demo';
  const meeraId = 'usr_meera_demo';

  const users = [
    {
      id: aaravId, email: 'aarav@nitya.app', pin: '123456', name: 'Aarav Sharma', role: 'user',
      language: localStorage.getItem('nitya_lang') || 'en',
      theme: localStorage.getItem('nitya_theme') || 'light',
      inviteCode: 'NT-AARV-7K2', onboardingDone: true, timezone: 'Asia/Kolkata',
      defaultPreReminderMin: 10, defaultPostFollowupMin: 15, pushEnabled: true,
      quietHoursEnabled: true, quietStart: '22:30', quietEnd: '06:30', criticalBypassQuiet: true,
      voiceReadAloud: false, streakFreezeUntil: null, streakFreezeReason: '',
      biometricEnabled: false, biometricCredId: null,
      reportFrequency: 'weekly', shareMedicineDetails: true, shareHealthNotes: false,
      createdAt: addDays(today, -65) + 'T07:00:00.000Z'
    },
    {
      id: meeraId, email: 'meera@nitya.app', pin: '654321', name: 'Dr. Meera Kulkarni', role: 'both',
      language: localStorage.getItem('nitya_lang') || 'en',
      theme: localStorage.getItem('nitya_theme') || 'light',
      inviteCode: 'NT-MERA-4M9', onboardingDone: true, timezone: 'Asia/Kolkata',
      defaultPreReminderMin: 5, defaultPostFollowupMin: 10, pushEnabled: true,
      quietHoursEnabled: true, quietStart: '22:30', quietEnd: '06:30', criticalBypassQuiet: true,
      voiceReadAloud: false, streakFreezeUntil: null, streakFreezeReason: '',
      biometricEnabled: false, biometricCredId: null,
      reportFrequency: 'weekly', shareMedicineDetails: true, shareHealthNotes: false,
      createdAt: addDays(today, -65) + 'T07:00:00.000Z'
    }
  ];

  const goals = [
    {
      id: 'goal_heart_90', userId: aaravId, title: '90-Day Heart Health & BP Plan',
      description: 'Maintain consistent morning BP medication, 30-min brisk walks, and daily readings.',
      category: 'health', horizon: '3m', durationDays: 90, targetRate: 90,
      startDate: addDays(today, -42), endDate: addDays(today, 47), status: 'active', color: '#059669', createdAt: nowIso
    },
    {
      id: 'goal_mind_30', userId: aaravId, title: '30-Day Calm Sleep & Reading',
      description: 'Read 20 minutes and unwind screen-free before bed every evening.',
      category: 'routine', horizon: '1m', durationDays: 30, targetRate: 80,
      startDate: addDays(today, -14), endDate: addDays(today, 15), status: 'active', color: '#6366F1', createdAt: nowIso
    },
    {
      id: 'goal_diet_180', userId: aaravId, title: '6-Month Balanced Nutrition Habit',
      description: 'Consistent hydration, protein-rich breakfasts, and seasonal evening snacks.',
      category: 'diet', horizon: '6m', durationDays: 180, targetRate: 85,
      startDate: addDays(today, -50), endDate: addDays(today, 129), status: 'active', color: '#D97706', createdAt: nowIso
    }
  ];

  const habits = [
    {
      id: 'hab_bp_med', userId: aaravId, goalId: 'goal_heart_90', anchorHabitId: 'hab_breakfast',
      title: 'Morning BP Tablet (Telmisartan 40mg)', category: 'medicine',
      notes: 'Take 1 tablet with warm water 15 min after breakfast. Prescribed by Dr. Meera.',
      encrypted: true, frequency: 'daily', daysOfWeek: [0,1,2,3,4,5,6], dayOfMonth: 1,
      timesOfDay: ['08:00'], preReminderMin: 10, postFollowupMin: 15,
      reminderEnabled: true, isCritical: true, shareWithMentor: true, status: 'active',
      color: '#E11D48', icon: 'pill', rate: 0.92, createdAt: nowIso,
      inventory: { remainingCount: 4, lowStockThreshold: 5, unitLabel: 'tablets', lowStock: true, lastRefillAt: addDays(today, -26) }
    },
    {
      id: 'hab_walk', userId: aaravId, goalId: 'goal_heart_90', anchorHabitId: 'hab_stretch',
      title: '30-Min Morning Brisk Walk', category: 'health',
      notes: 'Aim for 3,500+ steps in the park. Gentle cooldown stretches after.',
      encrypted: true, frequency: 'daily', daysOfWeek: [0,1,2,3,4,5,6], dayOfMonth: 1,
      timesOfDay: ['07:00'], preReminderMin: 10, postFollowupMin: 15,
      reminderEnabled: true, isCritical: false, shareWithMentor: true, status: 'active',
      color: '#059669', icon: 'activity', rate: 0.84, createdAt: nowIso
    },
    {
      id: 'hab_stretch', userId: aaravId, goalId: 'goal_mind_30', anchorHabitId: null,
      title: 'Morning Pranayama & Stretch', category: 'routine',
      notes: 'Anulom Vilom (5 min) + neck & back mobility routine.',
      encrypted: true, frequency: 'daily', daysOfWeek: [0,1,2,3,4,5,6], dayOfMonth: 1,
      timesOfDay: ['06:30'], preReminderMin: 5, postFollowupMin: 10,
      reminderEnabled: true, isCritical: false, shareWithMentor: true, status: 'active',
      color: '#6366F1', icon: 'sun', rate: 0.81, createdAt: nowIso
    },
    {
      id: 'hab_water', userId: aaravId, goalId: 'goal_diet_180', anchorHabitId: null,
      title: 'Hydration — 2 Glasses of Water', category: 'diet',
      notes: 'Room temperature water between meals to support digestion.',
      encrypted: true, frequency: 'daily', daysOfWeek: [0,1,2,3,4,5,6], dayOfMonth: 1,
      timesOfDay: ['10:30', '15:30'], preReminderMin: 5, postFollowupMin: 10,
      reminderEnabled: true, isCritical: false, shareWithMentor: true, status: 'active',
      color: '#D97706', icon: 'droplet', rate: 0.86, createdAt: nowIso
    },
    {
      id: 'hab_breakfast', userId: aaravId, goalId: 'goal_diet_180', anchorHabitId: null,
      title: 'Balanced Protein Breakfast', category: 'diet',
      notes: 'Sprouts, oats, or dal chilla with one seasonal fruit.',
      encrypted: true, frequency: 'daily', daysOfWeek: [0,1,2,3,4,5,6], dayOfMonth: 1,
      timesOfDay: ['08:15'], preReminderMin: 10, postFollowupMin: 15,
      reminderEnabled: true, isCritical: false, shareWithMentor: true, status: 'active',
      color: '#EA580C', icon: 'utensils', rate: 0.88, createdAt: nowIso
    },
    {
      id: 'hab_evening_med', userId: aaravId, goalId: 'goal_heart_90', anchorHabitId: null,
      title: 'Evening Vitamin & Omega-3', category: 'medicine',
      notes: 'Take immediately after dinner with plenty of water.',
      encrypted: true, frequency: 'daily', daysOfWeek: [0,1,2,3,4,5,6], dayOfMonth: 1,
      timesOfDay: ['20:30'], preReminderMin: 15, postFollowupMin: 15,
      reminderEnabled: true, isCritical: true, shareWithMentor: true, status: 'active',
      color: '#DB2777', icon: 'pill', rate: 0.71, createdAt: nowIso,
      inventory: { remainingCount: 18, lowStockThreshold: 5, unitLabel: 'capsules', lowStock: false, lastRefillAt: addDays(today, -12) }
    },
    {
      id: 'hab_reading', userId: aaravId, goalId: 'goal_mind_30', anchorHabitId: null,
      title: 'Read 20 Minutes Before Bed', category: 'general',
      notes: 'Personal wind-down habit — kept private from mentor.',
      encrypted: true, frequency: 'daily', daysOfWeek: [0,1,2,3,4,5,6], dayOfMonth: 1,
      timesOfDay: ['21:30'], preReminderMin: 10, postFollowupMin: 10,
      reminderEnabled: true, isCritical: false, shareWithMentor: false, status: 'active',
      color: '#0F766E', icon: 'book', rate: 0.68, createdAt: nowIso
    },
    {
      id: 'hab_vitd', userId: aaravId, goalId: 'goal_heart_90', anchorHabitId: null,
      title: 'Weekly Vitamin D3 (60K IU)', category: 'medicine',
      notes: 'Sunday morning sachet/capsule after breakfast.',
      encrypted: true, frequency: 'weekly', daysOfWeek: [0], dayOfMonth: 1,
      timesOfDay: ['09:00'], preReminderMin: 15, postFollowupMin: 15,
      reminderEnabled: true, isCritical: true, shareWithMentor: true, status: 'active',
      color: '#BE123C', icon: 'pill', rate: 0.9, createdAt: nowIso,
      inventory: { remainingCount: 3, lowStockThreshold: 2, unitLabel: 'sachets', lowStock: false, lastRefillAt: addDays(today, -30) }
    },
    {
      id: 'hab_strength', userId: aaravId, goalId: 'goal_heart_90', anchorHabitId: null,
      title: 'Light Strength & Yoga Flow', category: 'health',
      notes: 'Mon, Wed, Fri afternoon mobility and resistance bands.',
      encrypted: true, frequency: 'custom', daysOfWeek: [1,3,5], dayOfMonth: 1,
      timesOfDay: ['17:30'], preReminderMin: 10, postFollowupMin: 15,
      reminderEnabled: true, isCritical: false, shareWithMentor: true, status: 'active',
      color: '#10B981', icon: 'activity', rate: 0.72, createdAt: nowIso
    },
    {
      id: 'hab_monthly_refill', userId: aaravId, goalId: 'goal_heart_90', anchorHabitId: null,
      title: 'Monthly Prescription & Vitals Review', category: 'routine',
      notes: 'Verify medicine stock and export monthly summary for Dr. Meera.',
      encrypted: true, frequency: 'monthly', daysOfWeek: [0,1,2,3,4,5,6], dayOfMonth: Number(today.slice(8, 10)),
      timesOfDay: ['11:00'], preReminderMin: 15, postFollowupMin: 15,
      reminderEnabled: true, isCritical: false, shareWithMentor: true, status: 'active',
      color: '#7C3AED', icon: 'clipboard', rate: 1.0, createdAt: nowIso
    },
    {
      id: 'hab_meera_tea', userId: meeraId, goalId: null, anchorHabitId: null,
      title: 'Evening Mindful Herbal Tea', category: 'routine',
      notes: '10-minute pause between patient consultations.',
      encrypted: true, frequency: 'daily', daysOfWeek: [0,1,2,3,4,5,6], dayOfMonth: 1,
      timesOfDay: ['16:30'], preReminderMin: 5, postFollowupMin: 10,
      reminderEnabled: true, isCritical: false, shareWithMentor: true, status: 'active',
      color: '#6366F1', icon: 'heart', rate: 0.85, createdAt: nowIso
    },
    {
      id: 'hab_meera_walk', userId: meeraId, goalId: null, anchorHabitId: null,
      title: 'Sunset Walk — 25 Minutes', category: 'health',
      notes: 'Relax eyes and get gentle movement after clinic hours.',
      encrypted: true, frequency: 'daily', daysOfWeek: [0,1,2,3,4,5,6], dayOfMonth: 1,
      timesOfDay: ['18:30'], preReminderMin: 10, postFollowupMin: 15,
      reminderEnabled: true, isCritical: false, shareWithMentor: true, status: 'active',
      color: '#059669', icon: 'activity', rate: 0.8, createdAt: nowIso
    }
  ];

  const missReasons = ['too_busy', 'forgot', 'forgot', 'unwell', 'out_of_stock', 'too_busy'];
  const logs = [];
  let seed = 421337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let offset = -59; offset <= 0; offset++) {
    const d = addDays(today, offset);
    const boost = offset >= -14 ? 0.08 : offset >= -30 ? 0.02 : -0.04;
    for (const h of habits) {
      if (!isScheduledOn(h, d)) continue;
      for (const tm of h.timesOfDay) {
        if (offset === 0) {
          if (h.userId === aaravId && tm <= '08:30') {
            logs.push({ id: uid('log'), habitId: h.id, userId: h.userId, logDate: d, scheduledTime: tm, status: 'done', missReason: '', source: 'notification', completedAt: `${d}T${tm}:00.000Z` });
          }
          continue;
        }
        const p = Math.min(0.97, (h.rate || 0.8) + boost);
        const r = rand();
        const status = r <= p ? 'done' : r <= p + 0.08 ? 'skipped' : 'not_done';
        const missReason = status === 'not_done' ? missReasons[Math.floor(rand() * missReasons.length)] : '';
        logs.push({ id: uid('log'), habitId: h.id, userId: h.userId, logDate: d, scheduledTime: tm, status, missReason, source: r < 0.45 ? 'notification' : 'seed', completedAt: status === 'done' ? `${d}T${tm}:00.000Z` : null });
      }
    }
  }

  const mentorLinks = [
    {
      id: 'ml_aarav_meera', dependent_id: aaravId, mentor_id: meeraId,
      mentor_email: 'meera@nitya.app', relationship: 'doctor', invite_code: 'NT-AARV-7K2',
      status: 'approved', report_frequency: 'weekly', share_medicines: 1, share_notes: 0,
      initiated_by: 'dependent', created_at: addDays(today, -35) + 'T09:00:00.000Z'
    }
  ];

  // Quiet on start — notifications ring strictly at their exact scheduled times!
  const notifications = [];

  const db = { users, currentUserId: aaravId, habits, goals, logs, mentorLinks, notifications, reports: [], resets: {} };
  db.reports.push(buildReport(db, mentorLinks[0], 'daily'));
  db.reports.push(buildReport(db, mentorLinks[0], 'weekly'));
  db.reports.push(buildReport(db, mentorLinks[0], 'monthly'));
  return db;
}

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const fresh = makeSeedDb();
  saveDb(fresh);
  return fresh;
}

function saveDb(db) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch {}
}

function publicUser(u) {
  if (!u) return null;
  const { pin, password, ...rest } = u;
  return rest;
}

function computeAnalytics(db, userId, days = 30) {
  const today = todayIso();
  const user = db.users.find((u) => u.id === userId);
  const freezeUntil = user?.streakFreezeUntil || null;
  const habits = db.habits.filter((h) => h.userId === userId);
  const logs = db.logs.filter((l) => l.userId === userId);
  const logMap = new Map(logs.map((l) => [`${l.habitId}|${l.logDate}|${l.scheduledTime}`, l]));

  const dailySeries = [];
  let perfectDays = 0;
  for (let i = -83; i <= 0; i++) {
    const d = addDays(today, i);
    let scheduled = 0, done = 0, missed = 0, skipped = 0;
    for (const h of habits) {
      if (!isScheduledOn(h, d)) continue;
      for (const tm of h.timesOfDay) {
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

  const todayStats = dailySeries[dailySeries.length - 1] || { scheduled: 0, done: 0, missed: 0, skipped: 0, rate: 0 };
  const last7 = dailySeries.slice(-7);
  const l7s = last7.reduce((s, d) => s + d.scheduled, 0);
  const l7d = last7.reduce((s, d) => s + d.done, 0);
  const weeklyRate = l7s > 0 ? Math.round((l7d / l7s) * 100) : 0;

  let currentStreak = 0, bestStreak = 0, running = 0;
  for (const d of dailySeries) {
    if (d.scheduled > 0 && d.rate >= 60) {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else if (d.scheduled > 0 && d.date < today) running = 0;
  }
  let idx = dailySeries.length - 1;
  if (dailySeries[idx] && dailySeries[idx].rate < 60 && dailySeries[idx].date === today) idx--;
  while (idx >= 0) {
    const d = dailySeries[idx];
    if (d.scheduled === 0 || (freezeUntil && d.date <= freezeUntil && d.date >= addDays(today, -7))) { idx--; continue; }
    if (d.rate >= 60) { currentStreak++; idx--; } else break;
  }

  const reasonCounts = { too_busy: 0, forgot: 0, unwell: 0, out_of_stock: 0 };
  const windowStart = addDays(today, -(days - 1));
  for (const l of logs) {
    if (l.logDate >= windowStart && l.status === 'not_done' && l.missReason && reasonCounts[l.missReason] !== undefined) {
      reasonCounts[l.missReason]++;
    }
  }
  const totalReasons = Object.values(reasonCounts).reduce((a, b) => a + b, 0);
  const missedReasons = Object.entries(reasonCounts).map(([reason, count]) => ({
    reason, count, pct: totalReasons > 0 ? Math.round((count / totalReasons) * 100) : 0
  }));

  const rescheduleSuggestions = [];
  for (const h of habits.filter((x) => x.status === 'active')) {
    const tm = h.timesOfDay[0] || '08:00';
    let misses = 0, total = 0;
    for (let i = -13; i <= 0; i++) {
      const d = addDays(today, i);
      if (!isScheduledOn(h, d)) continue;
      total++;
      const l = logMap.get(`${h.id}|${d}|${tm}`);
      if (l?.status === 'not_done' || l?.status === 'snoozed' || l?.status === 'skipped' || (d < today && !l)) misses++;
    }
    if (total >= 4 && misses / total >= 0.25) {
      const [hh, mm] = tm.split(':').map(Number);
      const nextH = (hh >= 20 ? hh - 1 : hh < 7 ? hh + 1 : hh + 1) % 24;
      rescheduleSuggestions.push({
        habitId: h.id, title: h.title, currentTime: tm,
        suggestedTime: `${String(nextH).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
        missRate: Math.round((misses / total) * 100)
      });
    }
  }

  const lowStockMeds = habits
    .filter((h) => h.category === 'medicine' && h.inventory && h.inventory.remainingCount <= h.inventory.lowStockThreshold)
    .map((h) => ({
      habit_id: h.id, habit_title: h.title,
      remaining_count: h.inventory.remainingCount,
      low_stock_threshold: h.inventory.lowStockThreshold,
      unit_label: h.inventory.unitLabel
    }));

  const categoryStats = {};
  for (const c of ['general', 'routine', 'medicine', 'health', 'diet']) {
    categoryStats[c] = { category: c, scheduled: 0, done: 0, missed: 0, rate: 0 };
  }
  for (const h of habits) {
    const cat = categoryStats[h.category] || categoryStats.general;
    for (let i = -(days - 1); i <= 0; i++) {
      const d = addDays(today, i);
      if (!isScheduledOn(h, d)) continue;
      for (const tm of h.timesOfDay) {
        cat.scheduled++;
        const log = logMap.get(`${h.id}|${d}|${tm}`);
        if (log?.status === 'done') cat.done++;
        else if (d < today || log?.status === 'not_done') cat.missed++;
      }
    }
  }
  for (const c of Object.values(categoryStats)) c.rate = c.scheduled > 0 ? Math.round((c.done / c.scheduled) * 100) : 0;

  const totalDone = logs.filter((l) => l.status === 'done').length;
  const medIds = new Set(habits.filter((h) => h.category === 'medicine').map((h) => h.id));
  const medicineDone = logs.filter((l) => l.status === 'done' && medIds.has(l.habitId)).length;

  const missedMedicines = [];
  for (const h of habits.filter((x) => x.category === 'medicine' && x.status === 'active')) {
    for (let i = -6; i <= 0; i++) {
      const d = addDays(today, i);
      if (!isScheduledOn(h, d)) continue;
      for (const tm of h.timesOfDay) {
        const log = logMap.get(`${h.id}|${d}|${tm}`);
        if (log?.status === 'not_done' || (d < today && !log)) missedMedicines.push({ habitId: h.id, title: h.title, date: d, time: tm });
      }
    }
  }

  const s = { totalDone, bestStreak, medicineDone, perfectDays };
  const achievements = BADGE_DEFS.map((b) => ({
    key: b.key, icon: b.icon, color: b.color, unlocked: b.check(s), unlockedAt: b.check(s) ? new Date().toISOString() : null
  }));

  let coaching;
  if (todayStats.scheduled > 0 && todayStats.done === todayStats.scheduled) coaching = { tone: 'celebrate', key: 'coach.perfect_today', tipKey: 'coach.tip_celebrate' };
  else if (missedMedicines.length >= 2) coaching = { tone: 'gentle_care', key: 'coach.missed_meds', tipKey: 'coach.tip_med_anchor' };
  else if (currentStreak >= 7) coaching = { tone: 'momentum', key: 'coach.strong_streak', tipKey: 'coach.tip_keep_steady' };
  else if (weeklyRate < 60 && windowScheduled > 0) coaching = { tone: 'empathetic', key: 'coach.gentle_restart', tipKey: 'coach.tip_tiny_step' };
  else if (todayStats.missed > 0) coaching = { tone: 'supportive', key: 'coach.midday_check', tipKey: 'coach.tip_next_win' };
  else coaching = { tone: 'calm', key: 'coach.steady_progress', tipKey: 'coach.tip_hydrate' };

  return {
    today: todayStats, weeklyRate, completionRate, windowDays: days,
    windowScheduled, windowDone, windowMissed, windowSkipped,
    currentStreak, bestStreak, totalDone, perfectDays,
    activeHabitsCount: habits.filter((h) => h.status === 'active').length,
    pausedHabitsCount: habits.filter((h) => h.status === 'paused').length,
    heatmap: dailySeries, chartSeries: windowSlice,
    categories: Object.values(categoryStats),
    missedMedicines, missedReasons,
    rescheduleSuggestions: rescheduleSuggestions.slice(0, 3),
    lowStockMeds, streakFreezeUntil: freezeUntil,
    achievements, newlyUnlocked: [], coaching
  };
}

function enrichGoal(db, g) {
  const today = todayIso();
  const linked = db.habits.filter((h) => h.goalId === g.id);
  const effectiveEnd = today < g.endDate ? today : g.endDate;
  const totalDays = Math.max(1, Math.round((new Date(g.endDate) - new Date(g.startDate)) / 86400000) + 1);
  const elapsedDays = Math.max(0, Math.min(totalDays, Math.round((new Date(effectiveEnd) - new Date(g.startDate)) / 86400000) + 1));
  const timeProgress = Math.round((elapsedDays / totalDays) * 100);
  const logMap = new Map(db.logs.filter((l) => l.userId === g.userId).map((l) => [`${l.habitId}|${l.logDate}|${l.scheduledTime}`, l]));

  let scheduledCount = 0, doneCount = 0;
  let cur = g.startDate;
  while (cur <= effectiveEnd) {
    for (const h of linked) {
      if (!isScheduledOn(h, cur)) continue;
      for (const tm of h.timesOfDay) {
        scheduledCount++;
        if (logMap.get(`${h.id}|${cur}|${tm}`)?.status === 'done') doneCount++;
      }
    }
    cur = addDays(cur, 1);
  }
  return {
    ...g, totalDays, elapsedDays, remainingDays: Math.max(0, totalDays - elapsedDays),
    timeProgress, scheduledCount, doneCount,
    completionRate: scheduledCount > 0 ? Math.round((doneCount / scheduledCount) * 100) : 0,
    linkedHabits: linked.map((h) => ({ id: h.id, title: h.title, category: h.category, color: h.color }))
  };
}

function buildReport(db, link, period = 'weekly') {
  const today = todayIso();
  const days = period === 'daily' ? 1 : period === 'monthly' ? 30 : 7;
  const start = addDays(today, -(days - 1));
  const analytics = computeAnalytics(db, link.dependent_id, days);
  const dep = db.users.find((u) => u.id === link.dependent_id);
  const men = db.users.find((u) => u.id === link.mentor_id);
  const missedItems = [];
  const logMap = new Map(db.logs.filter((l) => l.userId === link.dependent_id).map((l) => [`${l.habitId}|${l.logDate}|${l.scheduledTime}`, l]));
  for (const h of db.habits.filter((x) => x.userId === link.dependent_id)) {
    if (h.shareWithMentor === false) continue; // Granular privacy enforced!
    if (h.category === 'medicine' && !link.share_medicines) continue;
    let cur = start;
    while (cur <= today) {
      if (isScheduledOn(h, cur)) {
        for (const tm of h.timesOfDay) {
          const log = logMap.get(`${h.id}|${cur}|${tm}`);
          if (log?.status === 'not_done' || (cur < today && !log)) {
            missedItems.push({ title: h.title, category: h.category, isCritical: h.isCritical, date: cur, time: tm });
          }
        }
      }
      cur = addDays(cur, 1);
    }
  }
  return {
    id: uid('rpt'), mentorLinkId: link.id, dependentId: link.dependent_id, mentorId: link.mentor_id,
    dependentName: dep?.name || 'Dependent', mentorName: men?.name || link.mentor_email,
    period, periodStart: start, periodEnd: today,
    completionRate: analytics.completionRate, totalScheduled: analytics.windowScheduled,
    totalDone: analytics.windowDone, totalMissed: analytics.windowMissed,
    totalSkipped: analytics.windowSkipped, currentStreak: analytics.currentStreak,
    deliveryStatus: 'sent', createdAt: new Date().toISOString(),
    summary: {
      dependentName: dep?.name || 'Dependent', period, periodStart: start, periodEnd: today,
      completionRate: analytics.completionRate, currentStreak: analytics.currentStreak,
      categoryBreakdown: analytics.categories.filter((c) => c.scheduled > 0),
      missedItems: missedItems.slice(0, 12),
      missedMedicinesCount: missedItems.filter((m) => m.category === 'medicine').length,
      encouragement: analytics.completionRate >= 80
        ? 'Wonderful consistency! Keep celebrating the wins together.'
        : 'Steady effort this period. A warm check-in can help boost momentum.'
    }
  };
}

function upsertLog(db, userId, habitId, logDate, scheduledTime, status, source = 'app', missReason = '') {
  const existing = db.logs.find((l) => l.habitId === habitId && l.logDate === logDate && l.scheduledTime === scheduledTime);
  const prevStatus = existing?.status || null;
  if (existing) {
    existing.status = status;
    existing.missReason = status === 'not_done' ? missReason : '';
    existing.source = source;
    existing.completedAt = status === 'done' ? new Date().toISOString() : null;
  } else {
    db.logs.push({
      id: uid('log'), habitId, userId, logDate, scheduledTime, status,
      missReason: status === 'not_done' ? missReason : '', source,
      completedAt: status === 'done' ? new Date().toISOString() : null
    });
  }

  const h = db.habits.find((x) => x.id === habitId && x.userId === userId);
  const nowIso = new Date().toISOString();

  // Auto-decrement / restore MedicineInventory & trigger Smart Refill Alert
  if (h?.inventory && prevStatus !== status) {
    if (status === 'done' && prevStatus !== 'done') h.inventory.remainingCount = Math.max(0, h.inventory.remainingCount - 1);
    else if (prevStatus === 'done' && status !== 'done') h.inventory.remainingCount += 1;
    h.inventory.lowStock = h.inventory.remainingCount <= h.inventory.lowStockThreshold;
    if (h.inventory.lowStock) {
      db.notifications.unshift({
        id: uid('ntf'), user_id: userId, habit_id: habitId, stage: 'refill',
        title: 'Refill Soon', body: `${h.title} — only ${h.inventory.remainingCount} ${h.inventory.unitLabel} left!`,
        scheduled_for: nowIso, status: 'delivered', created_at: nowIso
      });
    }
  }

  // Critical Task Escalation to linked approved mentors
  if (status === 'not_done' && h?.isCritical && h?.shareWithMentor !== false) {
    const dep = db.users.find((u) => u.id === userId);
    for (const l of db.mentorLinks.filter((x) => x.dependent_id === userId && x.status === 'approved' && x.mentor_id)) {
      db.notifications.unshift({
        id: uid('ntf'), user_id: l.mentor_id, habit_id: habitId, stage: 'escalation',
        title: 'Critical Task Missed',
        body: `${dep?.name || 'Dependent'} marked "${h.title}" (${scheduledTime}) Not Done${missReason ? ' (' + missReason.replace('_', ' ') + ')' : ''}.`,
        scheduled_for: nowIso, status: 'delivered', created_at: nowIso
      });
    }
  }

  for (const n of db.notifications) {
    if (n.user_id === userId && n.habit_id === habitId && n.log_date === logDate && n.scheduled_time === scheduledTime && (n.status === 'delivered' || n.status === 'pending')) {
      n.status = 'actioned';
      n.action_taken = status;
    }
  }
}

export async function handleStaticApi(path, options = {}) {
  const url = new URL(path, 'https://demo.local');
  const pathname = url.pathname;
  const method = (options.method || 'GET').toUpperCase();
  const body = typeof options.body === 'string' ? JSON.parse(options.body || '{}') : (options.body || {});
  const db = loadDb();

  if (pathname === '/api/i18n') {
    const { STATIC_TRANSLATIONS } = await getStaticData();
    const lang = ['en', 'hi', 'mr'].includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'en';
    return { lang, messages: STATIC_TRANSLATIONS[lang] || STATIC_TRANSLATIONS.en || {} };
  }
  if (pathname === '/api/templates') {
    const { STATIC_TEMPLATES } = await getStaticData();
    return { templates: STATIC_TEMPLATES };
  }

  // Auth routes (6-digit PIN)
  if (pathname === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const pin = String(body.pin ?? body.password ?? '').trim();
    if (!isValidPin(pin)) { const e = new Error('PIN must be exactly 6 digits'); e.status = 400; throw e; }
    const u = db.users.find((x) => x.email.toLowerCase() === email && (x.pin === pin || x.password === pin));
    if (!u) { const e = new Error('Invalid email or 6-digit PIN'); e.status = 401; throw e; }
    db.currentUserId = u.id; saveDb(db);
    return { user: publicUser(u), token: 'demo-local-token' };
  }
  if (pathname === '/api/auth/register' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const pin = String(body.pin ?? body.password ?? '').trim();
    if (!isValidPin(pin)) { const e = new Error('PIN must be exactly 6 digits'); e.status = 400; throw e; }
    if (db.users.some((x) => x.email === email)) { const e = new Error('Email already exists'); e.status = 409; throw e; }
    const u = {
      id: uid('usr'), email, pin, name: body.name,
      role: body.role || 'user', language: body.language || 'en', theme: 'light',
      inviteCode: `NT-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`,
      onboardingDone: false, timezone: 'Asia/Kolkata',
      defaultPreReminderMin: 10, defaultPostFollowupMin: 15, pushEnabled: true,
      quietHoursEnabled: true, quietStart: '22:30', quietEnd: '06:30', criticalBypassQuiet: true,
      voiceReadAloud: false, streakFreezeUntil: null, streakFreezeReason: '',
      biometricEnabled: false, biometricCredId: null,
      reportFrequency: 'weekly', shareMedicineDetails: true, shareHealthNotes: false,
      createdAt: new Date().toISOString()
    };
    db.users.push(u); db.currentUserId = u.id; saveDb(db);
    return { user: publicUser(u), token: 'demo-local-token' };
  }
  if (pathname === '/api/auth/logout' && method === 'POST') {
    db.currentUserId = null; saveDb(db); return { ok: true };
  }
  if (pathname === '/api/auth/forgot-password' && method === 'POST') {
    const token = 'RST-' + Math.random().toString(36).slice(2, 10).toUpperCase();
    db.resets[token] = String(body.email || '').toLowerCase(); saveDb(db);
    return { ok: true, message: 'Demo reset token generated.', demoResetToken: token };
  }
  if (pathname === '/api/auth/reset-password' && method === 'POST') {
    const newPin = String(body.newPin ?? body.newPassword ?? '').trim();
    if (!isValidPin(newPin)) { const e = new Error('New PIN must be exactly 6 digits'); e.status = 400; throw e; }
    const email = db.resets[body.token];
    const u = db.users.find((x) => x.email === email);
    if (!u) { const e = new Error('Invalid reset token'); e.status = 400; throw e; }
    u.pin = newPin; delete db.resets[body.token]; saveDb(db);
    return { ok: true, message: 'PIN updated successfully!' };
  }

  const user = db.users.find((x) => x.id === db.currentUserId);
  if (!user) { const e = new Error('Authentication required'); e.status = 401; throw e; }
  if (pathname === '/api/auth/me') return { user: publicUser(user) };

  // Dashboard
  if (pathname === '/api/dashboard') {
    const today = todayIso();
    const myHabits = db.habits.filter((h) => h.userId === user.id);
    const todayLogs = new Map(db.logs.filter((l) => l.userId === user.id && l.logDate === today).map((l) => [`${l.habitId}|${l.scheduledTime}`, l]));
    const schedule = [];
    for (const h of myHabits) {
      if (!isScheduledOn(h, today)) continue;
      for (const tm of h.timesOfDay) {
        const log = todayLogs.get(`${h.id}|${tm}`);
        schedule.push({
          habitId: h.id, title: h.title, category: h.category, icon: h.icon, color: h.color,
          isCritical: h.isCritical, shareWithMentor: h.shareWithMentor !== false,
          anchorHabitId: h.anchorHabitId || null,
          anchorHabitTitle: h.anchorHabitId ? (myHabits.find((x) => x.id === h.anchorHabitId)?.title || null) : null,
          inventory: h.inventory || null,
          notes: h.notes, preReminderMin: h.preReminderMin,
          postFollowupMin: h.postFollowupMin, reminderEnabled: h.reminderEnabled,
          scheduledTime: tm, logDate: today, status: log?.status || 'pending',
          missReason: log?.missReason || '', source: log?.source || null
        });
      }
    }
    schedule.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
    return {
      user: publicUser(user), date: today, schedule, habits: myHabits,
      analytics: computeAnalytics(db, user.id, 30),
      goals: db.goals.filter((g) => g.userId === user.id).slice(0, 3).map((g) => enrichGoal(db, g)),
      notifications: db.notifications.filter((n) => n.user_id === user.id && n.status === 'delivered'),
      pendingMentorInvites: db.mentorLinks.filter((l) => l.status === 'pending' && (l.mentor_email === user.email || l.dependent_id === user.id)).length
    };
  }

  // Habits CRUD + Refill
  if (pathname === '/api/habits' && method === 'GET') return { habits: db.habits.filter((h) => h.userId === user.id) };
  if (pathname === '/api/habits' && method === 'POST') {
    const cat = body.category || 'general';
    const h = {
      id: uid('hab'), userId: user.id, goalId: body.goalId || null,
      anchorHabitId: body.anchorHabitId || null, title: body.title,
      category: cat, notes: body.notes || '', encrypted: true,
      frequency: body.frequency || 'daily', daysOfWeek: body.daysOfWeek || [0,1,2,3,4,5,6],
      dayOfMonth: Number(body.dayOfMonth || 1), timesOfDay: body.timesOfDay?.length ? body.timesOfDay : ['08:00'],
      preReminderMin: Number(body.preReminderMin ?? 10), postFollowupMin: Number(body.postFollowupMin ?? 15),
      reminderEnabled: body.reminderEnabled !== false, isCritical: Boolean(body.isCritical),
      shareWithMentor: body.shareWithMentor !== false,
      status: 'active', color: body.color || CAT_COLORS[cat], icon: body.icon || 'check',
      createdAt: new Date().toISOString()
    };
    if (cat === 'medicine') {
      const rem = Number(body.remainingCount ?? 30);
      const thr = Number(body.lowStockThreshold ?? 5);
      h.inventory = { remainingCount: rem, lowStockThreshold: thr, unitLabel: body.unitLabel || 'tablets', lowStock: rem <= thr, lastRefillAt: todayIso() };
    }
    db.habits.unshift(h); saveDb(db); return { habit: h };
  }
  const refillM = pathname.match(/^\/api\/habits\/([^/]+)\/refill$/);
  if (refillM && method === 'POST') {
    const h = db.habits.find((x) => x.id === refillM[1] && x.userId === user.id);
    if (h) {
      const add = Number(body.addCount || 30);
      if (!h.inventory) h.inventory = { remainingCount: add, lowStockThreshold: 5, unitLabel: 'tablets', lowStock: false, lastRefillAt: todayIso() };
      else {
        h.inventory.remainingCount += add;
        h.inventory.lowStock = h.inventory.remainingCount <= h.inventory.lowStockThreshold;
        h.inventory.lastRefillAt = todayIso();
      }
      saveDb(db);
    }
    return { habit: h };
  }
  const hm = pathname.match(/^\/api\/habits\/([^/]+)$/);
  if (hm) {
    const idx = db.habits.findIndex((h) => h.id === hm[1] && h.userId === user.id);
    if (idx === -1) { const e = new Error('Habit not found'); e.status = 404; throw e; }
    if (method === 'PATCH') {
      const h = db.habits[idx];
      db.habits[idx] = { ...h, ...body };
      if (db.habits[idx].category === 'medicine' && body.remainingCount !== undefined) {
        const rem = Number(body.remainingCount);
        const thr = Number(body.lowStockThreshold ?? h.inventory?.lowStockThreshold ?? 5);
        db.habits[idx].inventory = { remainingCount: rem, lowStockThreshold: thr, unitLabel: body.unitLabel || h.inventory?.unitLabel || 'tablets', lowStock: rem <= thr, lastRefillAt: todayIso() };
      }
      saveDb(db); return { habit: db.habits[idx] };
    }
    if (method === 'DELETE') { db.habits.splice(idx, 1); saveDb(db); return { ok: true }; }
  }

  // Logs
  if (pathname === '/api/logs' && method === 'POST') {
    upsertLog(db, user.id, body.habitId, body.logDate || todayIso(), body.scheduledTime || '08:00', body.status, body.source || 'app', body.missReason || '');
    saveDb(db);
    const analytics = computeAnalytics(db, user.id, 30);
    return { ok: true, status: body.status, analytics, newlyUnlocked: [], perfectToday: analytics.today.scheduled > 0 && analytics.today.done === analytics.today.scheduled };
  }

  // Analytics
  if (pathname === '/api/analytics') {
    return { analytics: computeAnalytics(db, user.id, Number(url.searchParams.get('days') || 30)) };
  }

  // Doctor-Ready PDF Report
  if (pathname === '/api/reports/doctor') {
    const days = url.searchParams.get('days') === '90' ? 90 : 30;
    const targetId = url.searchParams.get('userId') || user.id;
    const patient = db.users.find((u) => u.id === targetId) || user;
    const analytics = computeAnalytics(db, targetId, Math.min(days, 84));
    const end = todayIso();
    const start = addDays(end, -(days - 1));
    const medicines = db.habits.filter((h) => h.userId === targetId && h.category === 'medicine').map((m) => {
      const mLogs = db.logs.filter((l) => l.habitId === m.id && l.logDate >= start);
      const done = mLogs.filter((l) => l.status === 'done').length;
      return {
        title: m.title, timesOfDay: m.timesOfDay, frequency: m.frequency, isCritical: m.isCritical,
        notes: m.notes, inventory: m.inventory || null, loggedCount: mLogs.length, doneCount: done,
        adherenceRate: mLogs.length > 0 ? Math.round((done / mLogs.length) * 100) : 0
      };
    });
    return {
      report: {
        generatedAt: new Date().toISOString(), patientName: patient.name, patientEmail: patient.email,
        periodDays: days, periodStart: start, periodEnd: end,
        overallRate: analytics.completionRate, currentStreak: analytics.currentStreak, bestStreak: analytics.bestStreak,
        categories: analytics.categories, missedReasons: analytics.missedReasons, medicines
      }
    };
  }

  // Goals
  if (pathname === '/api/goals' && method === 'GET') return { goals: db.goals.filter((g) => g.userId === user.id).map((g) => enrichGoal(db, g)) };
  if (pathname === '/api/goals' && method === 'POST') {
    const days = body.horizon === '1m' ? 30 : body.horizon === '3m' ? 90 : body.horizon === '6m' ? 180 : Number(body.durationDays || 60);
    const start = todayIso();
    const g = {
      id: uid('goal'), userId: user.id, title: body.title, description: body.description || '',
      category: body.category || 'health', horizon: body.horizon || '3m', durationDays: days,
      targetRate: Number(body.targetRate || 85), startDate: start, endDate: addDays(start, days - 1),
      status: 'active', color: CAT_COLORS[body.category] || '#0F766E', createdAt: new Date().toISOString()
    };
    db.goals.push(g);
    if (Array.isArray(body.habitIds)) {
      for (const hid of body.habitIds) {
        const h = db.habits.find((x) => x.id === hid && x.userId === user.id);
        if (h) h.goalId = g.id;
      }
    }
    saveDb(db); return { goal: enrichGoal(db, g) };
  }
  const gm = pathname.match(/^\/api\/goals\/([^/]+)$/);
  if (gm && method === 'DELETE') {
    db.goals = db.goals.filter((g) => !(g.id === gm[1] && g.userId === user.id));
    saveDb(db); return { ok: true };
  }

  // Notifications
  if (pathname === '/api/notifications') return { notifications: db.notifications.filter((n) => n.user_id === user.id) };
  if (pathname === '/api/notifications/simulate' && method === 'POST') {
    const stage = body.stage === 'post' ? 'post' : 'pre';
    const myHabits = db.habits.filter((h) => h.userId === user.id && h.status === 'active');
    const h = (body.habitId && myHabits.find((x) => x.id === body.habitId)) || myHabits.find((x) => x.isCritical) || myHabits[0];
    const tm = h?.timesOfDay?.[0] || '08:00';
    const notif = {
      id: uid('ntf'), user_id: user.id, habit_id: h?.id || null, stage,
      title: stage === 'pre' ? (h?.category === 'medicine' ? 'Upcoming Medicine' : 'Upcoming Habit') : (h?.category === 'medicine' ? 'Medicine Check-In' : 'Did you complete this?'),
      body: h
        ? (stage === 'pre' ? `${h.title} — in ${h.preReminderMin ?? 10} min (${tm})` : `Have you completed "${h.title}" scheduled at ${tm}?`)
        : 'Sample check-in: Drink 1 glass of water!',
      scheduled_for: new Date().toISOString(), status: 'delivered',
      log_date: todayIso(), scheduled_time: tm, created_at: new Date().toISOString()
    };
    db.notifications.unshift(notif); saveDb(db); return { notification: notif };
  }
  const nm = pathname.match(/^\/api\/notifications\/([^/]+)\/action$/);
  if (nm && method === 'POST') {
    const n = db.notifications.find((x) => x.id === nm[1]);
    if (n) {
      if (body.action === 'snooze') {
        n.status = 'pending'; n.action_taken = 'snooze';
        if (n.habit_id) upsertLog(db, user.id, n.habit_id, n.log_date || todayIso(), n.scheduled_time || '08:00', 'snoozed', 'notification');
      } else if (body.action === 'dismiss') n.status = 'dismissed';
      else {
        n.status = 'actioned'; n.action_taken = body.action;
        if (n.habit_id) upsertLog(db, user.id, n.habit_id, n.log_date || todayIso(), n.scheduled_time || '08:00', body.action === 'skip' ? 'skipped' : body.action, 'notification', body.missReason || '');
      }
      saveDb(db);
    }
    return { ok: true, action: body.action, analytics: computeAnalytics(db, user.id, 30) };
  }
  if (pathname === '/api/notifications/dismiss-all' && method === 'POST') {
    db.notifications.forEach((n) => { if (n.user_id === user.id) n.status = 'dismissed'; });
    saveDb(db); return { ok: true };
  }

  // Mentors & Two-Way Cheers
  if (pathname === '/api/mentors') {
    const myMentors = db.mentorLinks.filter((l) => l.dependent_id === user.id).map((l) => {
      const m = db.users.find((u) => u.id === l.mentor_id || u.email === l.mentor_email);
      return { ...l, mentor_name: m?.name || l.mentor_email };
    });
    const myDependents = db.mentorLinks.filter((l) => l.mentor_id === user.id || l.mentor_email === user.email).map((l) => {
      const d = db.users.find((u) => u.id === l.dependent_id);
      const a = l.status === 'approved' ? computeAnalytics(db, l.dependent_id, 7) : null;
      return {
        ...l, dependent_name: d?.name || 'User', dependent_email: d?.email || '',
        stats: a ? { weeklyRate: a.weeklyRate, currentStreak: a.currentStreak, missedMedicinesCount: l.share_medicines ? a.missedMedicines.length : 0, todayDone: a.today.done, todayScheduled: a.today.scheduled } : null
      };
    });
    const reports = db.reports.filter((r) => r.dependentId === user.id || r.mentorId === user.id);
    return { inviteCode: user.inviteCode, myMentors, myDependents, reports };
  }
  if (pathname === '/api/mentors/invite' && method === 'POST') {
    const link = {
      id: uid('ml'), dependent_id: user.id, mentor_id: null, mentor_email: String(body.mentorEmail).toLowerCase(),
      relationship: body.relationship || 'caregiver', invite_code: user.inviteCode, status: 'pending',
      report_frequency: body.reportFrequency || 'weekly', share_medicines: body.shareMedicines ? 1 : 0,
      share_notes: body.shareNotes ? 1 : 0, initiated_by: 'dependent', created_at: new Date().toISOString()
    };
    db.mentorLinks.push(link); saveDb(db); return { ok: true, id: link.id };
  }
  if (pathname === '/api/mentors/connect-code' && method === 'POST') {
    const dep = db.users.find((u) => u.inviteCode.toUpperCase() === String(body.inviteCode).trim().toUpperCase());
    if (!dep) { const e = new Error('Invite code not found'); e.status = 404; throw e; }
    const link = {
      id: uid('ml'), dependent_id: dep.id, mentor_id: user.id, mentor_email: user.email,
      relationship: body.relationship || 'mentor', invite_code: dep.inviteCode, status: 'pending',
      report_frequency: 'weekly', share_medicines: 1, share_notes: 0, initiated_by: 'mentor', created_at: new Date().toISOString()
    };
    db.mentorLinks.push(link); saveDb(db); return { ok: true, id: link.id };
  }
  const mlr = pathname.match(/^\/api\/mentors\/([^/]+)\/respond$/);
  if (mlr && method === 'POST') {
    const l = db.mentorLinks.find((x) => x.id === mlr[1]);
    if (l) {
      l.status = body.decision === 'approve' ? 'approved' : body.decision === 'decline' ? 'declined' : 'revoked';
      if (l.status === 'approved') db.reports.unshift(buildReport(db, l, l.report_frequency));
      saveDb(db);
    }
    return { ok: true };
  }
  const mrp = pathname.match(/^\/api\/mentors\/([^/]+)\/report$/);
  if (mrp && method === 'POST') {
    const l = db.mentorLinks.find((x) => x.id === mrp[1]);
    if (!l) { const e = new Error('Link not found'); e.status = 404; throw e; }
    const report = buildReport(db, l, body.period || l.report_frequency);
    db.reports.unshift(report); saveDb(db); return { report };
  }
  const mch = pathname.match(/^\/api\/mentors\/([^/]+)\/cheer$/);
  if (mch && method === 'POST') {
    const l = db.mentorLinks.find((x) => x.id === mch[1]);
    if (!l) { const e = new Error('Link not found'); e.status = 404; throw e; }
    const target = db.users.find((u) => u.id === l.dependent_id);
    const msgs = {
      en: { great: 'Great job today! Keep shining!', proud: 'So proud of your consistency!', med_check: 'Gentle check-in: Did you take your medicine?' },
      hi: { great: 'आज बहुत बढ़िया किया! ऐसे ही आगे बढ़ते रहें!', proud: 'आपकी निरंतरता पर गर्व है!', med_check: 'स्नेहपूर्ण याद: क्या आपने अपनी दवा ले ली?' },
      mr: { great: 'आज खूप छान केले! असेच पुढे जात राहा!', proud: 'तुमच्या सातत्याचा अभिमान आहे!', med_check: 'प्रेमळ आठवण: तुम्ही तुमचे औषध घेतले का?' }
    };
    const message = msgs[target?.language || 'en']?.[body.cheerKey] || msgs.en.great;
    db.notifications.unshift({
      id: uid('ntf'), user_id: l.dependent_id, stage: 'cheer',
      title: `Cheer from ${user.name}`, body: message,
      scheduled_for: new Date().toISOString(), status: 'delivered', created_at: new Date().toISOString()
    });
    saveDb(db); return { ok: true, message };
  }

  // Settings
  if (pathname === '/api/settings' && method === 'GET') {
    return { user: publicUser(user), sessions: [{ id: 'ses_local', device_label: 'This Browser (Demo Mode)', last_seen_at: new Date().toISOString(), current: true }] };
  }
  if (pathname === '/api/settings' && method === 'PATCH') {
    Object.assign(user, body); saveDb(db); return { user: publicUser(user) };
  }
  if (pathname === '/api/settings/revoke-sessions' && method === 'POST') return { ok: true };
  if (pathname === '/api/settings/account' && method === 'DELETE') {
    localStorage.removeItem(STORAGE_KEY); return { ok: true };
  }

  return { ok: true };
}
