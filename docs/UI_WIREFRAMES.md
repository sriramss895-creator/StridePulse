# StridePulse UI Wireframes & Responsive Ergonomics

## 1. Mobile Ergonomics & Sticky Cap
- **Top Sticky Header**: `56px` (`h-14`) — Brand wordmark, connectivity status, theme toggle.
- **Bottom Thumb-Zone Tab Bar**: `64px` (`h-16`) — 5 destinations (`Today`, `Track`, `History`, `Blueprints`, `Profile`) with `>= 48px` touch hitboxes.
- **Combined Sticky Height**: `120px` on `844px` mobile viewport (`14.2%`, strictly below the `15%` cap).
- **Desktop Adaptation (`>= 1024px`)**: Bottom tab bar transforms into a `256px` left navigation rail, expanding page content into a multi-column `max-w-6xl` workspace.

## 2. Screen Wireframes

### Screen A: Today Dashboard
```
+------------------------------------------+
| StridePulse                Local DB [☾]  | 56px
+------------------------------------------+
| [M 9] [T 10] [W 11] [T 12] [F 13] [S 14] | Date Scroller
| +--------------------------------------+ |
| | Hero Trail Launch Card (16:9 Photo)  | |
| | [ ▶ Start Run ]  [ Quick Walk ]      | |
| +--------------------------------------+ |
| +----------------+  +------------------+ |
| | Steps: 6,180   |  | Energy: 382 kcal | | Progress Rings
| | ( Ring 77% )   |  | ( Ring 69% )     | |
| +----------------+  +------------------+ |
| +--------------------------------------+ |
| | Hydration Log       1250 / 2500 ml   | |
| | [ - ]   [ + 250 ml ]   [ + 500 ml ]  | |
| +--------------------------------------+ |
| | Recent Workouts            View All >| |
| | Waterfront Tempo Loop · 5.42 km  >   | |
| +--------------------------------------+ |
+------------------------------------------+
| Today | Track | History | Docs | Profile | 64px
+------------------------------------------+
```

### Screen B: Live Activity Tracker (`Track`)
```
+------------------------------------------+
| StridePulse                Local DB [☾]  |
+------------------------------------------+
| [ Run ] [ Walk ] [ Trail ] [ Cycle ]     |
| Session Title: [ Morning Tempo Run     ] |
|                                          |
| 00:18:42                     5:12 /km    |
| Dist: 3.60 km | Steps: 4,120 | 265 kcal  |
| +--------------------------------------+ |
| | Live SVG GPS Route Trail             | |
| | [ Simulate GPS ]        37.80, -122  | |
| +--------------------------------------+ |
| | Accelerometer Waveform  [+2] [Auto]  | |
| +--------------------------------------+ |
| [ Wake Lock ] [ Haptics ] [ Pair BLE ]   |
| [ Pause ]    [ Lap ]    [ Finish & Save] |
+------------------------------------------+
```

### Screen C: History & Detail Bottom Sheet
```
+------------------------------------------+
| Sessions | Distance | Time | Total Burn  |
| [ All ] [ Run ] [ Walk ] [ Trail ]       |
| [ Search sessions...                   ] |
| Waterfront Tempo Loop · 5.42 km · 28:30  |
+------------------------------------------+
      | (Tap Row -> Bottom Sheet)
      v
+------------------------------------------+
|                --------                  |
| Waterfront Tempo Loop               [X]  |
| [ Route Trail SVG ]                      |
| Dist: 5.42km | Time: 28:30 | Pace: 5:15  |
| Rename: [                      ] [Save]  |
| [ Share Summary ]             [ Delete ] |
+------------------------------------------+
```
