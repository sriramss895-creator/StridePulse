import React, { useState } from 'react';
import { Database, Layers, Layout, ShieldCheck } from 'lucide-react';

type BlueprintSection = 'models' | 'wireframes' | 'backend' | 'schemas';

const SECTIONS: Array<{ id: BlueprintSection; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'models', label: 'System Models', icon: Layers },
  { id: 'wireframes', label: 'UI Wireframes', icon: Layout },
  { id: 'backend', label: 'Backend Setup', icon: ShieldCheck },
  { id: 'schemas', label: 'Data Schemas', icon: Database },
];

export const BlueprintsView: React.FC = () => {
  const [section, setSection] = useState<BlueprintSection>('models');

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Architecture &amp; System Blueprints
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Complete technical documentation covering StridePulse system models, responsive UI wireframes, Firebase security backend, and storage schemas. Full markdown files are also maintained under /docs/.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto">
          {SECTIONS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`min-h-[42px] px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {section === 'models' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              01. Offline-First Sync &amp; Sensor Pipeline
            </h2>
            <svg viewBox="0 0 640 280" className="w-full h-auto rounded-xl bg-slate-950 border border-slate-800 p-2" role="img" aria-label="StridePulse system architecture diagram">
              <rect x="24" y="28" width="160" height="68" rx="12" fill="#1E293B" stroke="#475569" />
              <text x="104" y="56" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="600">Hardware APIs</text>
              <text x="104" y="76" textAnchor="middle" fill="#94A3B8" fontSize="10">GPS · Motion · BLE · WakeLock</text>

              <rect x="240" y="28" width="160" height="68" rx="12" fill="#1E293B" stroke="#EA580C" strokeWidth="1.5" />
              <text x="320" y="56" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="600">Domain Engine</text>
              <text x="320" y="76" textAnchor="middle" fill="#FDBA74" fontSize="10">Reducer · Haversine · METs</text>

              <rect x="456" y="28" width="160" height="68" rx="12" fill="#1E293B" stroke="#475569" />
              <text x="536" y="56" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="600">React Mobile UI</text>
              <text x="536" y="76" textAnchor="middle" fill="#94A3B8" fontSize="10">Thumb Tabs · Bottom Sheets</text>

              <rect x="130" y="168" width="180" height="72" rx="12" fill="#0F172A" stroke="#10B981" strokeWidth="1.5" />
              <text x="220" y="198" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="600">IndexedDB (Local DB)</text>
              <text x="220" y="218" textAnchor="middle" fill="#6EE7B7" fontSize="10">workouts · dailyLogs · syncQueue</text>

              <rect x="360" y="168" width="210" height="72" rx="12" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.5" />
              <text x="465" y="198" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="600">Firebase Cloud Sync</text>
              <text x="465" y="218" textAnchor="middle" fill="#7DD3FC" fontSize="10">Google Auth · Firestore Enterprise</text>

              <line x1="184" y1="62" x2="240" y2="62" stroke="#EA580C" strokeWidth="2" />
              <line x1="400" y1="62" x2="456" y2="62" stroke="#94A3B8" strokeWidth="2" />
              <line x1="300" y1="96" x2="240" y2="168" stroke="#10B981" strokeWidth="2" />
              <line x1="310" y1="204" x2="360" y2="204" stroke="#38BDF8" strokeWidth="2" />
            </svg>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Sensor streams enter the pure TypeScript state reducer (`workoutReducer`) where Haversine distances, elevation deltas, MET calorie estimates, and accelerometer step peaks are computed deterministically. Completed sessions commit immediately to IndexedDB and enqueue a cloud sync job flushed whenever the user authenticates online.
            </p>
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              02. Workout Session State Machine
            </h2>
            <div className="space-y-3 text-sm">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  idle → START → active
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Acquires Screen Wake Lock, requests DeviceMotion permission, initializes GPS watchPosition.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  active ⇄ PAUSE / RESUME ⇄ paused
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Freezes 1Hz timer ticks and filters GPS drift while preserving accumulated splits.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  active | paused → FINISH → completed
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Encodes compact polyline, saves high-res telemetry to IndexedDB, updates DailyLog, and syncs to Firestore.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {section === 'wireframes' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Responsive Mobile Thumb-Zone &amp; Desktop Rail Wireframes
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Sticky chrome remains under 15% of mobile viewport height (56px top bar + 64px bottom bar), reserving 85%+ vertical height for scrollable telemetry. On viewports ≥ 1024px, bottom tabs transform into a left navigation rail.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-[11px] leading-relaxed">
            <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 overflow-x-auto border border-slate-800">{`+------------------------------+
| StridePulse       [Sync/Net] |  56px
+------------------------------+
| [M][T][W][T][F][S][S]        |  Date
| +--------------------------+ |
| | Hero Trail Launch Card   | |  Hero
| | [ Start Run ] [ Walk ]   | |
| +--------------------------+ |
| [Steps Ring] [Energy Ring]   |  KPIs
| [ Hydration Log: +250 +500 ] |
| [ Recent Workout Rows      ] |
+------------------------------+
| Today | Track | Hist | Docs |  64px
+------------------------------+`}</pre>

            <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 overflow-x-auto border border-slate-800">{`+------------------------------+
| Track Session     [GPS: On]  |  56px
+------------------------------+
| [Run] [Walk] [Trail] [Cycle] |
| [ Session Title Input      ] |
|   00:24:18     5:02 /km      |  Readout
|   4.82 km   6,140 steps      |
| +--------------------------+ |
| | Live SVG GPS Route Plot  | |  Canvas
| +--------------------------+ |
| | Accelerometer Waveform   | |
| [ Pause ] [ Lap ] [ Finish ] |  Thumb
+------------------------------+
| Today | Track | Hist | Docs |  64px
+------------------------------+`}</pre>

            <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 overflow-x-auto border border-slate-800">{`+------------------------------+
| Workout Detail Sheet         |
+------------------------------+
|         --- handle ---       |
| Waterfront Tempo Loop    [X] |
| +--------------------------+ |
| | Encoded Route Polyline   | |
| +--------------------------+ |
| Dist: 5.42km | Time: 28:30   |
| Steps: 6,180 | Pace: 5:15/km |
| [ Rename Input ] [ Save ]    |
| [ Share ]        [ Delete ]  |
+------------------------------+`}</pre>
          </div>
        </section>
      )}

      {section === 'backend' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Firebase Authentication &amp; Firestore Setup
            </h2>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>1. Provisioned project <span className="font-mono text-xs text-slate-900 dark:text-slate-200">silken-period-9drm3</span> with dedicated Firestore Enterprise database instance.</li>
              <li>2. Client Google Sign-In via <span className="font-mono text-xs text-slate-900 dark:text-slate-200">signInWithPopup</span> with Auth readiness gate before running cloud queries.</li>
              <li>3. Startup connectivity probe (<span className="font-mono text-xs text-slate-900 dark:text-slate-200">getDocFromServer</span>) plus structured <span className="font-mono text-xs text-slate-900 dark:text-slate-200">handleFirestoreError</span> diagnostics.</li>
              <li>4. Outbox reconciliation flushes pending IndexedDB mutations to <span className="font-mono text-xs text-slate-900 dark:text-slate-200">/users/&#123;uid&#125;/workouts</span> and <span className="font-mono text-xs text-slate-900 dark:text-slate-200">/users/&#123;uid&#125;/dailyLogs</span>.</li>
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Eight Pillars Hardened Security Rules
            </h2>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>1. Default-deny catch-all at root (<span className="font-mono text-xs text-slate-900 dark:text-slate-200">allow read, write: if false</span>).</li>
              <li>2. Verified email &amp; strict owner gate (<span className="font-mono text-xs text-slate-900 dark:text-slate-200">email_verified == true &amp;&amp; auth.uid == userId</span>).</li>
              <li>3. Blueprint validation helpers (<span className="font-mono text-xs text-slate-900 dark:text-slate-200">isValidWorkout</span>, <span className="font-mono text-xs text-slate-900 dark:text-slate-200">isValidDailyLog</span>) enforcing exact keys, regex IDs, and bounds.</li>
              <li>4. Terminal status locking prevents post-completion tampering on synced workouts (title rename only).</li>
            </ul>
          </section>
        </div>
      )}

      {section === 'schemas' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Firestore Entities &amp; IndexedDB Object Stores
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Collection / Store</th>
                  <th className="py-2.5 pr-4 font-medium">Path / KeyPath</th>
                  <th className="py-2.5 pr-4 font-medium">Primary Fields</th>
                  <th className="py-2.5 font-medium">Constraints</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                <tr>
                  <td className="py-3 pr-4 font-mono font-medium">UserProfile</td>
                  <td className="py-3 pr-4 font-mono text-xs">/users/&#123;userId&#125;</td>
                  <td className="py-3 pr-4">uid, displayName, dailyStepGoal, dailyCalorieGoal, dailyWaterMlGoal, weightKg, preferredUnit</td>
                  <td className="py-3">Owner-only, server timestamps</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-mono font-medium">Workout</td>
                  <td className="py-3 pr-4 font-mono text-xs">/users/&#123;userId&#125;/workouts/&#123;id&#125;</td>
                  <td className="py-3 pr-4">id, ownerId, title, activityType, durationSec, distanceMeters, steps, calories, routePolyline, status</td>
                  <td className="py-3">Polyline ≤ 4000 chars, status = completed</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-mono font-medium">DailyLog</td>
                  <td className="py-3 pr-4 font-mono text-xs">/users/&#123;userId&#125;/dailyLogs/&#123;dateKey&#125;</td>
                  <td className="py-3 pr-4">dateKey, ownerId, steps, calories, activeMinutes, waterMl</td>
                  <td className="py-3">YYYY-MM-DD key, bounded numeric totals</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-mono font-medium">IDB: workouts</td>
                  <td className="py-3 pr-4 font-mono text-xs">stridepulse_db_v1 (keyPath: id)</td>
                  <td className="py-3 pr-4">Full high-res waypoints[], laps[], syncStatus</td>
                  <td className="py-3">Offline-first local persistence</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-mono font-medium">IDB: syncQueue</td>
                  <td className="py-3 pr-4 font-mono text-xs">stridepulse_db_v1 (keyPath: id)</td>
                  <td className="py-3 pr-4">entityType, entityId, operation, attempts</td>
                  <td className="py-3">Outbox queue flushed on online sign-in</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
