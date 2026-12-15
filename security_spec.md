# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` (profile, `/workouts/{workoutId}`, `/dailyLogs/{dateKey}`) can only be read, created, updated, or deleted when `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`.
2. **Path-Payload Identity Integrity**: For `/users/{userId}`, `incoming().uid == userId`. For workouts and daily logs, `incoming().ownerId == userId` and `incoming().id == workoutId` (or `incoming().dateKey == dateKey`).
3. **Strict Key Allowlists**: Every `create` checks `keys().hasAll(...) && keys().hasOnly(...)` to block shadow fields (`isAdmin`, `role`, `isVerified`). Every `update` uses `affectedKeys().hasOnly(...)` inside named action branches and preserves immutable fields (`uid`, `ownerId`, `id`, `dateKey`, `createdAt`).
4. **Server Temporal Integrity**: `createdAt == request.time` on create; `createdAt == existing().createdAt` and `updatedAt == request.time` on update.
5. **Terminal State Locking**: Synced workouts have `status == 'completed'`; once created as completed, updates can only modify `title` (if renamed by owner) or remain locked against metric tampering.
6. **Path ID & String Size Hardening**: All path variables pass `isValidId()` (`^[a-zA-Z0-9_\\-]+$`, `<= 128` chars), and every string field enforces explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: `request.auth = null` attempting `create` on `/users/u1/workouts/w1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `request.auth = { uid: 'u1', token: { email_verified: false } }` -> `PERMISSION_DENIED`.
3. **Cross-User Read/List**: User `u2` attempting `get` or `list` on `/users/u1/workouts` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Creating `/users/u1` with extra key `role: 'admin'` or `isVerified: true` -> `PERMISSION_DENIED`.
5. **OwnerId Spoofing**: User `u1` creating `/users/u1/workouts/w1` with `ownerId: 'u2'` -> `PERMISSION_DENIED`.
6. **Path ID Poisoning**: Creating `/users/u1/workouts/bad$id!!` or 500-char ID -> `PERMISSION_DENIED`.
7. **Timestamp Forgery (Create)**: Creating workout with client timestamp `createdAt` != `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Field Tampering (Update)**: Updating `/users/u1` trying to alter `uid` or `createdAt` -> `PERMISSION_DENIED`.
9. **Resource Exhaustion (1MB String)**: Creating workout with `title` > 100 chars or `routePolyline` > 4000 chars -> `PERMISSION_DENIED`.
10. **Invalid Enum Injection**: Creating workout with `activityType: 'teleport'` or `status: 'draft'` -> `PERMISSION_DENIED`.
11. **Negative / Out-of-Range Metrics**: Creating workout with `durationSec: -10`, `distanceMeters: -5`, or `steps: 9999999` -> `PERMISSION_DENIED`.
12. **Blanket Root Access**: Reading or writing `/test/any` or any undeclared collection path -> `PERMISSION_DENIED`.
