import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompletedWorkoutRecord,
  createInitialWorkoutState,
  reconcileWorkoutCollections,
  workoutReducer,
} from './workoutStateMachine';
import type { WorkoutRecord } from './types';

test('workoutReducer transitions cleanly through idle -> active -> paused -> active -> completed', () => {
  let state = createInitialWorkoutState('run');
  assert.equal(state.phase, 'idle');

  state = workoutReducer(state, { type: 'START', id: 'wk_1', startedAtIso: '2026-12-15T06:00:00.000Z' });
  assert.equal(state.phase, 'active');

  state = workoutReducer(state, { type: 'TICK', weightKg: 70 });
  state = workoutReducer(state, {
    type: 'ADD_WAYPOINT',
    waypoint: { lat: 37.7749, lng: -122.4194, altitudeM: 10, accuracyM: 5, timestampMs: 1000 },
    weightKg: 70,
  });
  state = workoutReducer(state, {
    type: 'ADD_WAYPOINT',
    waypoint: { lat: 37.7759, lng: -122.4194, altitudeM: 15, accuracyM: 5, timestampMs: 2000 },
    weightKg: 70,
  });
  state = workoutReducer(state, { type: 'ADD_STEPS', count: 140 });
  state = workoutReducer(state, { type: 'RECORD_LAP' });
  assert.equal(state.laps.length, 1);
  assert.ok(state.distanceMeters > 100);
  assert.equal(state.steps, 140);

  state = workoutReducer(state, { type: 'PAUSE' });
  assert.equal(state.phase, 'paused');

  // Tick while paused should not advance elapsedSec
  state = workoutReducer(state, { type: 'TICK', weightKg: 70 });
  assert.equal(state.elapsedSec, 1);

  state = workoutReducer(state, { type: 'RESUME' });
  assert.equal(state.phase, 'active');

  state = workoutReducer(state, { type: 'FINISH' });
  assert.equal(state.phase, 'completed');

  const record = buildCompletedWorkoutRecord(state, 'local', '2026-12-15T06:10:00.000Z');
  assert.equal(record.syncStatus, 'local_only');
  assert.equal(record.laps.length, 1);
});

test('reconcileWorkoutCollections merges local high-res telemetry with cloud records', () => {
  const local: WorkoutRecord[] = [
    {
      id: 'wk_1',
      ownerId: 'u1',
      title: 'Local Renamed Run',
      activityType: 'run',
      startedAtIso: '2026-12-15T06:00:00.000Z',
      durationSec: 1200,
      distanceMeters: 3000,
      steps: 3800,
      calories: 240,
      avgPaceSecPerKm: 400,
      elevationGainM: 25,
      avgHeartRate: 148,
      waypointCount: 2,
      waypoints: [
        { lat: 37.77, lng: -122.41, timestampMs: 1 },
        { lat: 37.78, lng: -122.41, timestampMs: 2 },
      ],
      laps: [{ lapNumber: 1, distanceMeters: 1000, durationSec: 400, paceSecPerKm: 400 }],
      routePolyline: '37.77000,-122.41000;37.78000,-122.41000',
      status: 'completed',
      syncStatus: 'pending_sync',
      updatedAtIso: '2026-12-15T06:30:00.000Z',
    },
  ];
  const cloud: WorkoutRecord[] = [
    {
      ...local[0],
      title: 'Morning Run',
      waypoints: [],
      laps: [],
      syncStatus: 'synced',
      updatedAtIso: '2026-12-15T06:25:00.000Z',
    },
    {
      ...local[0],
      id: 'wk_2',
      title: 'Cloud Only Walk',
      activityType: 'walk',
      startedAtIso: '2026-12-14T18:00:00.000Z',
      waypoints: [],
      laps: [],
      syncStatus: 'synced',
      updatedAtIso: '2026-12-14T18:30:00.000Z',
    },
  ];

  const merged = reconcileWorkoutCollections(local, cloud);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'wk_1');
  assert.equal(merged[0].title, 'Local Renamed Run');
  assert.equal(merged[0].waypoints.length, 2);
  assert.equal(merged[1].id, 'wk_2');
});
