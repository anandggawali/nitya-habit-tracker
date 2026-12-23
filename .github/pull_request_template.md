## Release Summary
- **Target Branch / Environment:** `develop` (QA) / `uat` (UAT) / `main` (PROD)
- **What Changed:**

## Functional & Regression Checklist
- [ ] **Core Habit Scheduling:** Create, edit, pause/resume, delete works for **Daily**, **Weekly**, **Monthly**, and **Custom Days**
- [ ] **Dual-Stage Reminders:** Pre-task reminder (`0–15m before`) and post-task follow-up (`10–15m after`) fire strictly at exact scheduled times with inline **Done / Not Done / Snooze** actions (tested with app closed on Android)
- [ ] **Medicine Refills & Escalation:** Marking a medicine **Done** decrements `MedicineInventory`; low-stock refill alerts fire; marking a **Critical** shared habit **Not Done** triggers mentor escalation
- [ ] **Mentor PDF Reporting:** Automated daily/weekly/monthly reports respect per-habit privacy toggles; **1-Month** & **3-Month Doctor-Ready PDF** exports cleanly
- [ ] **Multilingual UI & Notifications:** Verified across **English (`en-US`)**, **Hindi (`hi-IN`)**, and **Marathi (`mr-IN`)** with no clipped or untranslated labels
- [ ] **Offline-First Sync:** Logging habits offline queues cleanly and syncs automatically upon reconnect
- [ ] **Android 15 Edge-to-Edge & Permissions:** System status/navigation bars do not overlap UI (`WindowInsets`); `POST_NOTIFICATIONS` and exact-alarm permissions behave properly
- [ ] **Environment Isolation:** Verified QA/UAT builds show the environment banner, use `.qa` / `.uat` package suffixes, and **cannot connect to PROD data or Firebase**

## Security Check
- [ ] No `.jks`, `.keystore`, `google-services.json`, API keys, or service-account `.json` files committed

## Required Sign-Offs
- [ ] **QA Sign-Off** (Reviewer / Date): `@________________` / `YYYY-MM-DD`
- [ ] **UAT Sign-Off** (Reviewer / Date): `@________________` / `YYYY-MM-DD`
