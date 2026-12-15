import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Verifies the "Dirty Dozen" adversarial security invariants against
 * firestore.rules and firebase-blueprint.json structural constraints.
 */
const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf-8'));

test('firestore.rules enforces global deny-all fallback and verified user checks', () => {
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesContent, /isValidId\(/);
});

test('firestore.rules validates all Dirty Dozen attack surfaces', () => {
  // 1. Unauthenticated / email_verified gate
  assert.match(rulesContent, /function isOwner\(userId\) \{\s*return isVerifiedUser\(\) && request\.auth\.uid == userId;/);
  // 2. Shadow field prevention on creates & updates
  assert.match(rulesContent, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesContent, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
  // 3. Server timestamp enforcement
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt == request\.time/);
  // 4. Immutable IDs and createdAt
  assert.match(rulesContent, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesContent, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  // 5. Terminal state lock on completed workouts
  assert.match(rulesContent, /existing\(\)\.status == 'completed'/);
  // 6. Secure list queries evaluating resource.data (existing().ownerId)
  assert.match(rulesContent, /allow list: if .*existing\(\)\.ownerId == request\.auth\.uid/);
});

test('firebase-blueprint.json declares all entities and Firestore paths cleanly', () => {
  assert.ok(blueprint.entities.UserProfile);
  assert.ok(blueprint.entities.Workout);
  assert.ok(blueprint.entities.DailyLog);
  assert.ok(blueprint.firestore['/users/{userId}']);
  assert.ok(blueprint.firestore['/users/{userId}/workouts/{workoutId}']);
  assert.ok(blueprint.firestore['/users/{userId}/dailyLogs/{dateKey}']);
});
