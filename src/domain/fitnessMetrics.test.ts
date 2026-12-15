import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePaceSecPerKm,
  calculateStreakDays,
  computeElevationGainMeters,
  computeTotalDistanceMeters,
  decodeCompactPolyline,
  detectStepPeak,
  encodeCompactPolyline,
  estimateCaloriesBurned,
  formatDuration,
  formatPace,
  haversineDistanceMeters,
  sanitizeWorkoutForCloud,
} from './fitnessMetrics';
import type { DailyLogRecord, GeoWaypoint, WorkoutRecord } from './types';

test('haversineDistanceMeters computes accurate distance between coordinates', () => {
  const sf1 = { lat: 37.7749, lng: -122.4194 };
  const sf2 = { lat: 37.7849, lng: -122.4194 };
  const dist = haversineDistanceMeters(sf1, sf2);
  assert.ok(dist > 1100 && dist < 1120, `Expected ~1112m, got ${dist}`);
});

test('computeTotalDistanceMeters filters noisy low-accuracy GPS points', () => {
  const points: GeoWaypoint[] = [
    { lat: 37.7749, lng: -122.4194, accuracyM: 5, timestampMs: 1000 },
    { lat: 37.9, lng: -122.9, accuracyM: 120, timestampMs: 2000 }, // low accuracy ignored
    { lat: 37.7759, lng: -122.4194, accuracyM: 6, timestampMs: 3000 },
  ];
  const total = computeTotalDistanceMeters(points);
  assert.ok(total > 105 && total < 118, `Expected ~111m, got ${total}`);
});

test('computeElevationGainMeters ignores jitter below 1.5m threshold', () => {
  const points: GeoWaypoint[] = [
    { lat: 0, lng: 0, altitudeM: 10, timestampMs: 1 },
    { lat: 0, lng: 0, altitudeM: 11.1, timestampMs: 2 },
    { lat: 0, lng: 0, altitudeM: 14.2, timestampMs: 3 },
    { lat: 0, lng: 0, altitudeM: 12.0, timestampMs: 4 },
    { lat: 0, lng: 0, altitudeM: 16.5, timestampMs: 5 },
  ];
  const gain = computeElevationGainMeters(points);
  assert.equal(gain, 9);
});

test('calculatePaceSecPerKm and formatPace format km and mi correctly', () => {
  const pace = calculatePaceSecPerKm(5000, 1500);
  assert.equal(pace, 300);
  assert.equal(formatPace(pace, 'km'), '5:00 /km');
  assert.equal(formatDuration(3665), '1:01:05');
});

test('estimateCaloriesBurned scales with activity MET, weight, and duration', () => {
  const runKcal = estimateCaloriesBurned('run', 1800, 70, 5500);
  const walkKcal = estimateCaloriesBurned('walk', 1800, 70, 2500);
  assert.ok(runKcal > walkKcal);
  assert.ok(runKcal > 300 && runKcal < 450);
});

test('detectStepPeak enforces amplitude threshold and debounce interval', () => {
  assert.equal(detectStepPeak(9.8, 12.2, 0, 500), true);
  assert.equal(detectStepPeak(9.8, 12.2, 400, 500), false); // too soon
  assert.equal(detectStepPeak(12.0, 12.5, 0, 500), false); // already above threshold
});

test('encodeCompactPolyline and decodeCompactPolyline round-trip coordinates', () => {
  const pts: GeoWaypoint[] = [
    { lat: 37.77491, lng: -122.41941, timestampMs: 1 },
    { lat: 37.77551, lng: -122.41881, timestampMs: 2 },
    { lat: 37.77611, lng: -122.41821, timestampMs: 3 },
  ];
  const encoded = encodeCompactPolyline(pts, 10);
  const decoded = decodeCompactPolyline(encoded);
  assert.equal(decoded.length, 3);
  assert.equal(decoded[0].lat, 37.77491);
  assert.equal(decoded[2].lng, -122.41821);
});

test('calculateStreakDays counts consecutive days meeting step goal', () => {
  const logs: DailyLogRecord[] = [
    { dateKey: '2026-12-15', ownerId: 'local', steps: 4200, calories: 200, activeMinutes: 25, waterMl: 1000, syncStatus: 'local_only', updatedAtIso: '' },
    { dateKey: '2026-12-14', ownerId: 'local', steps: 8500, calories: 400, activeMinutes: 45, waterMl: 2000, syncStatus: 'local_only', updatedAtIso: '' },
    { dateKey: '2026-12-13', ownerId: 'local', steps: 9100, calories: 450, activeMinutes: 50, waterMl: 2200, syncStatus: 'local_only', updatedAtIso: '' },
    { dateKey: '2026-12-12', ownerId: 'local', steps: 3000, calories: 150, activeMinutes: 15, waterMl: 1000, syncStatus: 'local_only', updatedAtIso: '' },
  ];
  assert.equal(calculateStreakDays(logs, 8000, '2026-12-15'), 2);
});

test('sanitizeWorkoutForCloud enforces blueprint bounds and ownerId', () => {
  const oversized: WorkoutRecord = {
    id: 'bad id with spaces!!!',
    ownerId: 'local',
    title: 'A'.repeat(200),
    activityType: 'run',
    startedAtIso: '2026-12-15T06:00:00.000Z',
    durationSec: 999999,
    distanceMeters: -50,
    steps: 500000,
    calories: 1200,
    avgPaceSecPerKm: 300,
    elevationGainM: 120,
    avgHeartRate: 300,
    waypointCount: 2,
    waypoints: [],
    laps: [],
    routePolyline: 'x'.repeat(5000),
    status: 'completed',
    syncStatus: 'local_only',
    updatedAtIso: '2026-12-15T06:30:00.000Z',
  };
  const clean = sanitizeWorkoutForCloud(oversized, 'user_123');
  assert.equal(clean.ownerId, 'user_123');
  assert.ok(/^[a-zA-Z0-9_-]+$/.test(clean.id));
  assert.equal(clean.title.length, 100);
  assert.equal(clean.durationSec, 86400);
  assert.equal(clean.distanceMeters, 0);
  assert.equal(clean.steps, 300000);
  assert.equal(clean.avgHeartRate, 250);
  assert.equal(clean.routePolyline.length, 4000);
});
