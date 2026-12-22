import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = path.join(__dirname, '..', 'data', 'nitya.db');

let dbInstance = null;

export function getDbPath() {
  return process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : defaultDbPath;
}

export function getDb() {
  if (dbInstance) return dbInstance;
  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  dbInstance = new DatabaseSync(dbPath);
  dbInstance.exec('PRAGMA journal_mode = WAL;');
  dbInstance.exec('PRAGMA foreign_keys = ON;');
  dbInstance.exec('PRAGMA busy_timeout = 5000;');
  initSchema(dbInstance);
  return dbInstance;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS Users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user', -- 'user' | 'mentor' | 'both'
      language TEXT NOT NULL DEFAULT 'en', -- 'en' | 'hi' | 'mr'
      theme TEXT NOT NULL DEFAULT 'light', -- 'light' | 'dark' | 'system'
      invite_code TEXT UNIQUE NOT NULL,
      onboarding_done INTEGER NOT NULL DEFAULT 0,
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      default_pre_reminder_min INTEGER NOT NULL DEFAULT 10,
      default_post_followup_min INTEGER NOT NULL DEFAULT 15,
      push_enabled INTEGER NOT NULL DEFAULT 1,
      quiet_hours_enabled INTEGER NOT NULL DEFAULT 1,
      quiet_start TEXT NOT NULL DEFAULT '22:30',
      quiet_end TEXT NOT NULL DEFAULT '06:30',
      critical_bypass_quiet INTEGER NOT NULL DEFAULT 1,
      voice_read_aloud INTEGER NOT NULL DEFAULT 0,
      streak_freeze_until TEXT,
      streak_freeze_reason TEXT NOT NULL DEFAULT '',
      biometric_enabled INTEGER NOT NULL DEFAULT 0,
      biometric_cred_id TEXT,
      report_frequency TEXT NOT NULL DEFAULT 'weekly', -- 'daily' | 'weekly' | 'monthly'
      share_medicine_details INTEGER NOT NULL DEFAULT 1,
      share_health_notes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      device_label TEXT NOT NULL DEFAULT 'Web Browser',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS PasswordResets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS MentorLinks (
      id TEXT PRIMARY KEY,
      dependent_id TEXT NOT NULL,
      mentor_id TEXT,
      mentor_email TEXT NOT NULL,
      relationship TEXT NOT NULL DEFAULT 'caregiver', -- 'parent' | 'caregiver' | 'mentor' | 'doctor' | 'family'
      invite_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'declined' | 'revoked'
      report_frequency TEXT NOT NULL DEFAULT 'weekly', -- 'daily' | 'weekly' | 'monthly'
      share_medicines INTEGER NOT NULL DEFAULT 1,
      share_notes INTEGER NOT NULL DEFAULT 0,
      initiated_by TEXT NOT NULL DEFAULT 'dependent', -- 'dependent' | 'mentor'
      last_report_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (dependent_id) REFERENCES Users(id) ON DELETE CASCADE,
      FOREIGN KEY (mentor_id) REFERENCES Users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS Goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description_enc TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'health',
      horizon TEXT NOT NULL DEFAULT '3m', -- '1m' | '3m' | '6m' | 'custom'
      duration_days INTEGER NOT NULL DEFAULT 90,
      target_rate INTEGER NOT NULL DEFAULT 85,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'completed' | 'paused'
      color TEXT NOT NULL DEFAULT '#0F766E',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Habits (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      goal_id TEXT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general', -- 'general' | 'routine' | 'medicine' | 'health' | 'diet'
      notes_enc TEXT NOT NULL DEFAULT '', -- AES-256-GCM encrypted notes/dosage/instructions
      frequency TEXT NOT NULL DEFAULT 'daily', -- 'daily' | 'weekly' | 'monthly' | 'custom'
      days_of_week TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]', -- JSON array 0=Sun..6=Sat
      day_of_month INTEGER DEFAULT 1,
      times_of_day TEXT NOT NULL DEFAULT '["08:00"]', -- JSON array of HH:MM strings
      pre_reminder_min INTEGER NOT NULL DEFAULT 10, -- 0..15 minutes before
      post_followup_min INTEGER NOT NULL DEFAULT 15, -- 10..15 minutes after
      reminder_enabled INTEGER NOT NULL DEFAULT 1,
      is_critical INTEGER NOT NULL DEFAULT 0, -- e.g. essential prescription medicine
      anchor_habit_id TEXT, -- Habit stacking: "Right after [anchor habit]"
      share_with_mentor INTEGER NOT NULL DEFAULT 1, -- Granular per-habit privacy toggle
      status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'paused'
      color TEXT NOT NULL DEFAULT '#0F766E',
      icon TEXT NOT NULL DEFAULT 'check',
      target_per_day INTEGER NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'times',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE,
      FOREIGN KEY (goal_id) REFERENCES Goals(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS MedicineInventory (
      id TEXT PRIMARY KEY,
      habit_id TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      remaining_count INTEGER NOT NULL DEFAULT 30,
      low_stock_threshold INTEGER NOT NULL DEFAULT 5,
      unit_label TEXT NOT NULL DEFAULT 'tablets',
      last_refill_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (habit_id) REFERENCES Habits(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS HabitLogs (
      id TEXT PRIMARY KEY,
      habit_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      log_date TEXT NOT NULL, -- YYYY-MM-DD
      scheduled_time TEXT NOT NULL DEFAULT '08:00',
      status TEXT NOT NULL, -- 'done' | 'not_done' | 'snoozed' | 'skipped'
      miss_reason TEXT NOT NULL DEFAULT '', -- 'too_busy' | 'forgot' | 'unwell' | 'out_of_stock'
      source TEXT NOT NULL DEFAULT 'app', -- 'app' | 'notification' | 'quick_add' | 'seed' | 'widget' | 'offline'
      note_enc TEXT NOT NULL DEFAULT '',
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(habit_id, log_date, scheduled_time),
      FOREIGN KEY (habit_id) REFERENCES Habits(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      habit_id TEXT,
      stage TEXT NOT NULL, -- 'pre' | 'post' | 'milestone' | 'coaching' | 'report' | 'mentor'
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      scheduled_for TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'delivered' | 'actioned' | 'dismissed'
      action_taken TEXT, -- 'done' | 'not_done' | 'snooze' | 'skip' | 'ack'
      log_date TEXT,
      scheduled_time TEXT,
      created_at TEXT NOT NULL,
      actioned_at TEXT,
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE,
      FOREIGN KEY (habit_id) REFERENCES Habits(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Reports (
      id TEXT PRIMARY KEY,
      mentor_link_id TEXT NOT NULL,
      dependent_id TEXT NOT NULL,
      mentor_id TEXT,
      period TEXT NOT NULL, -- 'daily' | 'weekly' | 'monthly'
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      completion_rate INTEGER NOT NULL DEFAULT 0,
      total_scheduled INTEGER NOT NULL DEFAULT 0,
      total_done INTEGER NOT NULL DEFAULT 0,
      total_missed INTEGER NOT NULL DEFAULT 0,
      total_skipped INTEGER NOT NULL DEFAULT 0,
      current_streak INTEGER NOT NULL DEFAULT 0,
      summary_json TEXT NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'sent',
      created_at TEXT NOT NULL,
      FOREIGN KEY (mentor_link_id) REFERENCES MentorLinks(id) ON DELETE CASCADE,
      FOREIGN KEY (dependent_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Achievements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      badge_key TEXT NOT NULL,
      unlocked_at TEXT NOT NULL,
      UNIQUE(user_id, badge_key),
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS Translations (
      lang TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (lang, key)
    );

    CREATE INDEX IF NOT EXISTS idx_habits_user ON Habits(user_id);
    CREATE INDEX IF NOT EXISTS idx_logs_user_date ON HabitLogs(user_id, log_date);
    CREATE INDEX IF NOT EXISTS idx_logs_habit_date ON HabitLogs(habit_id, log_date);
    CREATE INDEX IF NOT EXISTS idx_notifs_user_status ON Notifications(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_mentor_dep ON MentorLinks(dependent_id);
    CREATE INDEX IF NOT EXISTS idx_mentor_men ON MentorLinks(mentor_id);
    CREATE INDEX IF NOT EXISTS idx_reports_link ON Reports(mentor_link_id);
    CREATE INDEX IF NOT EXISTS idx_inventory_user ON MedicineInventory(user_id);
  `);

  // Safe additive migrations for existing SQLite databases
  const tryAlter = (sql) => {
    try { db.exec(sql); } catch {}
  };
  tryAlter("ALTER TABLE Users ADD COLUMN quiet_hours_enabled INTEGER NOT NULL DEFAULT 1;");
  tryAlter("ALTER TABLE Users ADD COLUMN quiet_start TEXT NOT NULL DEFAULT '22:30';");
  tryAlter("ALTER TABLE Users ADD COLUMN quiet_end TEXT NOT NULL DEFAULT '06:30';");
  tryAlter("ALTER TABLE Users ADD COLUMN critical_bypass_quiet INTEGER NOT NULL DEFAULT 1;");
  tryAlter("ALTER TABLE Users ADD COLUMN voice_read_aloud INTEGER NOT NULL DEFAULT 0;");
  tryAlter("ALTER TABLE Users ADD COLUMN streak_freeze_until TEXT;");
  tryAlter("ALTER TABLE Users ADD COLUMN streak_freeze_reason TEXT NOT NULL DEFAULT '';");
  tryAlter("ALTER TABLE Users ADD COLUMN biometric_enabled INTEGER NOT NULL DEFAULT 0;");
  tryAlter("ALTER TABLE Users ADD COLUMN biometric_cred_id TEXT;");
  tryAlter("ALTER TABLE Habits ADD COLUMN anchor_habit_id TEXT;");
  tryAlter("ALTER TABLE Habits ADD COLUMN share_with_mentor INTEGER NOT NULL DEFAULT 1;");
  tryAlter("ALTER TABLE HabitLogs ADD COLUMN miss_reason TEXT NOT NULL DEFAULT '';");
}
