import { encodeCompactPolyline, getLocalDateKey } from '../domain/fitnessMetrics';
import type {
  DailyLogRecord,
  GeoWaypoint,
  SyncQueueItem,
  UserGoalProfile,
  WorkoutRecord,
} from '../domain/types';

const DB_NAME = 'stridepulse_db_v1';
const DB_VERSION = 1;
const SEED_FLAG_KEY = 'stridepulse_seeded_v1';

const STORES = {
  WORKOUTS: 'workouts',
  DAILY_LOGS: 'dailyLogs',
  PROFILE: 'profile',
  SYNC_QUEUE: 'syncQueue',
} as const;

export const DEFAULT_LOCAL_PROFILE: UserGoalProfile = {
  uid: 'local',
  displayName: 'Local Athlete',
  dailyStepGoal: 8000,
  dailyCalorieGoal: 550,
  dailyWaterMlGoal: 2500,
  weightKg: 70,
  preferredUnit: 'km',
  updatedAtIso: new Date().toISOString(),
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.WORKOUTS)) {
        const ws = db.createObjectStore(STORES.WORKOUTS, { keyPath: 'id' });
        ws.createIndex('by_startedAt', 'startedAtIso', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.DAILY_LOGS)) {
        db.createObjectStore(STORES.DAILY_LOGS, { keyPath: 'dateKey' });
      }
      if (!db.objectStoreNames.contains(STORES.PROFILE)) {
        db.createObjectStore(STORES.PROFILE, { keyPath: 'uid' });
      }
      if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
        db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      })
  );
}

function buildSeedWorkouts(): WorkoutRecord[] {
  const now = new Date();
  const makeDateIso = (daysAgo: number, hour: number, minute: number) => {
    const d = new Date(now);
    d.setDate(now.getDate() - daysAgo);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };

  const coastalLoopPoints: GeoWaypoint[] = [
    { lat: 37.8078, lng: -122.4368, altitudeM: 6, accuracyM: 5, timestampMs: 1 },
    { lat: 37.8065, lng: -122.4425, altitudeM: 8, accuracyM: 5, timestampMs: 2 },
    { lat: 37.8058, lng: -122.4486, altitudeM: 12, accuracyM: 5, timestampMs: 3 },
    { lat: 37.8035, lng: -122.4545, altitudeM: 18, accuracyM: 5, timestampMs: 4 },
    { lat: 37.8022, lng: -122.4472, altitudeM: 10, accuracyM: 5, timestampMs: 5 },
    { lat: 37.8049, lng: -122.4404, altitudeM: 7, accuracyM: 5, timestampMs: 6 },
    { lat: 37.8078, lng: -122.4368, altitudeM: 6, accuracyM: 5, timestampMs: 7 },
  ];

  const ridgeTrailPoints: GeoWaypoint[] = [
    { lat: 37.8292, lng: -122.4851, altitudeM: 32, accuracyM: 6, timestampMs: 1 },
    { lat: 37.8325, lng: -122.4898, altitudeM: 74, accuracyM: 6, timestampMs: 2 },
    { lat: 37.8364, lng: -122.4934, altitudeM: 128, accuracyM: 6, timestampMs: 3 },
    { lat: 37.8389, lng: -122.4882, altitudeM: 94, accuracyM: 6, timestampMs: 4 },
    { lat: 37.8342, lng: -122.4846, altitudeM: 46, accuracyM: 6, timestampMs: 5 },
  ];

  return [
    {
      id: 'wk_seed_morning_tempo',
      ownerId: 'local',
      title: 'Waterfront Tempo Loop',
      activityType: 'run',
      startedAtIso: makeDateIso(0, 6, 45),
      durationSec: 1710,
      distanceMeters: 5420,
      steps: 6180,
      calories: 382,
      avgPaceSecPerKm: 315,
      elevationGainM: 34,
      avgHeartRate: 152,
      waypointCount: coastalLoopPoints.length,
      waypoints: coastalLoopPoints,
      laps: [
        { lapNumber: 1, distanceMeters: 1000, durationSec: 320, paceSecPerKm: 320 },
        { lapNumber: 2, distanceMeters: 1000, durationSec: 312, paceSecPerKm: 312 },
        { lapNumber: 3, distanceMeters: 1000, durationSec: 309, paceSecPerKm: 309 },
      ],
      routePolyline: encodeCompactPolyline(coastalLoopPoints),
      status: 'completed',
      syncStatus: 'local_only',
      updatedAtIso: makeDateIso(0, 7, 15),
    },
    {
      id: 'wk_seed_ridge_trail',
      ownerId: 'local',
      title: 'Marin Headlands Ridge',
      activityType: 'trail',
      startedAtIso: makeDateIso(1, 7, 10),
      durationSec: 2640,
      distanceMeters: 6850,
      steps: 8240,
      calories: 545,
      avgPaceSecPerKm: 385,
      elevationGainM: 215,
      avgHeartRate: 161,
      waypointCount: ridgeTrailPoints.length,
      waypoints: ridgeTrailPoints,
      laps: [
        { lapNumber: 1, distanceMeters: 2000, durationSec: 740, paceSecPerKm: 370 },
        { lapNumber: 2, distanceMeters: 2000, durationSec: 810, paceSecPerKm: 405 },
      ],
      routePolyline: encodeCompactPolyline(ridgeTrailPoints),
      status: 'completed',
      syncStatus: 'local_only',
      updatedAtIso: makeDateIso(1, 7, 55),
    },
    {
      id: 'wk_seed_evening_walk',
      ownerId: 'local',
      title: 'Evening Mobility Walk',
      activityType: 'walk',
      startedAtIso: makeDateIso(2, 18, 20),
      durationSec: 1920,
      distanceMeters: 2950,
      steps: 3890,
      calories: 158,
      avgPaceSecPerKm: 650,
      elevationGainM: 18,
      avgHeartRate: 108,
      waypointCount: coastalLoopPoints.length,
      waypoints: coastalLoopPoints.slice(0, 4),
      laps: [],
      routePolyline: encodeCompactPolyline(coastalLoopPoints.slice(0, 4)),
      status: 'completed',
      syncStatus: 'local_only',
      updatedAtIso: makeDateIso(2, 18, 55),
    },
    {
      id: 'wk_seed_bay_cycle',
      ownerId: 'local',
      title: 'Bay Bridge Cadence Ride',
      activityType: 'cycle',
      startedAtIso: makeDateIso(3, 8, 5),
      durationSec: 3120,
      distanceMeters: 21400,
      steps: 0,
      calories: 610,
      avgPaceSecPerKm: 146,
      elevationGainM: 142,
      avgHeartRate: 144,
      waypointCount: ridgeTrailPoints.length,
      waypoints: ridgeTrailPoints,
      laps: [],
      routePolyline: encodeCompactPolyline(ridgeTrailPoints),
      status: 'completed',
      syncStatus: 'local_only',
      updatedAtIso: makeDateIso(3, 9, 0),
    },
  ];
}

function buildSeedDailyLogs(): DailyLogRecord[] {
  const now = new Date();
  const sampleDays = [
    { offset: 0, steps: 6180, calories: 382, activeMinutes: 29, waterMl: 1250 },
    { offset: 1, steps: 9420, calories: 612, activeMinutes: 54, waterMl: 2400 },
    { offset: 2, steps: 8340, calories: 410, activeMinutes: 42, waterMl: 2100 },
    { offset: 3, steps: 8890, calories: 685, activeMinutes: 61, waterMl: 2600 },
    { offset: 4, steps: 7120, calories: 350, activeMinutes: 35, waterMl: 1900 },
    { offset: 5, steps: 10250, calories: 640, activeMinutes: 58, waterMl: 2500 },
    { offset: 6, steps: 8150, calories: 470, activeMinutes: 44, waterMl: 2200 },
  ];

  return sampleDays.map((s) => {
    const d = new Date(now);
    d.setDate(now.getDate() - s.offset);
    return {
      dateKey: getLocalDateKey(d),
      ownerId: 'local',
      steps: s.steps,
      calories: s.calories,
      activeMinutes: s.activeMinutes,
      waterMl: s.waterMl,
      syncStatus: 'local_only',
      updatedAtIso: d.toISOString(),
    };
  });
}

export async function seedInitialLocalDataIfEmpty(): Promise<void> {
  const alreadySeeded = typeof localStorage !== 'undefined' && localStorage.getItem(SEED_FLAG_KEY) === '1';
  const existingWorkouts = await getAllWorkouts();
  if (alreadySeeded || existingWorkouts.length > 0) {
    return;
  }

  const workouts = buildSeedWorkouts();
  const logs = buildSeedDailyLogs();

  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORES.WORKOUTS, STORES.DAILY_LOGS, STORES.PROFILE], 'readwrite');
    for (const w of workouts) {
      tx.objectStore(STORES.WORKOUTS).put(w);
    }
    for (const l of logs) {
      tx.objectStore(STORES.DAILY_LOGS).put(l);
    }
    tx.objectStore(STORES.PROFILE).put(DEFAULT_LOCAL_PROFILE);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SEED_FLAG_KEY, '1');
  }
}

export async function getAllWorkouts(): Promise<WorkoutRecord[]> {
  const items = await runTx<WorkoutRecord[]>(STORES.WORKOUTS, 'readonly', (store) => store.getAll());
  return items.sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));
}

export async function saveWorkoutLocal(workout: WorkoutRecord): Promise<void> {
  await runTx(STORES.WORKOUTS, 'readwrite', (store) => store.put(workout));
}

export async function deleteWorkoutLocal(workoutId: string): Promise<void> {
  await runTx(STORES.WORKOUTS, 'readwrite', (store) => store.delete(workoutId));
}

export async function getAllDailyLogs(): Promise<DailyLogRecord[]> {
  const logs = await runTx<DailyLogRecord[]>(STORES.DAILY_LOGS, 'readonly', (store) => store.getAll());
  return logs.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export async function upsertDailyLogLocal(log: DailyLogRecord): Promise<void> {
  await runTx(STORES.DAILY_LOGS, 'readwrite', (store) => store.put(log));
}

export async function getLocalProfile(): Promise<UserGoalProfile> {
  const profiles = await runTx<UserGoalProfile[]>(STORES.PROFILE, 'readonly', (store) => store.getAll());
  return profiles[0] ?? DEFAULT_LOCAL_PROFILE;
}

export async function saveLocalProfile(profile: UserGoalProfile): Promise<void> {
  await runTx(STORES.PROFILE, 'readwrite', (store) => store.put(profile));
}

export async function enqueueSync(item: SyncQueueItem): Promise<void> {
  await runTx(STORES.SYNC_QUEUE, 'readwrite', (store) => store.put(item));
}

export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  return runTx<SyncQueueItem[]>(STORES.SYNC_QUEUE, 'readonly', (store) => store.getAll());
}

export async function removeSyncQueueItem(id: string): Promise<void> {
  await runTx(STORES.SYNC_QUEUE, 'readwrite', (store) => store.delete(id));
}

export async function exportAllLocalData(): Promise<{
  exportedAtIso: string;
  profile: UserGoalProfile;
  dailyLogs: DailyLogRecord[];
  workouts: WorkoutRecord[];
}> {
  const [profile, dailyLogs, workouts] = await Promise.all([
    getLocalProfile(),
    getAllDailyLogs(),
    getAllWorkouts(),
  ]);
  return {
    exportedAtIso: new Date().toISOString(),
    profile,
    dailyLogs,
    workouts,
  };
}

export async function resetLocalDatabase(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [STORES.WORKOUTS, STORES.DAILY_LOGS, STORES.PROFILE, STORES.SYNC_QUEUE],
      'readwrite'
    );
    tx.objectStore(STORES.WORKOUTS).clear();
    tx.objectStore(STORES.DAILY_LOGS).clear();
    tx.objectStore(STORES.PROFILE).clear();
    tx.objectStore(STORES.SYNC_QUEUE).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(SEED_FLAG_KEY);
  }
}
