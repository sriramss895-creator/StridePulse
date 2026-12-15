import React, { useMemo, useState } from 'react';
import { ChevronRight, Droplets, Flame, Footprints, Play, Plus, Minus } from 'lucide-react';
import {
  calculateStreakDays,
  formatDistance,
  formatDuration,
  getLocalDateKey,
} from '../domain/fitnessMetrics';
import type {
  ActivityType,
  DailyLogRecord,
  UserGoalProfile,
  WorkoutRecord,
} from '../domain/types';

interface TodayViewProps {
  profile: UserGoalProfile;
  dailyLogs: DailyLogRecord[];
  workouts: WorkoutRecord[];
  selectedDateKey: string;
  onSelectDateKey: (dateKey: string) => void;
  onLogWater: (deltaMl: number) => void;
  onStartQuickWorkout: (activity: ActivityType) => void;
  onOpenWorkoutDetail: (workout: WorkoutRecord) => void;
  onNavigateHistory: () => void;
}

const ProgressRing: React.FC<{
  percent: number;
  strokeColor: string;
  size?: number;
}> = ({ percent, strokeColor, size = 64 }) => {
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <svg width={size} height={size} className="-rotate-90 shrink-0" aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className="text-slate-200 dark:text-slate-800"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        className="transition-[stroke-dashoffset] duration-300"
      />
    </svg>
  );
};

export const TodayView: React.FC<TodayViewProps> = ({
  profile,
  dailyLogs,
  workouts,
  selectedDateKey,
  onSelectDateKey,
  onLogWater,
  onStartQuickWorkout,
  onOpenWorkoutDetail,
  onNavigateHistory,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [routeImgFailed, setRouteImgFailed] = useState(false);

  const weekDays = useMemo(() => {
    const today = new Date();
    const list: Array<{ dateKey: string; dayShort: string; dayNum: number }> = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      list.push({
        dateKey: getLocalDateKey(d),
        dayShort: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
        dayNum: d.getDate(),
      });
    }
    return list;
  }, []);

  const activeLog = useMemo<DailyLogRecord>(() => {
    return (
      dailyLogs.find((l) => l.dateKey === selectedDateKey) || {
        dateKey: selectedDateKey,
        ownerId: profile.uid,
        steps: 0,
        calories: 0,
        activeMinutes: 0,
        waterMl: 0,
        syncStatus: 'local_only',
        updatedAtIso: new Date().toISOString(),
      }
    );
  }, [dailyLogs, selectedDateKey, profile.uid]);

  const todayKey = getLocalDateKey(new Date());
  const streakDays = useMemo(
    () => calculateStreakDays(dailyLogs, profile.dailyStepGoal, todayKey),
    [dailyLogs, profile.dailyStepGoal, todayKey]
  );

  const stepPercent = Math.round((activeLog.steps / Math.max(1, profile.dailyStepGoal)) * 100);
  const caloriePercent = Math.round(
    (activeLog.calories / Math.max(1, profile.dailyCalorieGoal)) * 100
  );
  const waterPercent = Math.min(
    100,
    Math.round((activeLog.waterMl / Math.max(1, profile.dailyWaterMlGoal)) * 100)
  );

  const recentWorkouts = workouts.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Horizontal 7-Day Date Scroller */}
      <section aria-label="Daily calendar selector" className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {weekDays.map((day) => {
          const isSelected = day.dateKey === selectedDateKey;
          return (
            <button
              key={day.dateKey}
              type="button"
              onClick={() => onSelectDateKey(day.dateKey)}
              aria-pressed={isSelected}
              className={`min-h-[56px] flex flex-col items-center justify-center rounded-2xl px-1 py-2 text-xs font-medium transition-colors ${
                isSelected
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <span className="text-[11px] opacity-80">{day.dayShort}</span>
              <span className="mt-0.5 text-sm font-semibold tabular-nums">{day.dayNum}</span>
            </button>
          );
        })}
      </section>

      {/* Primary Hero Launch Card + Top Metric Pair on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 min-h-[260px] flex flex-col justify-end">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/hero_trail_runner_1797340696667.jpg"
              alt="Trail runner striding along a coastal ridge at sunrise"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-orange-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/60 to-slate-950/30" />

          <div className="relative z-10 p-6 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-orange-200">
                {selectedDateKey === todayKey ? 'Today' : selectedDateKey} · {streakDays} day goal streak
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
                Ready for your next outdoor session
              </h1>
              <p className="text-sm text-slate-200 max-w-lg">
                Track live GPS distance, accelerometer step cadence, and split pace offline with instant local persistence.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onStartQuickWorkout('run')}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Run</span>
              </button>
              <button
                type="button"
                onClick={() => onStartQuickWorkout('walk')}
                className="min-h-[48px] inline-flex items-center justify-center rounded-xl bg-white/15 backdrop-blur-md border border-white/25 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/25 transition-colors whitespace-nowrap shrink-0"
              >
                Quick Walk
              </button>
            </div>
          </div>
        </section>

        {/* Daily Progress Rings */}
        <section className="lg:col-span-5 grid grid-cols-2 lg:grid-cols-1 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex items-center justify-between gap-2 sm:gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                <Footprints className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                <span>Daily Steps</span>
              </div>
              <p className="text-xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {activeLog.steps.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Goal {profile.dailyStepGoal.toLocaleString()} · {stepPercent}%
              </p>
            </div>
            <ProgressRing percent={stepPercent} strokeColor="#EA580C" size={54} />
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex items-center justify-between gap-2 sm:gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                <Flame className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Active Energy</span>
              </div>
              <p className="text-xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {activeLog.calories.toLocaleString()}
                <span className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 ml-1">kcal</span>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {activeLog.activeMinutes} min · {caloriePercent}%
              </p>
            </div>
            <ProgressRing percent={caloriePercent} strokeColor="#059669" size={54} />
          </div>
        </section>
      </div>

      {/* Hydration Tracker & Featured Route */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Droplets className="w-4 h-4 text-sky-600" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Hydration Log
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
              {activeLog.waterMl} / {profile.dailyWaterMlGoal} ml
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-600 rounded-full transition-all duration-300"
              style={{ width: `${waterPercent}%` }}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onLogWater(-250)}
              aria-label="Subtract 250 ml water"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onLogWater(250)}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>250 ml</span>
            </button>
            <button
              type="button"
              onClick={() => onLogWater(500)}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>500 ml</span>
            </button>
          </div>
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col sm:flex-row">
          <div className="sm:w-48 h-40 sm:h-auto relative shrink-0 bg-slate-200 dark:bg-slate-800">
            {!routeImgFailed ? (
              <img
                src="/src/assets/images/route_coastal_loop_1797340697977.jpg"
                alt="Waterfront running promenade"
                referrerPolicy="no-referrer"
                onError={() => setRouteImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-700 to-slate-900" />
            )}
          </div>
          <div className="p-5 flex flex-col justify-between gap-3 flex-1">
            <div className="space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Featured Route · 5.4 km flat promenade
              </p>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Waterfront Tempo Loop
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Ideal for aerobic threshold runs with minimal elevation gain and continuous GPS horizon.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onStartQuickWorkout('trail')}
                className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Track Trail Session
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Recent Sessions */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        <div className="px-5 py-4 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Recent Workouts
          </h2>
          <button
            type="button"
            onClick={onNavigateHistory}
            className="min-h-[44px] inline-flex items-center gap-1 text-sm font-medium text-orange-600 hover:text-orange-700 px-2"
          >
            <span>View All</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {recentWorkouts.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No workouts recorded yet. Start a session in the Track tab.
          </div>
        ) : (
          recentWorkouts.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => onOpenWorkoutDetail(w)}
              className="w-full min-h-[64px] px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {w.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {w.activityType.charAt(0).toUpperCase() + w.activityType.slice(1)} ·{' '}
                  {formatDistance(w.distanceMeters, profile.preferredUnit)} ·{' '}
                  {formatDuration(w.durationSec)} ·{' '}
                  {w.syncStatus === 'synced' ? 'Synced' : 'Saved locally'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                  {w.calories} kcal
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          ))
        )}
      </section>
    </div>
  );
};
