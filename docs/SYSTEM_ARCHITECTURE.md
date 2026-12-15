# StridePulse System Architecture & Models

## 1. Architectural Overview
StridePulse is an offline-first Progressive Web Application (PWA) built with React 19, TypeScript, Vite, Tailwind CSS v4, IndexedDB, and Firebase (Authentication + Cloud Firestore).

```
+------------------------+       +-------------------------+       +------------------------+
|  Browser Hardware APIs | ----> | Pure Domain Engine      | ----> | Responsive Mobile UI   |
|  - Geolocation         |       | - workoutReducer        |       | - Thumb-zone Nav Bar   |
|  - DeviceMotion        |       | - Haversine / Elevation |       | - SVG Route & Rings    |
|  - WakeLock / Vibrate  |       | - MET Calorie Estimator |       | - Bottom Detail Sheet  |
|  - Web Bluetooth (HR)  |       | - Peak Step Detector    |       +------------------------+
+------------------------+       +-------------------------+                   |
                                              |                                v
                                              v                    +------------------------+
                                 +-------------------------+       | Firebase Cloud Sync    |
                                 | Local IndexedDB         | <===> | - Google Auth Popup    |
                                 | stridepulse_db_v1       |       | - Firestore Enterprise |
                                 +-------------------------+       +------------------------+
```

## 2. Logic Patterns
- **Deterministic State Reducer (`src/domain/workoutStateMachine.ts`)**:
  - Transitions: `idle -> START -> active <-> PAUSE/RESUME <-> paused -> FINISH -> completed -> RESET -> idle`.
  - Guards invalid transitions (e.g., `TICK` and `ADD_WAYPOINT` are no-ops unless `phase === 'active'`).
- **Biomechanical & Geospatial Calculations (`src/domain/fitnessMetrics.ts`)**:
  - `haversineDistanceMeters(a, b)`: Great-circle distance with 1.2m drift floor and 50m accuracy filter.
  - `computeElevationGainMeters(waypoints)`: Accumulates positive altitude deltas exceeding a 1.5m noise threshold.
  - `detectStepPeak(...)`: Acceleration magnitude threshold (`11.6 m/s²`) with `260ms` cadence debounce.
  - `estimateCaloriesBurned(...)`: Activity MET multipliers (`walk: 3.8`, `run: 9.8`, `trail: 10.5`, `cycle: 8.0`) scaled by athlete body weight and running speed bonus.
- **Local-Cloud Reconciliation (`reconcileWorkoutCollections`)**:
  - Merges cloud summaries (`routePolyline`) with high-resolution local IndexedDB records (`waypoints[]`, `laps[]`) without losing local GPS fidelity.

## 3. Hardware Integrations (`src/services/hardwareSensors.ts`)
1. **Geolocation (`navigator.geolocation.watchPosition`)**: Continuous high-accuracy GPS telemetry with desktop simulation fallback.
2. **Accelerometer (`DeviceMotionEvent`)**: 3-axis acceleration magnitude waveform and real-time step peak counting, including iOS `requestPermission()` handling.
3. **Screen Wake Lock (`navigator.wakeLock`)**: Prevents screen dimming while a workout is active.
4. **Haptic Feedback (`navigator.vibrate`)**: Tactile pulses on Start, Lap, Pause, and Finish transitions.
5. **Web Bluetooth (`navigator.bluetooth`)**: Optional GATT `heart_rate` (`0x180D` / `0x2A37`) strap pairing.
6. **Web Share (`navigator.share`)**: Native share sheet with clipboard fallback.
