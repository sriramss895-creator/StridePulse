# Backend Setup & Architecture Schemas

## 1. Cloud Backend (Firebase Auth + Firestore)
- **Project ID**: `silken-period-9drm3`
- **Firestore Database ID**: `ai-studio-415da43b-5363-4526-90be-d8103702955b`
- **Authentication**: Google Sign-In via `signInWithPopup(auth, googleProvider)`.
- **Security Rules (`firestore.rules`)**:
  - Global default-deny catch-all at `/databases/{database}/documents/{document=**}`.
  - Requires `request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`.
  - Blueprint validation functions (`isValidUserProfile`, `isValidWorkout`, `isValidDailyLog`) enforce exact key allowlists (`hasAll` + `hasOnly`), string length bounds, ID regexes, and server timestamps (`request.time`).
  - Terminal locking on completed workouts permits only `title` and `updatedAt` updates after completion.

## 2. Cloud Firestore Schema (`firebase-blueprint.json`)
- **`/users/{userId}` (`UserProfile`)**:
  - `uid`, `displayName`, `dailyStepGoal`, `dailyCalorieGoal`, `dailyWaterMlGoal`, `weightKg`, `preferredUnit` (`km` | `mi`), `createdAt`, `updatedAt`.
- **`/users/{userId}/workouts/{workoutId}` (`Workout`)**:
  - `id`, `ownerId`, `title`, `activityType` (`run` | `walk` | `cycle` | `trail`), `startedAtIso`, `durationSec`, `distanceMeters`, `steps`, `calories`, `avgPaceSecPerKm`, `elevationGainM`, `avgHeartRate`, `waypointCount`, `routePolyline` (max 4000 chars), `status` (`completed`), `createdAt`, `updatedAt`.
- **`/users/{userId}/dailyLogs/{dateKey}` (`DailyLog`)**:
  - `dateKey` (`YYYY-MM-DD`), `ownerId`, `steps`, `calories`, `activeMinutes`, `waterMl`, `createdAt`, `updatedAt`.

## 3. Local IndexedDB Schema (`stridepulse_db_v1`)
| Object Store | KeyPath | Indexes | Purpose |
| :--- | :--- | :--- | :--- |
| `workouts` | `id` | `by_startedAt` | Stores full high-resolution `waypoints[]`, `laps[]`, and `syncStatus` (`local_only` \| `pending_sync` \| `synced`) |
| `dailyLogs` | `dateKey` | — | Per-day steps, calories, active minutes, and hydration totals |
| `profile` | `uid` | — | Local user targets and preferred units |
| `syncQueue` | `id` | — | Outbox queue of offline deletions and profile mutations flushed on online sign-in |
