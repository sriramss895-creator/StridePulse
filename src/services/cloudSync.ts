import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BLUEPRINT_LIMITS,
  clamp,
  decodeCompactPolyline,
  sanitizeWorkoutForCloud,
} from '../domain/fitnessMetrics';
import type { DailyLogRecord, UserGoalProfile, WorkoutRecord } from '../domain/types';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  getAllDailyLogs,
  getAllWorkouts,
  getLocalProfile,
  getSyncQueue,
  removeSyncQueueItem,
  saveLocalProfile,
  saveWorkoutLocal,
  upsertDailyLogLocal,
} from './localDb';

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfileInCloud(
  user: User,
  localProfile: UserGoalProfile
): Promise<UserGoalProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const displayName = (user.displayName || localProfile.displayName || 'Athlete').slice(
        0,
        BLUEPRINT_LIMITS.displayNameMaxLength
      );
      const payload = {
        uid: user.uid,
        displayName,
        dailyStepGoal: clamp(Math.round(localProfile.dailyStepGoal), 1000, 100000),
        dailyCalorieGoal: clamp(Math.round(localProfile.dailyCalorieGoal), 100, 10000),
        dailyWaterMlGoal: clamp(Math.round(localProfile.dailyWaterMlGoal), 500, 10000),
        weightKg: clamp(Math.round(localProfile.weightKg * 10) / 10, 20, 300),
        preferredUnit: localProfile.preferredUnit,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      const synced: UserGoalProfile = {
        ...localProfile,
        uid: user.uid,
        displayName,
        updatedAtIso: new Date().toISOString(),
      };
      await saveLocalProfile(synced);
      return synced;
    }

    const data = snap.data();
    const merged: UserGoalProfile = {
      uid: user.uid,
      displayName: typeof data.displayName === 'string' ? data.displayName : localProfile.displayName,
      dailyStepGoal: typeof data.dailyStepGoal === 'number' ? data.dailyStepGoal : localProfile.dailyStepGoal,
      dailyCalorieGoal:
        typeof data.dailyCalorieGoal === 'number' ? data.dailyCalorieGoal : localProfile.dailyCalorieGoal,
      dailyWaterMlGoal:
        typeof data.dailyWaterMlGoal === 'number' ? data.dailyWaterMlGoal : localProfile.dailyWaterMlGoal,
      weightKg: typeof data.weightKg === 'number' ? data.weightKg : localProfile.weightKg,
      preferredUnit: data.preferredUnit === 'mi' ? 'mi' : 'km',
      updatedAtIso: new Date().toISOString(),
    };
    await saveLocalProfile(merged);
    return merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProfileInCloud(
  uid: string,
  profile: UserGoalProfile
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      displayName: (profile.displayName.trim() || 'Athlete').slice(
        0,
        BLUEPRINT_LIMITS.displayNameMaxLength
      ),
      dailyStepGoal: clamp(Math.round(profile.dailyStepGoal), 1000, 100000),
      dailyCalorieGoal: clamp(Math.round(profile.dailyCalorieGoal), 100, 10000),
      dailyWaterMlGoal: clamp(Math.round(profile.dailyWaterMlGoal), 500, 10000),
      weightKg: clamp(Math.round(profile.weightKg * 10) / 10, 20, 300),
      preferredUnit: profile.preferredUnit,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncWorkoutToCloud(
  uid: string,
  workout: WorkoutRecord
): Promise<WorkoutRecord> {
  const clean = sanitizeWorkoutForCloud(workout, uid);
  const path = `users/${uid}/workouts/${clean.id}`;
  const ref = doc(db, 'users', uid, 'workouts', clean.id);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clean.title,
        updatedAt: serverTimestamp(),
      });
    }
    const synced: WorkoutRecord = {
      ...workout,
      id: clean.id,
      ownerId: uid,
      syncStatus: 'synced',
      updatedAtIso: new Date().toISOString(),
    };
    await saveWorkoutLocal(synced);
    return synced;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteWorkoutFromCloud(uid: string, workoutId: string): Promise<void> {
  const path = `users/${uid}/workouts/${workoutId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workouts', workoutId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncDailyLogToCloud(
  uid: string,
  log: DailyLogRecord
): Promise<DailyLogRecord> {
  if (!BLUEPRINT_LIMITS.dateKeyRegex.test(log.dateKey)) {
    return log;
  }
  const path = `users/${uid}/dailyLogs/${log.dateKey}`;
  const ref = doc(db, 'users', uid, 'dailyLogs', log.dateKey);
  const safePayload = {
    dateKey: log.dateKey,
    ownerId: uid,
    steps: clamp(Math.round(log.steps), 0, BLUEPRINT_LIMITS.maxSteps),
    calories: clamp(Math.round(log.calories), 0, BLUEPRINT_LIMITS.maxCalories),
    activeMinutes: clamp(Math.round(log.activeMinutes), 0, 1440),
    waterMl: clamp(Math.round(log.waterMl), 0, 20000),
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...safePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        steps: safePayload.steps,
        calories: safePayload.calories,
        activeMinutes: safePayload.activeMinutes,
        waterMl: safePayload.waterMl,
        updatedAt: serverTimestamp(),
      });
    }
    const synced: DailyLogRecord = {
      ...log,
      ownerId: uid,
      syncStatus: 'synced',
      updatedAtIso: new Date().toISOString(),
    };
    await upsertDailyLogLocal(synced);
    return synced;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudWorkouts(uid: string): Promise<WorkoutRecord[]> {
  const path = `users/${uid}/workouts`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const polyline = typeof d.routePolyline === 'string' ? d.routePolyline : '';
      const decodedPts = decodeCompactPolyline(polyline).map((pt, idx) => ({
        lat: pt.lat,
        lng: pt.lng,
        timestampMs: idx * 1000,
      }));
      return {
        id: String(d.id || docSnap.id),
        ownerId: String(d.ownerId || uid),
        title: String(d.title || 'Workout'),
        activityType:
          d.activityType === 'walk' ||
          d.activityType === 'cycle' ||
          d.activityType === 'trail'
            ? d.activityType
            : 'run',
        startedAtIso: String(d.startedAtIso || new Date().toISOString()),
        durationSec: Number(d.durationSec || 0),
        distanceMeters: Number(d.distanceMeters || 0),
        steps: Number(d.steps || 0),
        calories: Number(d.calories || 0),
        avgPaceSecPerKm: Number(d.avgPaceSecPerKm || 0),
        elevationGainM: Number(d.elevationGainM || 0),
        avgHeartRate: Number(d.avgHeartRate || 0),
        waypointCount: Number(d.waypointCount || decodedPts.length),
        waypoints: decodedPts,
        laps: [],
        routePolyline: polyline,
        status: 'completed',
        syncStatus: 'synced',
        updatedAtIso: new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCloudDailyLogs(uid: string): Promise<DailyLogRecord[]> {
  const path = `users/${uid}/dailyLogs`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        dateKey: String(d.dateKey || docSnap.id),
        ownerId: String(d.ownerId || uid),
        steps: Number(d.steps || 0),
        calories: Number(d.calories || 0),
        activeMinutes: Number(d.activeMinutes || 0),
        waterMl: Number(d.waterMl || 0),
        syncStatus: 'synced',
        updatedAtIso: new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function flushPendingSyncToCloud(user: User): Promise<{
  syncedCount: number;
}> {
  const localProfile = await getLocalProfile();
  await ensureUserProfileInCloud(user, localProfile);

  const [queue, workouts, logs] = await Promise.all([
    getSyncQueue(),
    getAllWorkouts(),
    getAllDailyLogs(),
  ]);

  let syncedCount = 0;

  for (const item of queue) {
    if (item.entityType === 'workout' && item.operation === 'delete') {
      await deleteWorkoutFromCloud(user.uid, item.entityId);
      await removeSyncQueueItem(item.id);
      syncedCount += 1;
    } else if (item.entityType === 'profile') {
      await updateProfileInCloud(user.uid, localProfile);
      await removeSyncQueueItem(item.id);
      syncedCount += 1;
    } else {
      await removeSyncQueueItem(item.id);
    }
  }

  for (const w of workouts) {
    if (w.syncStatus !== 'synced') {
      await syncWorkoutToCloud(user.uid, w);
      syncedCount += 1;
    }
  }

  for (const l of logs) {
    if (l.syncStatus !== 'synced') {
      await syncDailyLogToCloud(user.uid, l);
      syncedCount += 1;
    }
  }

  return { syncedCount };
}
