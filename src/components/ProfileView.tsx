import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  Cpu,
  Database,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Vibrate,
} from 'lucide-react';
import type { HardwareCapabilities, UserGoalProfile } from '../domain/types';
import { triggerHapticFeedback } from '../services/hardwareSensors';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  user: User | null;
  profile: UserGoalProfile;
  capabilities: HardwareCapabilities;
  pendingSyncCount: number;
  localWorkoutCount: number;
  isSyncing: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onSaveProfile: (updated: UserGoalProfile) => Promise<void>;
  onResetLocalData: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  profile,
  capabilities,
  pendingSyncCount,
  localWorkoutCount,
  isSyncing,
  isDark,
  onToggleTheme,
  onSignIn,
  onSignOut,
  onSyncNow,
  onSaveProfile,
  onResetLocalData,
}) => {
  const [formState, setFormState] = useState<UserGoalProfile>(profile);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [hapticNotice, setHapticNotice] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);
    if (!formState.displayName.trim()) {
      setSaveMessage('Display name is required.');
      return;
    }
    await onSaveProfile({
      ...formState,
      displayName: formState.displayName.trim().slice(0, 80),
      updatedAtIso: new Date().toISOString(),
    });
    setSaveMessage('Goals and profile saved.');
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await onSignIn();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to complete Google sign-in.');
    }
  };

  const handleTestHaptics = () => {
    const fired = triggerHapticFeedback([35, 30, 35]);
    setHapticNotice(
      fired
        ? 'Vibration pulse dispatched via navigator.vibrate()'
        : 'Browser does not expose hardware vibration motor'
    );
  };

  const sensorRows = [
    { label: 'Geolocation GPS', api: 'navigator.geolocation', status: capabilities.geolocation },
    { label: 'Accelerometer', api: 'window.DeviceMotionEvent', status: capabilities.accelerometer },
    { label: 'Haptic Motor', api: 'navigator.vibrate', status: capabilities.vibration },
    { label: 'Screen Wake Lock', api: 'navigator.wakeLock', status: capabilities.wakeLock },
    { label: 'Web Bluetooth HR', api: 'navigator.bluetooth', status: capabilities.bluetooth },
  ];

  return (
    <div className="space-y-6">
      {/* Cloud Account & Sync Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 shrink-0">
              {user?.photoURL && !avatarFailed ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Athlete avatar'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src="/src/assets/images/athlete_gear_avatar_1797340697442.jpg"
                  alt="Minimalist running gear"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {user ? 'Cloud Account Connected' : 'Local-First Mode'}
              </p>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                {user?.displayName || profile.displayName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user?.email || 'Sign in with Google to sync workouts across devices'}
              </p>
            </div>
          </div>

          {authError && (
            <p className="text-xs text-rose-700 dark:text-rose-400">{authError}</p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            {user ? (
              <>
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={onSyncNow}
                  className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60 transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Syncing...' : `Sync Now (${pendingSyncCount} pending)`}</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2.5 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google (Firebase Auth)</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              {user ? <Cloud className="w-3.5 h-3.5 text-emerald-600" /> : <CloudOff className="w-3.5 h-3.5" />}
              <span>{user ? 'Firestore sync active' : 'IndexedDB offline storage active'}</span>
            </span>
            <span className="font-mono tabular-nums">{localWorkoutCount} local records</span>
          </div>
        </section>

        {/* Appearance, PWA Install & Local Storage Controls */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-orange-600" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              App &amp; Local Database
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
            </button>
            <PWAInstallButton />
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All workouts, daily logs, and outbox sync queues persist locally in browser IndexedDB (`stridepulse_db_v1`) even when offline.
            </p>
            <button
              type="button"
              onClick={onResetLocalData}
              className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-rose-200 dark:border-rose-900 px-4 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors"
            >
              Reset Local IndexedDB Seed Data
            </button>
          </div>
        </section>
      </div>

      {/* Daily Goals Form & Hardware Capabilities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Daily Targets &amp; Biometrics
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="goal-name" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Display Name
                </label>
                <input
                  id="goal-name"
                  type="text"
                  maxLength={80}
                  required
                  value={formState.displayName}
                  onChange={(e) => setFormState({ ...formState, displayName: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="goal-unit" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Distance Unit
                </label>
                <select
                  id="goal-unit"
                  value={formState.preferredUnit}
                  onChange={(e) =>
                    setFormState({ ...formState, preferredUnit: e.target.value === 'mi' ? 'mi' : 'km' })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="km">Kilometers (km)</option>
                  <option value="mi">Miles (mi)</option>
                </select>
              </div>

              <div>
                <label htmlFor="goal-steps" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Daily Step Goal
                </label>
                <input
                  id="goal-steps"
                  type="number"
                  min={1000}
                  max={100000}
                  step={500}
                  required
                  value={formState.dailyStepGoal}
                  onChange={(e) => setFormState({ ...formState, dailyStepGoal: Number(e.target.value) })}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="goal-kcal" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Daily Calorie Goal (kcal)
                </label>
                <input
                  id="goal-kcal"
                  type="number"
                  min={100}
                  max={10000}
                  step={50}
                  required
                  value={formState.dailyCalorieGoal}
                  onChange={(e) => setFormState({ ...formState, dailyCalorieGoal: Number(e.target.value) })}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="goal-water" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Daily Hydration Goal (ml)
                </label>
                <input
                  id="goal-water"
                  type="number"
                  min={500}
                  max={10000}
                  step={250}
                  required
                  value={formState.dailyWaterMlGoal}
                  onChange={(e) => setFormState({ ...formState, dailyWaterMlGoal: Number(e.target.value) })}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="goal-weight" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Body Weight (kg)
                </label>
                <input
                  id="goal-weight"
                  type="number"
                  min={20}
                  max={300}
                  step={0.5}
                  required
                  value={formState.weightKg}
                  onChange={(e) => setFormState({ ...formState, weightKg: Number(e.target.value) })}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {saveMessage && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {saveMessage}
              </p>
            )}

            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition-colors"
            >
              Save Goals
            </button>
          </form>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-orange-600" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Hardware Sensor Diagnostics
              </h2>
            </div>
            <button
              type="button"
              onClick={handleTestHaptics}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Vibrate className="w-3.5 h-3.5" />
              <span>Test Pulse</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sensorRows.map((row) => (
              <div key={row.label} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {row.label}
                  </p>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{row.api}</p>
                </div>
                <span
                  className={`text-xs font-medium ${
                    row.status === 'available' || row.status === 'active'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : row.status === 'permission_needed'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {row.status === 'available'
                    ? 'Ready'
                    : row.status === 'permission_needed'
                    ? 'Prompt Needed'
                    : 'Unsupported'}
                </span>
              </div>
            ))}
          </div>

          {hapticNotice && (
            <p className="text-xs text-slate-600 dark:text-slate-400">{hapticNotice}</p>
          )}
        </section>
      </div>
    </div>
  );
};
