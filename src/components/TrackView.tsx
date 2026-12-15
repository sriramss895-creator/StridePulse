import React, { useEffect, useReducer, useRef, useState } from 'react';
import {
  Activity,
  Bluetooth,
  Flag,
  Footprints,
  Lock,
  MapPin,
  Pause,
  Play,
  Square,
  Vibrate,
} from 'lucide-react';
import {
  detectStepPeak,
  formatDistance,
  formatDuration,
  formatPace,
} from '../domain/fitnessMetrics';
import type { ActivityType, GeoWaypoint, HardwareCapabilities, UserGoalProfile } from '../domain/types';
import {
  buildCompletedWorkoutRecord,
  createInitialWorkoutState,
  workoutReducer,
} from '../domain/workoutStateMachine';
import {
  connectHeartRateMonitor,
  releaseScreenWakeLock,
  requestMotionPermissionIfNeeded,
  requestScreenWakeLock,
  triggerHapticFeedback,
  type BluetoothHeartRateConnection,
} from '../services/hardwareSensors';
import { RouteTrailCanvas } from './RouteTrailCanvas';

interface TrackViewProps {
  profile: UserGoalProfile;
  capabilities: HardwareCapabilities;
  initialActivity?: ActivityType;
  onSaveCompletedWorkout: (workout: ReturnType<typeof buildCompletedWorkoutRecord>) => Promise<void>;
}

const ACTIVITIES: Array<{ id: ActivityType; label: string }> = [
  { id: 'run', label: 'Run' },
  { id: 'walk', label: 'Walk' },
  { id: 'trail', label: 'Trail' },
  { id: 'cycle', label: 'Cycle' },
];

export const TrackView: React.FC<TrackViewProps> = ({
  profile,
  capabilities,
  initialActivity = 'run',
  onSaveCompletedWorkout,
}) => {
  const [state, dispatch] = useReducer(workoutReducer, initialActivity, createInitialWorkoutState);
  const [simulateGps, setSimulateGps] = useState(false);
  const [simulateStride, setSimulateStride] = useState(false);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'watching' | 'error'>('idle');
  const [gpsMessage, setGpsMessage] = useState('Ready to lock GPS signal');
  const [motionSamples, setMotionSamples] = useState<number[]>(() => Array(24).fill(9.8));
  const [bleDeviceName, setBleDeviceName] = useState<string | null>(null);
  const [bleError, setBleError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const bleConnRef = useRef<BluetoothHeartRateConnection | null>(null);
  const lastStepTimeRef = useRef<number>(0);
  const prevMagnitudeRef = useRef<number>(9.8);
  const simStepRef = useRef<number>(0);

  // 1-second active timer tick
  useEffect(() => {
    if (state.phase !== 'active') return;
    const id = window.setInterval(() => {
      dispatch({ type: 'TICK', weightKg: profile.weightKg });
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.phase, profile.weightKg]);

  // Real Geolocation API watcher
  useEffect(() => {
    if (state.phase !== 'active' || simulateGps) {
      if (state.phase !== 'active') setGpsStatus('idle');
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsStatus('error');
      setGpsMessage('Geolocation unavailable on this device — use Simulate GPS');
      return;
    }

    setGpsStatus('watching');
    setGpsMessage('Listening to device GPS');

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsStatus('watching');
        setGpsMessage(`GPS locked (±${Math.round(pos.coords.accuracy)} m)`);
        dispatch({
          type: 'ADD_WAYPOINT',
          waypoint: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            altitudeM: pos.coords.altitude,
            accuracyM: pos.coords.accuracy,
            timestampMs: pos.timestamp,
          },
          weightKg: profile.weightKg,
        });
      },
      (err) => {
        setGpsStatus('error');
        setGpsMessage(err.message || 'GPS permission denied — use Simulate GPS');
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [state.phase, simulateGps, profile.weightKg]);

  // Simulated GPS route progression when user enables simulation for indoor/desktop testing
  useEffect(() => {
    if (state.phase !== 'active' || !simulateGps) return;
    setGpsStatus('watching');
    setGpsMessage('Simulated GPS route active');

    const emitSimPoint = () => {
      const idx = simStepRef.current++;
      const angle = idx * 0.24;
      const wp: GeoWaypoint = {
        lat: 37.8065 + Math.sin(angle) * 0.0022,
        lng: -122.4425 + Math.cos(angle) * 0.0032,
        altitudeM: 12 + Math.round(Math.sin(angle * 2) * 8),
        accuracyM: 4,
        timestampMs: Date.now(),
      };
      dispatch({ type: 'ADD_WAYPOINT', waypoint: wp, weightKg: profile.weightKg });
    };

    emitSimPoint();
    const id = window.setInterval(emitSimPoint, 2000);
    return () => window.clearInterval(id);
  }, [state.phase, simulateGps, profile.weightKg]);

  // Real DeviceMotion Accelerometer peak detector
  useEffect(() => {
    if (state.phase !== 'active' || simulateStride) return;
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;
      const x = acc.x ?? 0;
      const y = acc.y ?? 0;
      const z = acc.z ?? 0;
      const mag = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();

      setMotionSamples((prev) => [...prev.slice(-23), Math.min(20, Math.max(4, mag))]);

      if (detectStepPeak(prevMagnitudeRef.current, mag, lastStepTimeRef.current, now)) {
        lastStepTimeRef.current = now;
        dispatch({ type: 'ADD_STEPS', count: 1 });
      }
      prevMagnitudeRef.current = mag;
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [state.phase, simulateStride]);

  // Simulated stride accelerometer waveform when user toggles Simulate Stride
  useEffect(() => {
    if (state.phase !== 'active' || !simulateStride) return;
    let tick = 0;
    const id = window.setInterval(() => {
      tick += 1;
      const mag = tick % 2 === 0 ? 13.4 : 8.9;
      const now = Date.now();
      setMotionSamples((prev) => [...prev.slice(-23), mag]);
      if (detectStepPeak(prevMagnitudeRef.current, mag, lastStepTimeRef.current, now, 11.6, 200)) {
        lastStepTimeRef.current = now;
        dispatch({ type: 'ADD_STEPS', count: 2 });
      }
      prevMagnitudeRef.current = mag;
    }, 450);
    return () => window.clearInterval(id);
  }, [state.phase, simulateStride]);

  // Release wake lock on unmount
  useEffect(() => {
    return () => {
      void releaseScreenWakeLock(wakeLockRef.current);
      bleConnRef.current?.disconnect();
    };
  }, []);

  const handleToggleWakeLock = async () => {
    if (wakeLockActive) {
      await releaseScreenWakeLock(wakeLockRef.current);
      wakeLockRef.current = null;
      setWakeLockActive(false);
    } else {
      const sentinel = await requestScreenWakeLock();
      if (sentinel) {
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
      }
    }
  };

  const handleStart = async () => {
    setSavedNotice(null);
    await requestMotionPermissionIfNeeded();
    if (hapticsEnabled) triggerHapticFeedback([35, 30, 35]);
    if (!wakeLockRef.current && capabilities.wakeLock === 'available') {
      const sentinel = await requestScreenWakeLock();
      if (sentinel) {
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
      }
    }
    simStepRef.current = 0;
    dispatch({
      type: 'START',
      id: `wk_${Date.now()}`,
      startedAtIso: new Date().toISOString(),
    });
  };

  const handlePauseOrResume = () => {
    if (hapticsEnabled) triggerHapticFeedback(40);
    if (state.phase === 'active') {
      dispatch({ type: 'PAUSE' });
    } else if (state.phase === 'paused') {
      dispatch({ type: 'RESUME' });
    }
  };

  const handleLap = () => {
    if (hapticsEnabled) triggerHapticFeedback([25, 25, 25]);
    dispatch({ type: 'RECORD_LAP' });
  };

  const handleManualStride = () => {
    const now = Date.now();
    setMotionSamples((prev) => [...prev.slice(-22), 14.1, 9.2]);
    if (state.phase === 'active') {
      lastStepTimeRef.current = now;
      dispatch({ type: 'ADD_STEPS', count: 2 });
    }
    if (hapticsEnabled) triggerHapticFeedback(18);
  };

  const handleConnectBle = async () => {
    setBleError(null);
    try {
      const conn = await connectHeartRateMonitor(
        (bpm) => dispatch({ type: 'ADD_HEART_RATE', bpm }),
        () => setBleDeviceName(null)
      );
      bleConnRef.current = conn;
      setBleDeviceName(conn.deviceName);
    } catch (err) {
      setBleError(err instanceof Error ? err.message : 'Bluetooth pairing cancelled.');
    }
  };

  const handleFinishAndSave = async () => {
    setSaving(true);
    try {
      dispatch({ type: 'FINISH' });
      const completed = buildCompletedWorkoutRecord(
        { ...state, phase: 'completed' },
        profile.uid,
        new Date().toISOString()
      );
      await onSaveCompletedWorkout(completed);
      if (hapticsEnabled) triggerHapticFeedback([40, 40, 80]);
      await releaseScreenWakeLock(wakeLockRef.current);
      wakeLockRef.current = null;
      setWakeLockActive(false);
      setSimulateGps(false);
      setSimulateStride(false);
      dispatch({ type: 'RESET' });
      setSavedNotice(`Saved "${completed.title}" to local database`);
    } finally {
      setSaving(false);
    }
  };

  const latestBpm =
    state.heartRateSamples.length > 0
      ? state.heartRateSamples[state.heartRateSamples.length - 1]
      : null;

  return (
    <div className="space-y-6">
      {savedNotice && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/60 px-4 py-3 text-sm font-medium text-emerald-900 dark:text-emerald-200"
        >
          {savedNotice}
        </div>
      )}

      {/* Activity Type & Title Configuration */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto">
            {ACTIVITIES.map((act) => {
              const selected = state.activityType === act.id;
              return (
                <button
                  key={act.id}
                  type="button"
                  disabled={state.phase !== 'idle'}
                  onClick={() => dispatch({ type: 'SET_ACTIVITY', activityType: act.id })}
                  className={`min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-50'
                  }`}
                >
                  {act.label}
                </button>
              );
            })}
          </div>

          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Session state: {state.phase.toUpperCase()}
          </span>
        </div>

        <div>
          <label htmlFor="workout-title-input" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Session Title
          </label>
          <input
            id="workout-title-input"
            type="text"
            maxLength={100}
            value={state.title}
            onChange={(e) => dispatch({ type: 'SET_TITLE', title: e.target.value })}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-600"
          />
        </div>
      </section>

      {/* Primary Telemetry Readout & Route Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Elapsed Time</p>
              <p
                data-testid="live-timer"
                className="text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-100 mt-1"
              >
                {formatDuration(state.elapsedSec)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg Pace</p>
              <p className="text-xl font-semibold font-mono tabular-nums text-orange-600 mt-1">
                {formatPace(state.avgPaceSecPerKm, profile.preferredUnit)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Distance</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {formatDistance(state.distanceMeters, profile.preferredUnit)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Steps</p>
              <p
                data-testid="live-steps"
                className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5"
              >
                {state.steps.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Calories</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {state.calories} kcal
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {latestBpm ? 'Heart Rate' : 'Elev Gain'}
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {latestBpm ? `${latestBpm} bpm` : `${state.elevationGainM} m`}
              </p>
            </div>
          </div>

          {/* Primary Workout Controls (Ergonomic Thumb Zone) */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {state.phase === 'idle' ? (
              <button
                type="button"
                onClick={handleStart}
                className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white hover:bg-orange-700 active:scale-[0.98] transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Workout</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handlePauseOrResume}
                  className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors"
                >
                  {state.phase === 'active' ? (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>Resume</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleLap}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Flag className="w-4 h-4" />
                  <span>Lap</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleFinishAndSave}
                  className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>{saving ? 'Saving...' : 'Finish & Save'}</span>
                </button>
              </>
            )}
          </div>
        </section>

        {/* Live GPS Route & Accelerometer Waveform */}
        <section className="lg:col-span-6 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <MapPin className="w-4 h-4 text-orange-600" />
                <span>GPS Route Trail</span>
              </div>
              <button
                type="button"
                aria-pressed={simulateGps}
                onClick={() => setSimulateGps((v) => !v)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                  simulateGps
                    ? 'bg-orange-600 border-orange-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {simulateGps ? 'Simulated GPS: On' : 'Simulate GPS'}
              </button>
            </div>
            <RouteTrailCanvas waypoints={state.waypoints} heightClass="h-44" />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {gpsStatus === 'error' ? `Fallback available · ${gpsMessage}` : gpsMessage}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Activity className="w-4 h-4 text-orange-600" />
                <span>Accelerometer Step Detector</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleManualStride}
                  className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  +2 Strides
                </button>
                <button
                  type="button"
                  aria-pressed={simulateStride}
                  onClick={() => setSimulateStride((v) => !v)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    simulateStride
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {simulateStride ? 'Auto Stride: On' : 'Auto Stride'}
                </button>
              </div>
            </div>

            <div className="h-14 flex items-end gap-1 pt-2" aria-label="Accelerometer magnitude waveform">
              {motionSamples.map((val, idx) => {
                const heightPct = Math.min(100, Math.max(15, ((val - 6) / 14) * 100));
                const isPeak = val >= 11.6;
                return (
                  <div
                    key={idx}
                    className={`flex-1 rounded-sm transition-all duration-150 ${
                      isPeak ? 'bg-orange-600' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hardware motion status: {capabilities.accelerometer} · Peak threshold 11.6 m/s²
            </p>
          </div>
        </section>
      </div>

      {/* Hardware Controls & Splits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Hardware Integrations
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleToggleWakeLock}
              aria-pressed={wakeLockActive}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                wakeLockActive
                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{wakeLockActive ? 'Wake Lock: On' : 'Wake Lock'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setHapticsEnabled((v) => !v);
                triggerHapticFeedback(25);
              }}
              aria-pressed={hapticsEnabled}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                hapticsEnabled
                  ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Vibrate className="w-3.5 h-3.5" />
              <span>{hapticsEnabled ? 'Haptics: On' : 'Haptics: Off'}</span>
            </button>

            <button
              type="button"
              onClick={handleConnectBle}
              className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Bluetooth className="w-3.5 h-3.5 text-sky-600" />
              <span className="truncate">{bleDeviceName || 'Pair BLE HR'}</span>
            </button>
          </div>
          {bleError && (
            <p className="text-xs text-amber-700 dark:text-amber-400">{bleError}</p>
          )}
        </section>

        <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recorded Splits
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {state.laps.length} laps
            </span>
          </div>
          {state.laps.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-2">
              <Footprints className="w-4 h-4" />
              <span>Tap Lap during an active workout to record split intervals.</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.laps.map((lap) => (
                <div
                  key={lap.lapNumber}
                  className="py-2 flex items-center justify-between text-xs font-mono tabular-nums"
                >
                  <span className="text-slate-600 dark:text-slate-400">Lap {lap.lapNumber}</span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {formatDistance(lap.distanceMeters, profile.preferredUnit)}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {formatDuration(lap.durationSec)}
                  </span>
                  <span className="text-orange-600 font-medium">
                    {formatPace(lap.paceSecPerKm, profile.preferredUnit)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
