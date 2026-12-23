# NityaM — Multi-Environment DevOps & Google Play Deployment Guide

This guide covers our gated **QA → UAT → PROD** Android CI/CD pipeline (`.github/workflows/deploy.yml`), Fastlane automation (`fastlane/`), GitHub Environment secret isolation, and live Google Play Console staged rollouts.

---

## 1. Environment Isolation Matrix

| Flavor | Branch | Package ID (`applicationId`) | Launcher Name | Env Banner | Target Track |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`qa`** | `develop` | `app.nitya.habittracker.qa` | `Habit Tracker (QA)` | Amber `QA ENVIRONMENT` | Firebase App Distribution / Artifact |
| **`uat`** | `uat` | `app.nitya.habittracker.uat` | `Habit Tracker (UAT)` | Indigo `UAT ENVIRONMENT` | Google Play **Internal / Closed Testing** |
| **`prod`** | `main` | `app.nitya.habittracker` | `Habit Tracker` | **Hidden** | Google Play **Production (10% Staged Rollout)** |

- **Separate Firebase Configs:** Place dedicated `google-services.json` files inside `android/app/src/qa/`, `android/app/src/uat/`, and `android/app/src/prod/` (all strictly gitignored). In CI, encode each file with `base64` and store it in its matching GitHub Environment secret.
- **API Endpoints:** Update the placeholder `API_BASE_URL` values in `android/app/build.gradle.kts` to point each flavor to its isolated backend.
- **Dynamic Versioning:** `versionCode` is set automatically from `GITHUB_RUN_NUMBER` (fallback `1`). Set the repository variable `VERSION_NAME` (e.g., `2.3.0`) under **Settings → Secrets and variables → Actions → Variables**.

---

## 2. Required GitHub Secrets & Environment Scoping

Create **three GitHub Environments** under **Repository → Settings → Environments**:
1. **`qa`** (no approval required — fast developer iteration)
2. **`uat`** (**Required Reviewers:** add QA Lead / Product Owner)
3. **`production`** (**Required Reviewers:** add Release Manager / Tech Lead; **Deployment branches:** select **`main` only**)

### Secrets to Configure

| Secret Name | Scope | Value |
| :--- | :--- | :--- |
| `GOOGLE_SERVICES_JSON_QA` | `qa` env | `base64 -w 0 qa/google-services.json` |
| `FIREBASE_APP_ID_QA` | `qa` env | Firebase QA Android App ID |
| `FIREBASE_TOKEN` | `qa` env | Firebase CLI CI token (`firebase login:ci`) |
| `GOOGLE_SERVICES_JSON_UAT` | `uat` env | `base64 -w 0 uat/google-services.json` |
| `SIGNING_KEY` | `uat` & **`production`** envs (separate keys recommended!) | `base64 -w 0 release.jks` |
| `KEYSTORE_PASSWORD` | `uat` & **`production`** envs | Keystore password |
| `KEY_ALIAS` | `uat` & **`production`** envs | Key alias inside `.jks` |
| `KEY_PASSWORD` | `uat` & **`production`** envs | Key password |
| `PLAY_STORE_SERVICE_ACCOUNT_JSON` | `uat` & **`production`** envs | Full JSON text of Google Play Service Account key |
| `GOOGLE_SERVICES_JSON_PROD` | **`production` env ONLY** | `base64 -w 0 prod/google-services.json` |

> **Security Rule:** Keep Production `SIGNING_KEY`, `GOOGLE_SERVICES_JSON_PROD`, and `PLAY_STORE_SERVICE_ACCOUNT_JSON` strictly inside the **`production` GitHub Environment** (never as org/repo-wide secrets) so PRs, `develop`, and `uat` workflows can never read them.

---

## 3. GitHub Branch Protection Rules

Create branches `develop` and `uat` from `main`, then configure **Settings → Branches → Add branch protection rule** for **`develop`**, **`uat`**, and **`main`**:
- Enable **Require a pull request before merging** (`1` approval for `develop`/`uat`, `2` approvals for `main`).
- Enable **Require status checks to pass before merging** → select **`Stage 0 — Lint & Unit Tests`**.
- Enable **Do not allow bypassing the above settings** (and block force pushes).

---

## 4. One-Time Google Play Console Setup

1. **Create the App** in Google Play Console with package name **`app.nitya.habittracker`** (and optionally a separate internal test listing for `app.nitya.habittracker.uat`).
2. **Play App Signing:** Opt in to **Google Play App Signing** and generate your local upload keystore once:
   ```bash
   keytool -genkey -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias nityam-upload
   ```
   Store a secure offline backup and encode for GitHub Secrets (`base64 -w 0 release.jks`).
3. **Service Account API Access:**
   - Google Cloud Console → Enable **Google Play Android Developer API** → Create Service Account → Download JSON key.
   - Play Console → **Users and permissions → Invite new users** → Paste Service Account email → Grant **Releases (Production / Testing / Store Presence)** permissions.
4. **First Manual Upload:** Google Play requires the **first** `.aab` for any new package to be uploaded once manually in Play Console before Fastlane can push subsequent updates automatically.
5. **14-Day Closed Testing Requirement** *(for personal Play developer accounts created after Nov 2023)*: Run a **Closed Testing** track with at least **12 opted-in testers continuously for 14 days** before applying for Production access.
6. **Data Safety & Permissions Declarations:**
   - Declare **Health & Fitness / Medical Reminders** data types (encrypted in transit via HTTPS and at rest via AES-256-GCM; user-initiated account deletion supported).
   - Justify `POST_NOTIFICATIONS` and `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` for **exact-time critical medicine & habit reminders**.
7. **Sync Trilingual Play Store Listings:**
   ```bash
   PLAY_STORE_SERVICE_ACCOUNT_JSON=./service-account.json bundle exec fastlane sync_metadata
   ```
   Uploads `en-US`, `hi-IN`, and `mr-IN` listings from `fastlane/metadata/android/` without rebuilding!

---

## 5. Promotion & Staged Rollout Workflow (`QA → UAT → PROD`)

1. **Feature → `develop` (QA):** Open PR → Stage 0 (`lintQaDebug` + `testQaDebugUnitTest`) must pass → Merge → `deploy_qa` builds QA APK/AAB and distributes to QA testers.
2. **`develop` → `uat` (UAT):** Open PR with **QA Sign-Off** checked → Merge → `deploy_uat` **pauses for UAT reviewer approval** → Approve → Uploads signed `.aab` to Google Play **Internal / Closed Testing**.
3. **`uat` → `main` (PROD — 10%):** Open PR with **UAT Sign-Off** checked → Merge → `deploy_prod` **pauses for Production reviewer approval** → Approve → Uploads signed `.aab` to Google Play **Production at 10% rollout (`rollout: "0.1"`)**.
4. **Expand Rollout (`10% → 50% → 100%`):**
   - Monitor **Android Vitals** (crash rate `< 1.09%`, ANR rate `< 0.47%`) and user feedback for 24–48 hours.
   - Increase rollout in Play Console: **Production → Releases → Manage rollout → 50%** → after another 24–48h clean window → **100%**.

### Emergency: Halt Rollout Immediately
1. Open **Google Play Console → Production → Releases → Manage rollout**.
2. Click **Halt rollout** — stops new users from receiving the release immediately (already-updated users remain safely on the app).
3. Fix forward on a hotfix branch from `main`, run through Stage 0 → QA → UAT → PROD with a higher `GITHUB_RUN_NUMBER`, and resume rollout.
