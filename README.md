# NityaM — Calm Habit & Health Companion

A complete, secure, and multilingual (**English**, **Hindi / हिन्दी**, **Marathi / मराठी**) Habit Tracker application supporting flexible routines, medicines & health/diet plans, dual-stage interactive notifications, mentor/caregiver reporting, visual analytics, and privacy-first encryption.

## Key Features
1. **Core Habit & Routine Management**: Create, edit, pause/resume, or delete habits with **Daily**, **Weekly**, **Monthly**, and **Custom Days** scheduling, multiple times per day, **5 categories** (`general`, `routine`, `medicine`, `health`, `diet`), a multilingual **Templates Library**, and **Long-Term Targets** (1 month, 3 months, 6 months, or custom duration).
2. **Smart Dual-Stage Notifications & Quick Actions**: Configurable **pre-task reminder (0–15 min before)** and **post-task follow-up (10–15 min after)** with direct **Done**, **Not Done**, **Snooze 10m**, and **Skip** buttons right inside the **Service Worker OS notification shade** AND the in-app **Interactive Notification Shade** simulator.
3. **Mentor / Caregiver Circle**: Connect dependents/patients/children with mentors/parents/caregivers via **invite code** or **email approval**. Generate automated **daily, weekly, and monthly** summary reports (completion rates, missed medicines/habits, streaks) with printable PDF view.
4. **Insights, Achievements & Empathetic Coaching**: Responsive SVG trend bar chart, category balance bars, 12-week consistency heatmap, streak counters, unlockable milestone badges with confetti animations, and gentle, non-judgmental coaching tips.
5. **Multilingual Support (i18n)**: Instant seamless switching across **English**, **हिन्दी**, and **मराठी** backed by the `Translations` database table.
6. **Authentication, Privacy & Security**: Register / Login / Forgot & Reset Password, `scrypt` salted password hashing, `HttpOnly; SameSite=Lax` token sessions (plus Bearer support), **AES-256-GCM encryption at rest** for sensitive health/medicine notes, strict owner/mentor authorization, active session management, JSON data export, and account deletion.
7. **Modern Responsive UI**: Light & Dark modes, soft calming palette, Devanagari font pairing, large tap targets, mobile bottom navigation bar, desktop sidebar, and floating **Quick-Add** button.

## Database Schema (SQLite via `node:sqlite`)
`Users`, `Sessions`, `PasswordResets`, `MentorLinks`, `Habits`, `HabitLogs`, `Goals`, `Notifications`, `Reports`, `Achievements`, `Translations`.

## Running Locally
Requires **Node.js >= 22.5.0** (zero external npm dependencies needed).

```bash
cd habitflow
npm start
```

Open **http://127.0.0.1:3456** in your browser.

### Demo Accounts (pre-seeded with 60 days of vibrant data)
- **Patient / User Demo:** `aarav@nitya.app` / PIN `123456` (Invite code: `NT-AARV-7K2`)
- **Mentor / Caregiver Demo:** `meera@nitya.app` / PIN `654321`

### Useful Commands
- `npm test` — Run end-to-end API, crypto, i18n, notification, and security smoke tests against the running server.
- `npm run seed` — Reset and re-seed sample data cleanly.
