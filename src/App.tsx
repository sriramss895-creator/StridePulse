import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  BookOpen,
  History,
  Home,
  Moon,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { getLocalDateKey } from './domain/fitnessMetrics';
import type {
  ActivityType,
  AppTab,
  DailyLogRecord,
  UserGoalProfile,
  WorkoutRecord,
} from './domain/types';
import { reconcileWorkoutCollections } from './domain/workoutStateMachine';
import { auth } from './firebase';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  deleteWorkoutFromCloud,
  ensureUserProfileInCloud,
  fetchCloudDailyLogs,
  fetchCloudWorkouts,
  flushPendingSyncToCloud,
  signInWithGoogle,
  signOutUser,
  syncDailyLogToCloud,
  syncWorkoutToCloud,
  updateProfileInCloud,
} from './services/cloudSync';
import { detectHardwareCapabilities } from './services/hardwareSensors';
import {
  DEFAULT_LOCAL_PROFILE,
  deleteWorkoutLocal,
  enqueueSync,
  exportAllLocalData,
  getAllDailyLogs,
  getAllWorkouts,
  getLocalProfile,
  resetLocalDatabase,
  saveLocalProfile,
  saveWorkoutLocal,
  seedInitialLocalDataIfEmpty,
  upsertDailyLogLocal,
} from './services/localDb';
import { BlueprintsView } from './components/BlueprintsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TodayView } from './components/TodayView';
import { TrackView } from './components/TrackView';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'today', label: 'Today', icon: Home },
  { id: 'track', label: 'Track', icon: Activity },
  { id: 'history', label: 'History', icon: History },
  { id: 'blueprints', label: 'Blueprints', icon: BookOpen },
  { id: 'profile', label: 'Profile', icon: UserIcon },
];

function AppShell() {
  const isOnline = useOnlineStatus();
  const capabilities = useMemo(() => detectHardwareCapabilities(), []);

  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab === 'track' || tab === 'history' || tab === 'blueprints' || tab === 'profile') {
        return tab;
      }
      if (params.get('autostart') === '1') {
        return 'track';
      }
    }
    return 'today';
  });

  const [quickActivity, setQuickActivity] = useState<ActivityType>('run');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dbReady, setDbReady] = useState(false);
  const [profile, setProfile] = useState<UserGoalProfile>(DEFAULT_LOCAL_PROFILE);
  const [workouts, setWorkouts] = useState<WorkoutRecord[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLogRecord[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => getLocalDateKey(new Date()));
  const [selectedWorkout, setSelectedWorkout] = useState<WorkoutRecord | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('stridepulse_theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('stridepulse_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('stridepulse_theme', 'light');
    }
  }, [isDark]);

  const loadLocalState = useCallback(async () => {
    await seedInitialLocalDataIfEmpty();
    const [loadedProfile, loadedWorkouts, loadedLogs] = await Promise.all([
      getLocalProfile(),
      getAllWorkouts(),
      getAllDailyLogs(),
    ]);
    setProfile(loadedProfile);
    setWorkouts(loadedWorkouts);
    setDailyLogs(loadedLogs);
    setDbReady(true);
  }, []);

  useEffect(() => {
    void loadLocalState();
  }, [loadLocalState]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const performCloudSync = useCallback(
    async (activeUser: User) => {
      if (!isOnline) return;
      setIsSyncing(true);
      setSyncError(null);
      try {
        const localProf = await getLocalProfile();
        const mergedProfile = await ensureUserProfileInCloud(activeUser, localProf);
        setProfile(mergedProfile);

        await flushPendingSyncToCloud(activeUser);

        const [localWorkouts, cloudWorkouts, localLogs, cloudLogs] = await Promise.all([
          getAllWorkouts(),
          fetchCloudWorkouts(activeUser.uid),
          getAllDailyLogs(),
          fetchCloudDailyLogs(activeUser.uid),
        ]);

        const reconciledWorkouts = reconcileWorkoutCollections(localWorkouts, cloudWorkouts);
        for (const w of reconciledWorkouts) {
          await saveWorkoutLocal(w);
        }
        setWorkouts(reconciledWorkouts);

        const logMap = new Map<string, DailyLogRecord>();
        for (const cl of cloudLogs) logMap.set(cl.dateKey, cl);
        for (const ll of localLogs) {
          const existing = logMap.get(ll.dateKey);
          if (!existing || ll.updatedAtIso > existing.updatedAtIso) {
            logMap.set(ll.dateKey, ll);
          }
        }
        const mergedLogs = Array.from(logMap.values()).sort((a, b) =>
          b.dateKey.localeCompare(a.dateKey)
        );
        for (const l of mergedLogs) {
          await upsertDailyLogLocal(l);
        }
        setDailyLogs(mergedLogs);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Cloud sync failed.');
      } finally {
        setIsSyncing(false);
      }
    },
    [isOnline]
  );

  useEffect(() => {
    if (authReady && dbReady && user && isOnline) {
      void performCloudSync(user);
    }
  }, [authReady, dbReady, user, isOnline, performCloudSync]);

  const handleLogWater = async (deltaMl: number) => {
    const existing = dailyLogs.find((l) => l.dateKey === selectedDateKey) || {
      dateKey: selectedDateKey,
      ownerId: user?.uid || 'local',
      steps: 0,
      calories: 0,
      activeMinutes: 0,
      waterMl: 0,
      syncStatus: 'local_only' as const,
      updatedAtIso: new Date().toISOString(),
    };

    const nextLog: DailyLogRecord = {
      ...existing,
      ownerId: user?.uid || 'local',
      waterMl: Math.min(20000, Math.max(0, existing.waterMl + deltaMl)),
      syncStatus: user ? 'pending_sync' : 'local_only',
      updatedAtIso: new Date().toISOString(),
    };

    await upsertDailyLogLocal(nextLog);
    setDailyLogs((prev) => {
      const rest = prev.filter((l) => l.dateKey !== selectedDateKey);
      return [nextLog, ...rest].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    });

    if (user && isOnline) {
      try {
        await ensureUserProfileInCloud(user, profile);
        const synced = await syncDailyLogToCloud(user.uid, nextLog);
        setDailyLogs((prev) =>
          prev.map((l) => (l.dateKey === synced.dateKey ? synced : l))
        );
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Sync queued locally');
      }
    }
  };

  const handleSaveCompletedWorkout = async (workout: WorkoutRecord) => {
    const ownerId = user?.uid || 'local';
    const localRecord: WorkoutRecord = {
      ...workout,
      ownerId,
      syncStatus: user ? 'pending_sync' : 'local_only',
    };

    await saveWorkoutLocal(localRecord);
    setWorkouts((prev) => [localRecord, ...prev]);

    const dateKey = getLocalDateKey(new Date(localRecord.startedAtIso));
    const currentDay = dailyLogs.find((l) => l.dateKey === dateKey) || {
      dateKey,
      ownerId,
      steps: 0,
      calories: 0,
      activeMinutes: 0,
      waterMl: 0,
      syncStatus: 'local_only' as const,
      updatedAtIso: new Date().toISOString(),
    };

    const updatedDay: DailyLogRecord = {
      ...currentDay,
      ownerId,
      steps: currentDay.steps + localRecord.steps,
      calories: currentDay.calories + localRecord.calories,
      activeMinutes: currentDay.activeMinutes + Math.max(1, Math.round(localRecord.durationSec / 60)),
      syncStatus: user ? 'pending_sync' : 'local_only',
      updatedAtIso: new Date().toISOString(),
    };

    await upsertDailyLogLocal(updatedDay);
    setDailyLogs((prev) => {
      const rest = prev.filter((l) => l.dateKey !== dateKey);
      return [updatedDay, ...rest].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    });

    if (user && isOnline) {
      try {
        await ensureUserProfileInCloud(user, profile);
        const [syncedWorkout, syncedLog] = await Promise.all([
          syncWorkoutToCloud(user.uid, localRecord),
          syncDailyLogToCloud(user.uid, updatedDay),
        ]);
        setWorkouts((prev) => prev.map((w) => (w.id === syncedWorkout.id ? syncedWorkout : w)));
        setDailyLogs((prev) => prev.map((l) => (l.dateKey === syncedLog.dateKey ? syncedLog : l)));
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Saved locally; sync pending');
      }
    }
  };

  const handleRenameWorkout = async (workout: WorkoutRecord, newTitle: string) => {
    const updated: WorkoutRecord = {
      ...workout,
      title: newTitle,
      syncStatus: user ? 'pending_sync' : 'local_only',
      updatedAtIso: new Date().toISOString(),
    };
    await saveWorkoutLocal(updated);
    setWorkouts((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
    setSelectedWorkout(updated);

    if (user && isOnline) {
      try {
        const synced = await syncWorkoutToCloud(user.uid, updated);
        setWorkouts((prev) => prev.map((w) => (w.id === synced.id ? synced : w)));
        setSelectedWorkout(synced);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Renamed locally; sync pending');
      }
    }
  };

  const handleDeleteWorkout = async (workoutId: string) => {
    await deleteWorkoutLocal(workoutId);
    setWorkouts((prev) => prev.filter((w) => w.id !== workoutId));

    if (user) {
      if (isOnline) {
        try {
          await deleteWorkoutFromCloud(user.uid, workoutId);
        } catch {
          await enqueueSync({
            id: `del_${workoutId}`,
            entityType: 'workout',
            entityId: workoutId,
            operation: 'delete',
            enqueuedAtIso: new Date().toISOString(),
            attempts: 0,
          });
        }
      } else {
        await enqueueSync({
          id: `del_${workoutId}`,
          entityType: 'workout',
          entityId: workoutId,
          operation: 'delete',
          enqueuedAtIso: new Date().toISOString(),
          attempts: 0,
        });
      }
    }
  };

  const handleSaveProfile = async (updated: UserGoalProfile) => {
    const next: UserGoalProfile = {
      ...updated,
      uid: user?.uid || 'local',
    };
    await saveLocalProfile(next);
    setProfile(next);

    if (user && isOnline) {
      await ensureUserProfileInCloud(user, next);
      await updateProfileInCloud(user.uid, next);
    } else if (user) {
      await enqueueSync({
        id: `prof_${Date.now()}`,
        entityType: 'profile',
        entityId: user.uid,
        operation: 'upsert',
        enqueuedAtIso: new Date().toISOString(),
        attempts: 0,
      });
    }
  };

  const handleExportJson = async () => {
    const payload = await exportAllLocalData();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stridepulse-export-${getLocalDateKey(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleResetLocalData = async () => {
    await resetLocalDatabase();
    await loadLocalState();
  };

  const pendingSyncCount = workouts.filter((w) => w.syncStatus !== 'synced').length;

  const pageTitles: Record<AppTab, string> = {
    today: 'Today',
    track: 'Live Activity Tracker',
    history: 'Workout History',
    blueprints: 'System Blueprints',
    profile: 'Profile & Sensors',
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Navigation Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-6 justify-between">
        <div className="space-y-8">
          <div className="px-3">
            <a
              href="#today"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('today');
              }}
              className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap"
            >
              StridePulse
            </a>
          </div>

          <nav aria-label="Primary desktop navigation" className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 px-1">
          <PWAInstallButton compact />
          <p className="text-xs text-slate-500 dark:text-slate-400 px-2">
            {user ? `Signed in · ${user.displayName || 'Athlete'}` : 'Local IndexedDB mode'}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Compact Sticky Top App Bar (56px height) */}
        <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              StridePulse
            </span>
            <span className="hidden lg:inline font-display text-base font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              {pageTitles[activeTab]}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {!isOnline ? 'Offline' : user ? 'Cloud Synced' : 'Local DB'}
            </span>
            <button
              type="button"
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() => setIsDark((d) => !d)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {!isOnline && (
          <div
            role="status"
            className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-900 px-4 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 text-center"
          >
            Offline Mode — Workouts and goals are saved locally to IndexedDB.
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            className="bg-rose-50 dark:bg-rose-950/70 border-b border-rose-200 dark:border-rose-900 px-4 py-2 text-xs font-medium text-rose-800 dark:text-rose-200 flex items-center justify-between gap-4"
          >
            <span className="truncate">{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-10">
          {!dbReady ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading local activity database...
            </div>
          ) : (
            <>
              {activeTab === 'today' && (
                <TodayView
                  profile={profile}
                  dailyLogs={dailyLogs}
                  workouts={workouts}
                  selectedDateKey={selectedDateKey}
                  onSelectDateKey={setSelectedDateKey}
                  onLogWater={handleLogWater}
                  onStartQuickWorkout={(activity) => {
                    setQuickActivity(activity);
                    setActiveTab('track');
                  }}
                  onOpenWorkoutDetail={(w) => {
                    setSelectedWorkout(w);
                    setActiveTab('history');
                  }}
                  onNavigateHistory={() => setActiveTab('history')}
                />
              )}

              {activeTab === 'track' && (
                <TrackView
                  key={quickActivity}
                  profile={profile}
                  capabilities={capabilities}
                  initialActivity={quickActivity}
                  onSaveCompletedWorkout={handleSaveCompletedWorkout}
                />
              )}

              {activeTab === 'history' && (
                <HistoryView
                  profile={profile}
                  workouts={workouts}
                  selectedWorkout={selectedWorkout}
                  onSelectWorkout={setSelectedWorkout}
                  onRenameWorkout={handleRenameWorkout}
                  onDeleteWorkout={handleDeleteWorkout}
                  onExportJson={handleExportJson}
                />
              )}

              {activeTab === 'blueprints' && <BlueprintsView />}

              {activeTab === 'profile' && (
                <ProfileView
                  user={user}
                  profile={profile}
                  capabilities={capabilities}
                  pendingSyncCount={pendingSyncCount}
                  localWorkoutCount={workouts.length}
                  isSyncing={isSyncing}
                  isDark={isDark}
                  onToggleTheme={() => setIsDark((d) => !d)}
                  onSignIn={async () => {
                    const signedUser = await signInWithGoogle();
                    await performCloudSync(signedUser);
                  }}
                  onSignOut={signOutUser}
                  onSyncNow={async () => {
                    if (user) await performCloudSync(user);
                  }}
                  onSaveProfile={handleSaveProfile}
                  onResetLocalData={handleResetLocalData}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Fixed Mobile Bottom Tab Bar (64px height, <= 15% combined sticky cap) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center transition-colors ${
                active
                  ? 'text-orange-600 dark:text-orange-500'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight mt-1 whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
