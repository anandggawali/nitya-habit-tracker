# QA Environment Configuration (`dirgha.nityam.qa`)

Place the **QA-only** `google-services.json` file in this directory (never commit it to Git — it is ignored by `.gitignore`).

- **Application ID:** `dirgha.nityam.qa`
- **App Name:** `Habit Tracker (QA)`
- **Firebase Project:** Use a dedicated **QA Firebase project** (e.g., `nityam-habit-qa`) so QA testing, test alarms, and synthetic accounts can NEVER touch UAT or Production data.
- **API Base URL:** Configure via `API_BASE_URL` in `app/build.gradle.kts`.
- **UI Banner:** Displays an amber `QA ENVIRONMENT` banner automatically (`BuildConfig.ENV_NAME != "PROD"`).
