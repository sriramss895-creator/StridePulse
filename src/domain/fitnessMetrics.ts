import type { ActivityType, DailyLogRecord, DistanceUnit, GeoWaypoint, WorkoutRecord } from './types';

const EARTH_RADIUS_M = 6371000;

const ACTIVITY_METS: Record<ActivityType, number> = {
  walk: 3.8,
  run: 9.8,
  trail: 10.5,
  cycle: 8.0,
};

export const BLUEPRINT_LIMITS = {
  idMaxLength: 128,
  idRegex: /^[a-zA-Z0-9_-]+$/,
  dateKeyRegex: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  titleMaxLength: 100,
  displayNameMaxLength: 80,
  polylineMaxLength: 4000,
  maxDurationSec: 86400,
  maxDistanceMeters: 500000,
  maxSteps: 300000,
  maxCalories: 30000,
} as const;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(
  a: Pick<GeoWaypoint, 'lat' | 'lng'>,
  b: Pick<GeoWaypoint, 'lat' | 'lng'>
): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_M * c;
}

export function computeTotalDistanceMeters(waypoints: GeoWaypoint[]): number {
  if (waypoints.length < 2) return 0;
  let total = 0;
  let lastValid = waypoints[0];
  for (let i = 1; i < waypoints.length; i++) {
    const point = waypoints[i];
    if (point.accuracyM != null && point.accuracyM > 50) {
      continue;
    }
    const seg = haversineDistanceMeters(lastValid, point);
    if (seg >= 1.2) {
      total += seg;
      lastValid = point;
    }
  }
  return Math.round(total * 10) / 10;
}

export function computeElevationGainMeters(waypoints: GeoWaypoint[]): number {
  if (waypoints.length < 2) return 0;
  let gain = 0;
  let prevAlt: number | null = null;
  for (const pt of waypoints) {
    if (typeof pt.altitudeM !== 'number' || Number.isNaN(pt.altitudeM)) continue;
    if (prevAlt !== null) {
      const delta = pt.altitudeM - prevAlt;
      if (delta > 1.5) {
        gain += delta;
        prevAlt = pt.altitudeM;
      } else if (delta < -1.5) {
        prevAlt = pt.altitudeM;
      }
    } else {
      prevAlt = pt.altitudeM;
    }
  }
  return Math.round(gain);
}

export function calculatePaceSecPerKm(distanceMeters: number, durationSec: number): number {
  if (distanceMeters < 10 || durationSec <= 0) return 0;
  const km = distanceMeters / 1000;
  return Math.round(durationSec / km);
}

export function formatDistance(distanceMeters: number, unit: DistanceUnit = 'km'): string {
  if (unit === 'mi') {
    const miles = distanceMeters / 1609.344;
    return `${miles.toFixed(2)} mi`;
  }
  const km = distanceMeters / 1000;
  return `${km.toFixed(2)} km`;
}

export function formatPace(paceSecPerKm: number, unit: DistanceUnit = 'km'): string {
  if (!paceSecPerKm || paceSecPerKm <= 0) return '--:--';
  const adjusted = unit === 'mi' ? Math.round(paceSecPerKm * 1.609344) : Math.round(paceSecPerKm);
  const mins = Math.floor(adjusted / 60);
  const secs = adjusted % 60;
  return `${mins}:${secs.toString().padStart(2, '0')} /${unit}`;
}

export function formatDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function estimateCaloriesBurned(
  activityType: ActivityType,
  durationSec: number,
  weightKg: number,
  distanceMeters: number
): number {
  if (durationSec <= 0 || weightKg <= 0) return 0;
  const hours = durationSec / 3600;
  const baseMet = ACTIVITY_METS[activityType];
  const speedKmh = distanceMeters > 0 ? (distanceMeters / 1000) / hours : 0;
  const speedBonus = activityType === 'run' && speedKmh > 10 ? (speedKmh - 10) * 0.45 : 0;
  const effectiveMet = baseMet + Math.min(4, Math.max(0, speedBonus));
  return Math.round(effectiveMet * weightKg * hours);
}

export function detectStepPeak(
  prevMagnitude: number,
  currMagnitude: number,
  lastStepTimeMs: number,
  nowMs: number,
  threshold = 11.6,
  minIntervalMs = 260
): boolean {
  if (nowMs - lastStepTimeMs < minIntervalMs) {
    return false;
  }
  return prevMagnitude < threshold && currMagnitude >= threshold;
}

export function encodeCompactPolyline(waypoints: GeoWaypoint[], maxPoints = 60): string {
  if (waypoints.length === 0) return '';
  const step = Math.max(1, Math.ceil(waypoints.length / maxPoints));
  const sampled: string[] = [];
  for (let i = 0; i < waypoints.length; i += step) {
    const pt = waypoints[i];
    sampled.push(`${pt.lat.toFixed(5)},${pt.lng.toFixed(5)}`);
  }
  const last = waypoints[waypoints.length - 1];
  const lastToken = `${last.lat.toFixed(5)},${last.lng.toFixed(5)}`;
  if (sampled[sampled.length - 1] !== lastToken) {
    sampled.push(lastToken);
  }
  return sampled.join(';').slice(0, BLUEPRINT_LIMITS.polylineMaxLength);
}

export function decodeCompactPolyline(polyline: string): Array<{ lat: number; lng: number }> {
  if (!polyline) return [];
  return polyline
    .split(';')
    .map((pair) => {
      const [latStr, lngStr] = pair.split(',');
      const lat = Number(latStr);
      const lng = Number(lngStr);
      return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
    })
    .filter((pt): pt is { lat: number; lng: number } => pt !== null);
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateStreakDays(
  dailyLogs: DailyLogRecord[],
  stepGoal: number,
  referenceDateKey: string
): number {
  const map = new Map<string, DailyLogRecord>();
  for (const log of dailyLogs) {
    map.set(log.dateKey, log);
  }

  let streak = 0;
  const ref = new Date(`${referenceDateKey}T12:00:00`);
  for (let offset = 0; offset < 90; offset++) {
    const d = new Date(ref);
    d.setDate(ref.getDate() - offset);
    const key = getLocalDateKey(d);
    const entry = map.get(key);
    if (entry && entry.steps >= stepGoal) {
      streak += 1;
    } else if (offset === 0) {
      // Today may still be in progress; check yesterday before breaking
      continue;
    } else {
      break;
    }
  }
  return streak;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function sanitizeWorkoutForCloud(workout: WorkoutRecord, ownerId: string) {
  const safeId = BLUEPRINT_LIMITS.idRegex.test(workout.id)
    ? workout.id.slice(0, BLUEPRINT_LIMITS.idMaxLength)
    : `wk_${Date.now()}`;
  const safeTitle = (workout.title.trim() || 'Outdoor Session').slice(0, BLUEPRINT_LIMITS.titleMaxLength);
  return {
    id: safeId,
    ownerId,
    title: safeTitle,
    activityType: workout.activityType,
    startedAtIso: workout.startedAtIso.slice(0, 40),
    durationSec: clamp(Math.round(workout.durationSec), 0, BLUEPRINT_LIMITS.maxDurationSec),
    distanceMeters: clamp(Math.round(workout.distanceMeters * 10) / 10, 0, BLUEPRINT_LIMITS.maxDistanceMeters),
    steps: clamp(Math.round(workout.steps), 0, BLUEPRINT_LIMITS.maxSteps),
    calories: clamp(Math.round(workout.calories), 0, BLUEPRINT_LIMITS.maxCalories),
    avgPaceSecPerKm: clamp(Math.round(workout.avgPaceSecPerKm), 0, 10000),
    elevationGainM: clamp(Math.round(workout.elevationGainM), 0, 20000),
    avgHeartRate: clamp(Math.round(workout.avgHeartRate), 0, 250),
    waypointCount: clamp(Math.round(workout.waypointCount), 0, 50000),
    routePolyline: (workout.routePolyline || encodeCompactPolyline(workout.waypoints)).slice(
      0,
      BLUEPRINT_LIMITS.polylineMaxLength
    ),
    status: 'completed' as const,
  };
}
