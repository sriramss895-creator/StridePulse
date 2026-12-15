import React, { useMemo, useState } from 'react';
import { ChevronRight, Download, Search, Share2, Trash2, X } from 'lucide-react';
import { formatDistance, formatDuration, formatPace } from '../domain/fitnessMetrics';
import type { ActivityType, UserGoalProfile, WorkoutRecord } from '../domain/types';
import { shareWorkoutSummary } from '../services/hardwareSensors';
import { RouteTrailCanvas } from './RouteTrailCanvas';

interface HistoryViewProps {
  profile: UserGoalProfile;
  workouts: WorkoutRecord[];
  selectedWorkout: WorkoutRecord | null;
  onSelectWorkout: (workout: WorkoutRecord | null) => void;
  onRenameWorkout: (workout: WorkoutRecord, newTitle: string) => Promise<void>;
  onDeleteWorkout: (workoutId: string) => Promise<void>;
  onExportJson: () => Promise<void>;
}

const FILTERS: Array<{ id: 'all' | ActivityType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'run', label: 'Run' },
  { id: 'walk', label: 'Walk' },
  { id: 'trail', label: 'Trail' },
  { id: 'cycle', label: 'Cycle' },
];

export const HistoryView: React.FC<HistoryViewProps> = ({
  profile,
  workouts,
  selectedWorkout,
  onSelectWorkout,
  onRenameWorkout,
  onDeleteWorkout,
  onExportJson,
}) => {
  const [filter, setFilter] = useState<'all' | ActivityType>('all');
  const [queryText, setQueryText] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return workouts.filter((w) => {
      if (filter !== 'all' && w.activityType !== filter) return false;
      if (q && !w.title.toLowerCase().includes(q) && !w.activityType.includes(q)) return false;
      return true;
    });
  }, [workouts, filter, queryText]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, w) => ({
        distanceMeters: acc.distanceMeters + w.distanceMeters,
        durationSec: acc.durationSec + w.durationSec,
        calories: acc.calories + w.calories,
        count: acc.count + 1,
      }),
      { distanceMeters: 0, durationSec: 0, calories: 0, count: 0 }
    );
  }, [filtered]);

  const openDetail = (w: WorkoutRecord) => {
    setEditTitle(w.title);
    setShareFeedback(null);
    onSelectWorkout(w);
  };

  const handleShare = async (w: WorkoutRecord) => {
    const mode = await shareWorkoutSummary(w);
    setShareFeedback(mode === 'shared' ? 'Shared via system sheet' : 'Copied summary to clipboard');
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Sessions</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {totals.count}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Distance</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatDistance(totals.distanceMeters, profile.preferredUnit)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active Time</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatDuration(totals.durationSec)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Burn</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {totals.calories.toLocaleString()} kcal
          </p>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onExportJson}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Export JSON</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="history-search" className="sr-only">
            Search workouts
          </label>
          <input
            id="history-search"
            type="search"
            placeholder="Search sessions by title or activity..."
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-600"
          />
        </div>
      </section>

      {/* Workout List */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No matching workouts found
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try clearing your search filter or track a new activity.
            </p>
          </div>
        ) : (
          filtered.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => openDetail(w)}
              className="w-full min-h-[68px] px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {w.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {new Date(w.startedAtIso).toLocaleDateString()} ·{' '}
                  {w.activityType.charAt(0).toUpperCase() + w.activityType.slice(1)} ·{' '}
                  {formatDistance(w.distanceMeters, profile.preferredUnit)} ·{' '}
                  {formatDuration(w.durationSec)} ·{' '}
                  {w.syncStatus === 'synced' ? 'Cloud synced' : 'Local IndexedDB'}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <p className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatPace(w.avgPaceSecPerKm, profile.preferredUnit)}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {w.calories} kcal
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          ))
        )}
      </section>

      {/* Workout Detail Bottom Sheet / Modal */}
      {selectedWorkout && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="workout-detail-title"
        >
          <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {new Date(selectedWorkout.startedAtIso).toLocaleString()} ·{' '}
                  {selectedWorkout.syncStatus === 'synced' ? 'Synced to Cloud' : 'Stored in IndexedDB'}
                </p>
                <h2
                  id="workout-detail-title"
                  className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate"
                >
                  {selectedWorkout.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close workout details"
                onClick={() => onSelectWorkout(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <RouteTrailCanvas
              waypoints={selectedWorkout.waypoints}
              heightClass="h-44"
              label={`Route map for ${selectedWorkout.title}`}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl bg-slate-50 dark:bg-slate-950 p-4 border border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Distance</p>
                <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatDistance(selectedWorkout.distanceMeters, profile.preferredUnit)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Duration</p>
                <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatDuration(selectedWorkout.durationSec)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Steps</p>
                <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {selectedWorkout.steps.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Avg Pace</p>
                <p className="text-sm font-bold font-mono tabular-nums text-orange-600 mt-0.5">
                  {formatPace(selectedWorkout.avgPaceSecPerKm, profile.preferredUnit)}
                </p>
              </div>
            </div>

            {/* Rename Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!editTitle.trim()) return;
                await onRenameWorkout(selectedWorkout, editTitle.trim());
              }}
              className="flex items-end gap-2"
            >
              <div className="flex-1">
                <label htmlFor="rename-workout-input" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Rename Session
                </label>
                <input
                  id="rename-workout-input"
                  type="text"
                  maxLength={100}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors"
              >
                Save
              </button>
            </form>

            {shareFeedback && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {shareFeedback}
              </p>
            )}

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleShare(selectedWorkout)}
                className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Summary</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteWorkout(selectedWorkout.id);
                  onSelectWorkout(null);
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900 px-4 py-2 text-sm font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
