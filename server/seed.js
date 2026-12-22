import { getDb } from './db.js';
import { encryptField, generateId, hashPassword } from './crypto.js';
import { TRANSLATIONS } from './data/translations.js';
import { addDays, isHabitScheduledOnDate, todayIso } from './utils.js';
import { computeUserAnalytics } from './analytics.js';
import { generateMentorReport, syncDualStageNotificationsForUser } from './scheduler.js';

export function seedTranslations() {
  const db = getDb();
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO Translations (lang, key, value, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(lang, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  for (const [lang, dict] of Object.entries(TRANSLATIONS)) {
    for (const [key, value] of Object.entries(dict)) {
      stmt.run(lang, key, value, now);
    }
  }
}

export function seedDatabase(force = false) {
  const db = getDb();
  seedTranslations();

  const existingUser = db.prepare('SELECT id FROM Users LIMIT 1').get();
  if (existingUser && !force) return { seeded: false };

  if (force) {
    db.exec(`
      DELETE FROM Reports;
      DELETE FROM Notifications;
      DELETE FROM Achievements;
      DELETE FROM MedicineInventory;
      DELETE FROM HabitLogs;
      DELETE FROM Habits;
      DELETE FROM Goals;
      DELETE FROM MentorLinks;
      DELETE FROM PasswordResets;
      DELETE FROM Sessions;
      DELETE FROM Users;
    `);
  }

  const today = todayIso();
  const nowIso = new Date().toISOString();
  const sixtyDaysAgo = addDays(today, -65);

  // 1. Seed Primary Demo User (Aarav Sharma — Patient/Individual, PIN: 123456)
  const aaravId = 'usr_aarav_demo';
  db.prepare(`
    INSERT INTO Users (
      id, email, password_hash, name, role, language, theme, invite_code, onboarding_done,
      default_pre_reminder_min, default_post_followup_min, report_frequency,
      share_medicine_details, share_health_notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'user', 'en', 'light', 'NT-AARV-7K2', 1, 10, 15, 'weekly', 1, 0, ?, ?)
  `).run(aaravId, 'aarav@nitya.app', hashPassword('123456'), 'Aarav Sharma', sixtyDaysAgo + 'T07:00:00.000Z', nowIso);

  // 2. Seed Mentor/Caregiver Demo User (Dr. Meera Kulkarni — Caregiver/Mentor, PIN: 654321)
  const meeraId = 'usr_meera_demo';
  db.prepare(`
    INSERT INTO Users (
      id, email, password_hash, name, role, language, theme, invite_code, onboarding_done,
      default_pre_reminder_min, default_post_followup_min, report_frequency,
      share_medicine_details, share_health_notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'both', 'en', 'light', 'NT-MERA-4M9', 1, 5, 10, 'weekly', 1, 0, ?, ?)
  `).run(meeraId, 'meera@nitya.app', hashPassword('654321'), 'Dr. Meera Kulkarni', sixtyDaysAgo + 'T07:00:00.000Z', nowIso);

  // 3. Seed Approved Mentor Link
  const linkId = 'ml_aarav_meera';
  db.prepare(`
    INSERT INTO MentorLinks (
      id, dependent_id, mentor_id, mentor_email, relationship, invite_code,
      status, report_frequency, share_medicines, share_notes, initiated_by, created_at, updated_at
    ) VALUES (?, ?, ?, 'meera@nitya.app', 'doctor', 'NT-AARV-7K2', 'approved', 'weekly', 1, 0, 'dependent', ?, ?)
  `).run(linkId, aaravId, meeraId, addDays(today, -35) + 'T09:00:00.000Z', nowIso);

  // 4. Seed Long-Term Goals (1m, 3m, 6m)
  const goalHeart = 'goal_heart_90';
  const goalMind = 'goal_mind_30';
  const goalDiet = 'goal_diet_180';

  db.prepare(`
    INSERT INTO Goals (id, user_id, title, description_enc, category, horizon, duration_days, target_rate, start_date, end_date, status, color, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
  `).run(
    goalHeart, aaravId,
    '90-Day Heart Health & BP Plan',
    encryptField('Maintain consistent morning BP medication, 30-min brisk walks, and daily readings.'),
    'health', '3m', 90, 90, addDays(today, -42), addDays(today, 47), '#059669', sixtyDaysAgo + 'T07:00:00.000Z', nowIso
  );

  db.prepare(`
    INSERT INTO Goals (id, user_id, title, description_enc, category, horizon, duration_days, target_rate, start_date, end_date, status, color, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
  `).run(
    goalMind, aaravId,
    '30-Day Calm Sleep & Reading',
    encryptField('Read 20 minutes and unwind screen-free before bed every evening.'),
    'routine', '1m', 30, 80, addDays(today, -14), addDays(today, 15), '#6366F1', sixtyDaysAgo + 'T07:00:00.000Z', nowIso
  );

  db.prepare(`
    INSERT INTO Goals (id, user_id, title, description_enc, category, horizon, duration_days, target_rate, start_date, end_date, status, color, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
  `).run(
    goalDiet, aaravId,
    '6-Month Balanced Nutrition Habit',
    encryptField('Consistent hydration, protein-rich breakfasts, and seasonal evening snacks.'),
    'diet', '6m', 180, 85, addDays(today, -50), addDays(today, 129), '#D97706', sixtyDaysAgo + 'T07:00:00.000Z', nowIso
  );

  // 5. Seed Rich Habits across all 5 categories & frequencies (Daily, Weekly, Monthly, Custom)
  const habitsSeed = [
    {
      id: 'hab_bp_med', goal_id: goalHeart, title: 'Morning BP Tablet (Telmisartan 40mg)',
      category: 'medicine', notes: 'Take 1 tablet with warm water 15 min after breakfast. Prescribed by Dr. Meera.',
      frequency: 'daily', days_of_week: [0,1,2,3,4,5,6], day_of_month: 1, times_of_day: ['08:00'],
      pre_reminder_min: 10, post_followup_min: 15, is_critical: 1, color: '#E11D48', icon: 'pill', rate: 0.92
    },
    {
      id: 'hab_walk', goal_id: goalHeart, title: '30-Min Morning Brisk Walk',
      category: 'health', notes: 'Aim for 3,500+ steps in the park. Gentle cooldown stretches after.',
      frequency: 'daily', days_of_week: [0,1,2,3,4,5,6], day_of_month: 1, times_of_day: ['07:00'],
      pre_reminder_min: 10, post_followup_min: 15, is_critical: 0, color: '#059669', icon: 'activity', rate: 0.84
    },
    {
      id: 'hab_stretch', goal_id: goalMind, title: 'Morning Pranayama & Stretch',
      category: 'routine', notes: 'Anulom Vilom (5 min) + neck & back mobility routine.',
      frequency: 'daily', days_of_week: [0,1,2,3,4,5,6], day_of_month: 1, times_of_day: ['06:30'],
      pre_reminder_min: 5, post_followup_min: 10, is_critical: 0, color: '#6366F1', icon: 'sun', rate: 0.81
    },
    {
      id: 'hab_water', goal_id: goalDiet, title: 'Hydration — 2 Glasses of Water',
      category: 'diet', notes: 'Room temperature water between meals to support digestion.',
      frequency: 'daily', days_of_week: [0,1,2,3,4,5,6], day_of_month: 1, times_of_day: ['10:30', '15:30'],
      pre_reminder_min: 5, post_followup_min: 10, is_critical: 0, color: '#D97706', icon: 'droplet', rate: 0.86
    },
    {
      id: 'hab_breakfast', goal_id: goalDiet, title: 'Balanced Protein Breakfast',
      category: 'diet', notes: 'Sprouts, oats, or dal chilla with one seasonal fruit.',
      frequency: 'daily', days_of_week: [0,1,2,3,4,5,6], day_of_month: 1, times_of_day: ['08:15'],
      pre_reminder_min: 10, post_followup_min: 15, is_critical: 0, color: '#EA580C', icon: 'utensils', rate: 0.88
    },
    {
      id: 'hab_evening_med', goal_id: goalHeart, title: 'Evening Vitamin & Omega-3',
      category: 'medicine', notes: 'Take immediately after dinner with plenty of water.',
      frequency: 'daily', days_of_week: [0,1,2,3,4,5,6], day_of_month: 1, times_of_day: ['20:30'],
      pre_reminder_min: 15, post_followup_min: 15, is_critical: 1, color: '#DB2777', icon: 'pill', rate: 0.78
    },
    {
      id: 'hab_reading', goal_id: goalMind, title: 'Read 20 Minutes Before Bed',
      category: 'general', notes: 'Physical book only — keep phone on silent charging outside bedroom.',
      frequency: 'daily', days_of_week: [0,1,2,3,4,5,6], day_of_month: 1, times_of_day: ['21:30'],
      pre_reminder_min: 10, post_followup_min: 10, is_critical: 0, color: '#0F766E', icon: 'book', rate: 0.73
    },
    {
      id: 'hab_vitd', goal_id: goalHeart, title: 'Weekly Vitamin D3 (60K IU)',
      category: 'medicine', notes: 'Sunday morning sachet/capsule after breakfast.',
      frequency: 'weekly', days_of_week: [0], day_of_month: 1, times_of_day: ['09:00'],
      pre_reminder_min: 15, post_followup_min: 15, is_critical: 1, color: '#BE123C', icon: 'pill', rate: 0.90
    },
    {
      id: 'hab_strength', goal_id: goalHeart, title: 'Light Strength & Yoga Flow',
      category: 'health', notes: 'Mon, Wed, Fri afternoon mobility and resistance bands.',
      frequency: 'custom', days_of_week: [1,3,5], day_of_month: 1, times_of_day: ['17:30'],
      pre_reminder_min: 10, post_followup_min: 15, is_critical: 0, color: '#10B981', icon: 'activity', rate: 0.76
    },
    {
      id: 'hab_monthly_refill', goal_id: goalHeart, title: 'Monthly Prescription & Vitals Review',
      category: 'routine', notes: 'Verify medicine stock and export monthly summary for Dr. Meera.',
      frequency: 'monthly', days_of_week: [0,1,2,3,4,5,6], day_of_month: Number(today.slice(8, 10)), times_of_day: ['11:00'],
      pre_reminder_min: 15, post_followup_min: 15, is_critical: 0, color: '#7C3AED', icon: 'clipboard', rate: 1.0
    }
  ];

  const insertHabit = db.prepare(`
    INSERT INTO Habits (
      id, user_id, goal_id, title, category, notes_enc, frequency, days_of_week, day_of_month,
      times_of_day, pre_reminder_min, post_followup_min, reminder_enabled, is_critical,
      status, color, icon, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'active', ?, ?, ?, ?)
  `);

  for (const h of habitsSeed) {
    insertHabit.run(
      h.id, aaravId, h.goal_id, h.title, h.category, encryptField(h.notes), h.frequency,
      JSON.stringify(h.days_of_week), h.day_of_month, JSON.stringify(h.times_of_day),
      h.pre_reminder_min, h.post_followup_min, h.is_critical, h.color, h.icon,
      sixtyDaysAgo + 'T06:00:00.000Z', nowIso
    );
  }

  // Also add 2 personal habits for Dr. Meera so her own dashboard looks alive
  insertHabit.run(
    'hab_meera_tea', meeraId, null, 'Evening Mindful Herbal Tea', 'routine',
    encryptField('10-minute pause between patient consultations.'), 'daily',
    JSON.stringify([0,1,2,3,4,5,6]), 1, JSON.stringify(['16:30']), 5, 10, 0, '#6366F1', 'heart',
    sixtyDaysAgo + 'T06:00:00.000Z', nowIso
  );
  insertHabit.run(
    'hab_meera_walk', meeraId, null, 'Sunset Walk — 25 Minutes', 'health',
    encryptField('Relax eyes and get gentle movement after clinic hours.'), 'daily',
    JSON.stringify([0,1,2,3,4,5,6]), 1, JSON.stringify(['18:30']), 10, 15, 0, '#059669', 'activity',
    sixtyDaysAgo + 'T06:00:00.000Z', nowIso
  );

  // 5b. Seed Habit Stacking (anchor_habit_id) & Granular Privacy (share_with_mentor)
  db.prepare("UPDATE Habits SET anchor_habit_id = 'hab_breakfast' WHERE id = 'hab_bp_med'").run();
  db.prepare("UPDATE Habits SET anchor_habit_id = 'hab_stretch' WHERE id = 'hab_walk'").run();
  db.prepare("UPDATE Habits SET share_with_mentor = 0 WHERE id = 'hab_reading'").run(); // Personal habit kept private from mentor!

  // 5c. Seed MedicineInventory (pill/serving counts — one low-stock item to showcase smart refill alert!)
  const invStmt = db.prepare(`
    INSERT INTO MedicineInventory (id, habit_id, user_id, remaining_count, low_stock_threshold, unit_label, last_refill_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  invStmt.run('inv_bp_med', 'hab_bp_med', aaravId, 4, 5, 'tablets', addDays(today, -26) + 'T08:00:00.000Z', nowIso); // Low stock!
  invStmt.run('inv_evening_med', 'hab_evening_med', aaravId, 18, 5, 'capsules', addDays(today, -12) + 'T20:30:00.000Z', nowIso);
  invStmt.run('inv_vitd', 'hab_vitd', aaravId, 3, 2, 'sachets', addDays(today, -30) + 'T09:00:00.000Z', nowIso);

  // 6. Seed 60 days of deterministic realistic HabitLogs for Aarav (with realistic miss reasons!)
  const insertLog = db.prepare(`
    INSERT OR IGNORE INTO HabitLogs (
      id, habit_id, user_id, log_date, scheduled_time, status, miss_reason, source, note_enc, completed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)
  `);

  const missReasons = ['too_busy', 'forgot', 'forgot', 'unwell', 'out_of_stock', 'too_busy'];
  let rngSeed = 421337;
  const rand = () => {
    rngSeed = (rngSeed * 1664525 + 1013904223) % 4294967296;
    return rngSeed / 4294967296;
  };

  for (let offset = -59; offset <= 0; offset++) {
    const d = addDays(today, offset);
    // Slight improvement trend in last 2 weeks for motivational analytics
    const trendBoost = offset >= -14 ? 0.08 : offset >= -30 ? 0.02 : -0.04;
    for (const h of habitsSeed) {
      if (!isHabitScheduledOnDate({ ...h, status: 'active', created_at: sixtyDaysAgo }, d)) continue;
      for (const tm of h.times_of_day) {
        if (offset === 0) {
          // Today: mark early morning tasks done, leave midday/evening open so user can check off interactively!
          if (tm <= '08:30') {
            insertLog.run(
              generateId('log'), h.id, aaravId, d, tm, 'done', '', 'notification',
              `${d}T${tm}:00.000Z`, `${d}T${tm}:00.000Z`, nowIso
            );
          }
          continue;
        }
        const p = Math.min(0.97, h.rate + trendBoost);
        const r = rand();
        let status = 'done';
        let missReason = '';
        if (r > p) {
          status = r > p + 0.08 ? 'not_done' : 'skipped';
          if (status === 'not_done') {
            missReason = missReasons[Math.floor(rand() * missReasons.length)];
          }
        }
        insertLog.run(
          generateId('log'), h.id, aaravId, d, tm, status, missReason,
          r < 0.45 ? 'notification' : 'seed',
          status === 'done' ? `${d}T${tm}:00.000Z` : null,
          `${d}T${tm}:00.000Z`, nowIso
        );
      }
    }
  }

  // Seed 2 weeks of logs for Dr. Meera
  for (let offset = -13; offset < 0; offset++) {
    const d = addDays(today, offset);
    if (rand() < 0.85) {
      insertLog.run(generateId('log'), 'hab_meera_tea', meeraId, d, '16:30', 'done', '', 'seed', `${d}T16:30:00.000Z`, nowIso, nowIso);
    }
    if (rand() < 0.8) {
      insertLog.run(generateId('log'), 'hab_meera_walk', meeraId, d, '18:30', 'done', '', 'seed', `${d}T18:30:00.000Z`, nowIso, nowIso);
    }
  }

  // 7. Compute achievements & seed automated reports
  computeUserAnalytics(aaravId, 30);
  const link = db.prepare('SELECT * FROM MentorLinks WHERE id = ?').get(linkId);
  generateMentorReport(link, 'daily');
  generateMentorReport(link, 'weekly');
  generateMentorReport(link, 'monthly');

  // 8. Schedule dual-stage notifications strictly for their exact times (no fake pre-delivered flood!)
  syncDualStageNotificationsForUser(aaravId);

  return { seeded: true };
}

// Allow CLI execution: node server/seed.js --force
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const force = process.argv.includes('--force');
  const res = seedDatabase(force);
  console.log('[Seed]', res.seeded ? 'Database seeded with vibrant demo data.' : 'Database already populated (use --force to reset).');
}
