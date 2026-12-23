# Production Environment Configuration (`app.nitya.habittracker`)

Place the **Production-only** `google-services.json` file in this directory (never commit it to Git — decode it in CI from a secret scoped strictly to the `production` GitHub Environment).

- **Application ID:** `app.nitya.habittracker`
- **App Name:** `Habit Tracker`
- **Firebase Project:** Dedicated **Production Firebase project** (e.g., `nityam-habit-prod`) with strict Firestore/FCM rules and automated backups.
- **API Base URL:** Configure via `API_BASE_URL` in `app/build.gradle.kts`.
- **UI Banner:** Hidden completely in PROD (`BuildConfig.ENV_NAME == "PROD"`).
- **Distribution:** Signed `.aab` deployed to Google Play **Production** with **10% staged rollout** (`rollout: "0.1"`) via Fastlane after required reviewer approval.
