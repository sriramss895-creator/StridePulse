import {
  calculatePaceSecPerKm,
  computeElevationGainMeters,
  computeTotalDistanceMeters,
  encodeCompactPolyline,
  estimateCaloriesBurned,
} from './fitnessMetrics';
import type { ActivityType, GeoWaypoint, WorkoutLap, WorkoutRecord } from './types';

export type WorkoutPhase = 'idle' | 'active' | 'paused' | 'completed';

export interface ActiveWorkoutState {
  phase: WorkoutPhase;
  id: string;
  activityType: ActivityType;
  title: string;
  startedAtIso: string | null;
  elapsedSec: number;
  waypoints: GeoWaypoint[];
  steps: number;
  distanceMeters: number;
  elevationGainM: number;
  calories: number;
  avgPaceSecPerKm: number;
  heartRateSamples: number[];
  laps: WorkoutLap[];
  lastLapDistanceM: number;
  lastLapDurationSec: number;
}

export type WorkoutAction =
  | { type: 'SET_ACTIVITY'; activityType: ActivityType }
  | { type: 'SET_TITLE'; title: string }
  | { type: 'START'; id: string; startedAtIso: string }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'TICK'; weightKg: number }
  | { type: 'ADD_WAYPOINT'; waypoint: GeoWaypoint; weightKg: number }
  | { type: 'ADD_STEPS'; count: number }
  | { type: 'ADD_HEART_RATE'; bpm: number }
  | { type: 'RECORD_LAP' }
  | { type: 'FINISH' }
  | { type: 'RESET' };

const DEFAULT_TITLES: Record<ActivityType, string> = {
  run: 'Morning Tempo Run',
  walk: 'Brisk Recovery Walk',
  cycle: 'Coastal Road Ride',
  trail: 'Ridge Trail Climb',
};

export function createInitialWorkoutState(activityType: ActivityType = 'run'): ActiveWorkoutState {
  return {
    phase: 'idle',
    id: '',
    activityType,
    title: DEFAULT_TITLES[activityType],
    startedAtIso: null,
    elapsedSec: 0,
    waypoints: [],
    steps: 0,
    distanceMeters: 0,
    elevationGainM: 0,
    calories: 0,
    avgPaceSecPerKm: 0,
    heartRateSamples: [],
    laps: [],
    lastLapDistanceM: 0,
    lastLapDurationSec: 0,
  };
}

export function workoutReducer(state: ActiveWorkoutState, action: WorkoutAction): ActiveWorkoutState {
  switch (action.type) {
    case 'SET_ACTIVITY': {
      if (state.phase !== 'idle') return state;
      return {
        ...state,
        activityType: action.activityType,
        title: DEFAULT_TITLES[action.activityType],
      };
    }
    case 'SET_TITLE': {
      return {
        ...state,
        title: action.title.slice(0, 100),
      };
    }
    case 'START': {
      if (state.phase !== 'idle') return state;
      return {
        ...createInitialWorkoutState(state.activityType),
        phase: 'active',
        id: action.id,
        title: state.title || DEFAULT_TITLES[state.activityType],
        startedAtIso: action.startedAtIso,
      };
    }
    case 'PAUSE': {
      if (state.phase !== 'active') return state;
      return { ...state, phase: 'paused' };
    }
    case 'RESUME': {
      if (state.phase !== 'paused') return state;
      return { ...state, phase: 'active' };
    }
    case 'TICK': {
      if (state.phase !== 'active') return state;
      const elapsedSec = state.elapsedSec + 1;
      const avgPaceSecPerKm = calculatePaceSecPerKm(state.distanceMeters, elapsedSec);
      const calories = estimateCaloriesBurned(
        state.activityType,
        elapsedSec,
        action.weightKg,
        state.distanceMeters
      );
      return {
        ...state,
        elapsedSec,
        avgPaceSecPerKm,
        calories,
      };
    }
    case 'ADD_WAYPOINT': {
      if (state.phase !== 'active') return state;
      const waypoints = [...state.waypoints, action.waypoint];
      const distanceMeters = computeTotalDistanceMeters(waypoints);
      const elevationGainM = computeElevationGainMeters(waypoints);
      const avgPaceSecPerKm = calculatePaceSecPerKm(distanceMeters, state.elapsedSec);
      const calories = estimateCaloriesBurned(
        state.activityType,
        state.elapsedSec,
        action.weightKg,
        distanceMeters
      );
      return {
        ...state,
        waypoints,
        distanceMeters,
        elevationGainM,
        avgPaceSecPerKm,
        calories,
      };
    }
    case 'ADD_STEPS': {
      if (state.phase !== 'active' || action.count <= 0) return state;
      return {
        ...state,
        steps: state.steps + action.count,
      };
    }
    case 'ADD_HEART_RATE': {
      if (state.phase !== 'active' || action.bpm < 35 || action.bpm > 240) return state;
      return {
        ...state,
        heartRateSamples: [...state.heartRateSamples.slice(-119), Math.round(action.bpm)],
      };
    }
    case 'RECORD_LAP': {
      if (state.phase !== 'active' && state.phase !== 'paused') return state;
      const lapDist = Math.max(0, Math.round((state.distanceMeters - state.lastLapDistanceM) * 10) / 10);
      const lapDur = Math.max(1, state.elapsedSec - state.lastLapDurationSec);
      const lap: WorkoutLap = {
        lapNumber: state.laps.length + 1,
        distanceMeters: lapDist,
        durationSec: lapDur,
        paceSecPerKm: calculatePaceSecPerKm(lapDist, lapDur),
      };
      return {
        ...state,
        laps: [...state.laps, lap],
        lastLapDistanceM: state.distanceMeters,
        lastLapDurationSec: state.elapsedSec,
      };
    }
    case 'FINISH': {
      if (state.phase !== 'active' && state.phase !== 'paused') return state;
      return { ...state, phase: 'completed' };
    }
    case 'RESET': {
      return createInitialWorkoutState(state.activityType);
    }
    default:
      return state;
  }
}

export function buildCompletedWorkoutRecord(
  state: ActiveWorkoutState,
  ownerId: string,
  nowIso: string
): WorkoutRecord {
  const avgHeartRate =
    state.heartRateSamples.length > 0
      ? Math.round(
          state.heartRateSamples.reduce((sum, n) => sum + n, 0) / state.heartRateSamples.length
        )
      : 0;

  return {
    id: state.id || `wk_${Date.now()}`,
    ownerId,
    title: state.title.trim() || DEFAULT_TITLES[state.activityType],
    activityType: state.activityType,
    startedAtIso: state.startedAtIso || nowIso,
    durationSec: state.elapsedSec,
    distanceMeters: state.distanceMeters,
    steps: state.steps,
    calories: state.calories,
    avgPaceSecPerKm: state.avgPaceSecPerKm,
    elevationGainM: state.elevationGainM,
    avgHeartRate,
    waypointCount: state.waypoints.length,
    waypoints: state.waypoints,
    laps: state.laps,
    routePolyline: encodeCompactPolyline(state.waypoints),
    status: 'completed',
    syncStatus: ownerId === 'local' ? 'local_only' : 'pending_sync',
    updatedAtIso: nowIso,
  };
}

export function reconcileWorkoutCollections(
  localWorkouts: WorkoutRecord[],
  cloudWorkouts: WorkoutRecord[]
): WorkoutRecord[] {
  const merged = new Map<string, WorkoutRecord>();

  for (const cw of cloudWorkouts) {
    merged.set(cw.id, { ...cw, syncStatus: 'synced' });
  }

  for (const lw of localWorkouts) {
    const existing = merged.get(lw.id);
    if (!existing) {
      merged.set(lw.id, lw);
    } else {
      // Preserve full local GPS waypoints and laps if local has higher fidelity
      const localNewer = lw.updatedAtIso > existing.updatedAtIso;
      merged.set(lw.id, {
        ...(localNewer ? lw : existing),
        waypoints: lw.waypoints.length > 0 ? lw.waypoints : existing.waypoints,
        laps: lw.laps.length > 0 ? lw.laps : existing.laps,
        syncStatus: lw.syncStatus === 'pending_sync' && localNewer ? 'pending_sync' : 'synced',
      });
    }
  }

  return Array.from(merged.values()).sort((a, b) =>
    b.startedAtIso.localeCompare(a.startedAtIso)
  );
}
