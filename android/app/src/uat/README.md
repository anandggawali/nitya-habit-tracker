# UAT Environment Configuration (`app.nitya.habittracker.uat`)

Place the **UAT-only** `google-services.json` file in this directory (never commit it to Git — it is ignored by `.gitignore`).

- **Application ID:** `app.nitya.habittracker.uat`
- **App Name:** `Habit Tracker (UAT)`
- **Firebase Project:** Use a dedicated **UAT Firebase project** (e.g., `nityam-habit-uat`) mirroring Production configuration without sharing live patient data.
- **API Base URL:** Configure via `API_BASE_URL` in `app/build.gradle.kts`.
- **UI Banner:** Displays an indigo `UAT ENVIRONMENT` banner automatically (`BuildConfig.ENV_NAME != "PROD"`).
- **Distribution:** Signed `.aab` uploaded to Google Play **Internal / Closed Testing** via Fastlane after reviewer approval.
