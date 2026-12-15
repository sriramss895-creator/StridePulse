export type ActivityType = 'run' | 'walk' | 'cycle' | 'trail';

export type DistanceUnit = 'km' | 'mi';

export type SyncStatus = 'local_only' | 'pending_sync' | 'synced';

export type AppTab = 'today' | 'track' | 'history' | 'blueprints' | 'profile';

export interface GeoWaypoint {
  lat: number;
  lng: number;
  altitudeM?: number | null;
  accuracyM?: number | null;
  timestampMs: number;
}

export interface WorkoutLap {
  lapNumber: number;
  distanceMeters: number;
  durationSec: number;
  paceSecPerKm: number;
}

export interface WorkoutRecord {
  id: string;
  ownerId: string;
  title: string;
  activityType: ActivityType;
  startedAtIso: string;
  durationSec: number;
  distanceMeters: number;
  steps: number;
  calories: number;
  avgPaceSecPerKm: number;
  elevationGainM: number;
  avgHeartRate: number;
  waypointCount: number;
  waypoints: GeoWaypoint[];
  laps: WorkoutLap[];
  routePolyline: string;
  status: 'completed';
  syncStatus: SyncStatus;
  updatedAtIso: string;
}

export interface DailyLogRecord {
  dateKey: string;
  ownerId: string;
  steps: number;
  calories: number;
  activeMinutes: number;
  waterMl: number;
  syncStatus: SyncStatus;
  updatedAtIso: string;
}

export interface UserGoalProfile {
  uid: string;
  displayName: string;
  dailyStepGoal: number;
  dailyCalorieGoal: number;
  dailyWaterMlGoal: number;
  weightKg: number;
  preferredUnit: DistanceUnit;
  updatedAtIso: string;
}

export interface SyncQueueItem {
  id: string;
  entityType: 'workout' | 'dailyLog' | 'profile';
  entityId: string;
  operation: 'upsert' | 'delete';
  enqueuedAtIso: string;
  attempts: number;
}

export type SensorSupportState = 'available' | 'permission_needed' | 'unavailable' | 'active';

export interface HardwareCapabilities {
  geolocation: SensorSupportState;
  accelerometer: SensorSupportState;
  vibration: SensorSupportState;
  wakeLock: SensorSupportState;
  bluetooth: SensorSupportState;
}
