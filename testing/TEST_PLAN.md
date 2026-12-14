# Delivery Driver PWA — MVP v1 Test Plan

Owner: QA (software-tester) · Stack: React + TypeScript PWA, mobile-first · Status: Draft v1 (2026-12-13)

## 1. Scope

**In scope (MVP v1)**
- Navigation: 4 tabs — Today, Stops, Stats, Settings.
- Import: paste text; CSV / XLSX / TXT file upload; parcel-count detection; review screen (edit, stepper, add/remove, amber flags, merge duplicates); start point (current location or typed address); sort (shortest chain = default, straight distance from start); Nominatim geocoding with fallback; "Load sample route".
- Today: progress, next stop card, Navigate / Delivered / Not done, empty and all-done states.
- Stops: Remaining/Done segments, big checkboxes, todo/partial/delivered/failed states, per-parcel checkboxes, undo snackbar, revert by tapping done box.
- Stop detail + Not done reasons sheet.
- Progress screen, Finish route summary, "Retry not-done stops".
- Stats: Today / Week / Month, KPIs, change vs previous period, best day, not-done reasons.
- Settings: theme, text size, maps app, left-handed, undo duration, keep screen on, export CSV, clear route, delete all data.
- Maps deep links (Google / Apple / Waze, address fallback).
- Session-only persistence (fresh start on every open), PWA offline shell, offline banner.
- Readability, touch targets, contrast, accessibility.

**Out of scope**
- Photo / PDF / Word import (only verify "Coming soon" stub is shown and does nothing harmful).
- Accounts, backend sync, multi-device, dispatcher features, proof-of-delivery photos/signatures.
- True route optimisation (TSP); only the two heuristics above are tested.
- Nominatim accuracy itself (we test our handling, not their data quality).
- Load/perf beyond 200 stops; push notifications; i18n of UI copy.

## 2. Test environments

| ID | Device / browser | Notes |
|----|------------------|-------|
| E1 | Android (mid-range, Android 13+) Chrome latest | Primary. Install as PWA. Test GPS, Wake Lock, Google Maps / Waze links. |
| E2 | iPhone (iOS 17+) Safari latest | Add to Home Screen. Apple Maps `maps://` links, geolocation prompt, file picker. |
| E3 | Desktop Chrome, DevTools mobile emulation | Fast iteration, offline throttling, sessionStorage inspection, Lighthouse. |
| E4 | 360×640 viewport (E1 or E3) | Smallest supported width: no horizontal scroll, no clipped buttons. |
| E5 | Landscape on E1/E2 | Layout usable, primary buttons reachable. |

Also run each P0 case once with: text size = largest, theme = Night, left-handed = on.

**Tools:** DevTools (Network offline, Sensors → location override, Application → Session Storage / Service Worker), Lighthouse (PWA + Accessibility), axe DevTools, a contrast checker, a system clock you can change (for stats boundaries).

## 3. Priorities and severity

- **P0** — release blocker if it fails; part of smoke run.
- **P1** — must pass before wider rollout; can ship with a known workaround.
- **P2** — nice to have / polish.

Bug severity: **blocker** (data loss, app unusable, can't complete a route) / **major** (feature broken, workaround exists) / **minor** (cosmetic or rare edge case with easy workaround) / **nit**.

## 4. Acceptance criteria (MVP v1)

**Import & review**
- AC-01 A driver can create a route by pasting text, or by uploading CSV, XLSX or TXT, and land on the review screen in ≤ 3 taps after choosing the input.
- AC-02 Parcel counts are detected for `3x`, `3 x`, `3 parcels`, `Pakete: 3`, and a quantity column (`qty`, `quantity`, `parcels`, `Pakete`, `Anzahl`); otherwise the count defaults to 1.
- AC-03 On the review screen the user can edit an address, change parcels with a stepper (min 1), remove a row, add a row, and merge duplicates (parcels summed). Suspicious rows (empty/very short address, no house number, parcel count > 20, failed geocode, duplicates) get an amber flag with a text reason.
- AC-04 Start point can be current location or a typed address. If geolocation is denied, a typed address can still be used, with a clear message.
- AC-05 Sort defaults to "shortest chain (nearest next)"; "straight distance from start" is selectable. Stops that fail geocoding keep import order and show "distance unknown". The route still starts.
- AC-06 Photo / PDF / Word show "Coming soon" and don't crash or open a picker that leads nowhere.
- AC-07 "Load sample route" creates a working demo route with no network dependency other than optional geocoding.

**Driving flow**
- AC-08 Today shows "X / N parcels", a progress bar, stops done and failed counts, and the next stop card with Navigate (≥72px tall), Delivered and Not done.
- AC-09 Navigate opens the selected maps app with the exact deep link format (section 7); "Ask" shows a picker; with no coordinates, the address is used.
- AC-10 Each stop has a checkbox with a 72×72px tap area. States are todo / partial / delivered / failed, each shown with icon + text + colour. Stops with >1 parcel have per-parcel checkboxes; some checked = partial.
- AC-11 Every completing action shows an undo snackbar for the configured time (5 / 8 / 15 s, default 8). Undo restores the exact previous state. After the timeout, tapping a done box reverts it.
- AC-12 Not done opens a reasons sheet (Not home, No safe place, Refused, Wrong address, Access problem, Other); choosing one marks the stop failed with that reason.
- AC-13 Finish route shows a summary (parcels delivered/total, stops, failed by reason, duration). "Retry not-done stops" puts failed stops back to todo, keeping prior history for stats.

**Stats**
- AC-14 Today (per hour), Week (Mon–Sun), Month (per day) show parcels, stops, success %, change vs the previous period, best day, and not-done reasons. Periods use the device's local time zone.

**Settings & data**
- AC-15 All settings apply immediately and persist after a reload in the same tab (a new open resets them, see AC-18b).
- AC-16 Export CSV downloads a file with every stop: address, parcels, parcels delivered, status, reason, timestamp. It opens correctly in Excel/Sheets (UTF-8, umlauts intact).
- AC-17 Clear route and Delete all data both ask for confirmation. Clear route keeps stats and settings; Delete all data wipes everything.
- AC-18 State is written to sessionStorage after every tap; a reload in the same tab loses at most the last tap.
- AC-18b Every new open (new tab, new visit, browser/app closed and reopened) starts fresh: no route, ticks, stats history or custom settings, and no confirmation dialog. Leftover `dr.*` localStorage keys from older versions are deleted on startup.
- AC-19 After the first load the app shell opens offline. An offline banner appears/disappears within 3 s of connectivity change. Marking stops works offline.

**Readability & accessibility**
- AC-20 Tap targets ≥ 56px (primary 72px), body text ≥ 18px at default size, WCAG AA contrast (4.5:1 text, 3:1 UI/large text) in Day and Night themes, aria-labels on icon-only controls, `prefers-reduced-motion` disables non-essential animation. Usable at 360px width and in landscape without horizontal scroll.

## 5. Test cases

Format: ID · Area · Steps · Expected · Priority.

### 5.1 Import & parsing

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| IMP-01 | Paste | Paste sample A (§6.1) → Continue | Review lists 8 stops with correct parcel counts (see expected table in §6.1) | P0 |
| IMP-02 | CSV | Upload sample B CSV (§6.2) | 6 rows; qty column used; header not imported as a stop | P0 |
| IMP-03 | XLSX | Save sample B as .xlsx (first sheet) → upload | Same result as IMP-02 | P0 |
| IMP-04 | TXT | Save sample A as .txt (UTF-8) → upload | Same result as IMP-01 | P1 |
| IMP-05 | Parcel formats | Paste lines using `3x`, `3 x`, `3 parcels`, `1 parcel`, `Pakete: 3`, `Pakete:3` | Each gives the right count; the count token is removed from the address text | P0 |
| IMP-06 | No count | Paste a line with only an address | Parcels = 1, no flag for count | P0 |
| IMP-07 | Number in address | Paste `Hauptstraße 3, 10115 Berlin` | Parcels = 1 (house number/postcode not read as a count) | P0 |
| IMP-08 | Empty input | Paste nothing / whitespace only → Continue | Continue disabled or clear "No addresses found" message; no empty route created | P0 |
| IMP-09 | Empty file | Upload 0-byte CSV, header-only CSV, empty XLSX | Friendly error, stays on import screen, no crash | P0 |
| IMP-10 | Wrong file | Upload a .png renamed to .csv; a 10 MB file | Clear error; app remains responsive | P1 |
| IMP-11 | Encoding | Upload CSV in UTF-8 with BOM, and in Windows-1252 with umlauts | UTF-8/BOM correct; 1252 either correct or flagged — never silently garbled without a flag | P1 |
| IMP-12 | Delimiters | CSV with `;` delimiter and quoted fields containing commas | Parsed correctly | P1 |
| IMP-13 | Non-Latin | Paste sample C (§6.3) | Umlauts, ß, Cyrillic, Greek, Arabic, CJK displayed intact in review, stop list, export | P0 |
| IMP-14 | Stubs | Tap Photo, PDF, Word | "Coming soon" shown; no picker / crash | P1 |
| IMP-15 | Sample route | Fresh install → "Load sample route" | Route created, Today shows next stop; works with network off (distance unknown acceptable) | P0 |
| IMP-16 | Existing route | Import while a route is in progress | Confirm dialog "Replace current route?"; cancel keeps the old route intact | P0 |

### 5.2 Review screen

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| REV-01 | Edit | Edit an address, confirm | Change saved; re-geocoded; flag updates | P0 |
| REV-02 | Stepper | Tap + to 5, − to 1, try − at 1 | Count changes; cannot go below 1 (− disabled) | P0 |
| REV-03 | Remove / add | Remove a row; add a new row manually | List and parcel total update | P0 |
| REV-04 | Flags | Import sample A | Amber flag + text reason on: no house number, count > 20, duplicates, very short address | P1 |
| REV-05 | Duplicates | Import sample D (§6.4) → Merge duplicates | Duplicates (case/whitespace/punctuation-insensitive) merged into one stop; parcels summed (2+1 = 3) | P0 |
| REV-06 | Not duplicates | `Hauptstr. 5` vs `Hauptstr. 5a` | Not merged automatically (may be flagged) | P1 |
| REV-07 | Start: GPS | Choose current location, allow permission | Start set; sort runs from current position | P0 |
| REV-08 | GPS denied | Deny location permission (or block in browser) → choose current location | Clear message, typed-address option offered; no infinite spinner | P0 |
| REV-09 | GPS timeout | DevTools sensors "location unavailable" | Times out ≤ 15 s with message and fallback | P1 |
| REV-10 | Typed start | Type start address → geocodes | Start set; sort uses it | P0 |
| REV-11 | Sort default | Start route without touching sort | "Shortest chain" applied: each next stop is the nearest unvisited from the previous | P0 |
| REV-12 | Sort straight | Choose "straight distance from start" | Order by ascending distance from start | P1 |
| REV-13 | Nominatim down | Block `nominatim.openstreetmap.org` in DevTools → start route | Stops keep import order, show "distance unknown"; route starts; message explains | P0 |
| REV-14 | Partial geocode | One address is nonsense (`xyz qqq`) | That stop flagged + "distance unknown", placed at end (or import position); others sorted | P1 |
| REV-15 | Rate limit | 200-stop import (§6.5) | Geocoding ≤ 1 request/s (Nominatim policy), progress shown, cancel-able; UI not frozen | P1 |
| REV-16 | 1 stop | Import a single address | Route starts; Today shows it; finish works | P0 |

### 5.3 Today

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| TOD-01 | Progress | Route of 8 stops / 14 parcels; deliver 2 stops (3 parcels) | "3 / 14 parcels", bar ≈ 21%, stops 2/8, failed 0 | P0 |
| TOD-02 | Next stop | Deliver current stop | Next stop card advances to next todo/partial stop in sort order | P0 |
| TOD-03 | Delivered | Tap Delivered on a 3-parcel stop | All 3 parcels delivered; undo snackbar shown | P0 |
| TOD-04 | Not done | Tap Not done → pick "Not home" | Stop failed with reason; failed counter +1; next stop shown | P0 |
| TOD-05 | Navigate size | Measure Navigate button | Height ≥ 72px, full-width or thumb-reachable | P1 |
| TOD-06 | Empty | Fresh install / after Clear route | Empty state with Import and Load sample buttons | P0 |
| TOD-07 | All done | Complete every stop | All-done state, link to Finish route summary | P0 |
| TOD-08 | Left-handed | Enable left-handed | Primary actions mirror to the left side | P2 |

### 5.4 Stops

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| STP-01 | Segments | Complete 2 stops | Remaining shows the rest; Done shows those 2; counts on segment labels | P0 |
| STP-02 | Checkbox | Tap checkbox on 1-parcel stop | Delivered; moves to Done; snackbar | P0 |
| STP-03 | Tap area | Tap at the edge of the 72×72 area (DevTools element size check) | Registers; neighbouring stop not triggered | P1 |
| STP-04 | Per-parcel | 3-parcel stop: check 1 parcel | State = partial (icon + "1/3" text + colour); stays in Remaining | P0 |
| STP-05 | Per-parcel all | Check remaining parcels | State = delivered; moves to Done | P0 |
| STP-06 | Undo | Deliver stop → tap Undo within time | Exact previous state restored (incl. partial counts); progress reverts | P0 |
| STP-07 | Undo duration | Set 5 / 8 / 15 s; deliver a stop each time | Snackbar disappears at ~5 / 8 / 15 s (±0.5 s) | P1 |
| STP-08 | Undo after timeout | Wait until snackbar gone | Undo no longer available; tapping done box reverts the stop to todo | P0 |
| STP-09 | Rapid taps | Deliver 3 stops quickly in a row | One snackbar for the latest action (or stacked); Undo affects only the latest; no state corruption | P1 |
| STP-10 | Revert failed | Tap a failed stop's box in Done | Reverts to todo; reason cleared; failed count −1 | P1 |
| STP-11 | Detail | Tap stop row (not checkbox) | Stop detail opens: address, parcels, status, Navigate, Delivered, Not done | P0 |
| STP-12 | Reasons | Not done → each of the 6 reasons; "Other" | Each saved and visible on detail and in stats; "Other" allows optional note (if designed) | P1 |
| STP-13 | Reasons cancel | Open sheet → dismiss | Stop unchanged | P1 |
| STP-14 | 200 stops | Load §6.5 route; scroll, tick stops at positions 1, 100, 200 | Scroll smooth (no visible jank on E1), taps respond < 100 ms, persistence works | P1 |

### 5.5 Progress, finish, retry

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| FIN-01 | Progress screen | Mid-route open progress | Numbers match Today and Stops exactly | P1 |
| FIN-02 | Finish summary | Complete route with 1 failed (Refused) | Summary: delivered/total parcels, stops, failed by reason, time | P0 |
| FIN-03 | Retry | Tap "Retry not-done stops" | Failed stops return to Remaining as todo; delivered untouched; Today shows first retry stop | P0 |
| FIN-04 | Retry stats | After retry, deliver one previously failed stop | Stats count it once as delivered (no double-counting parcels) | P1 |
| FIN-05 | Finish early | Finish with stops still todo | Confirmation; summary lists them as not done | P1 |

### 5.6 Stats

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| STA-01 | Today | Deliver stops at various hours (change clock) | Per-hour buckets correct; totals match | P1 |
| STA-02 | Week | Data across Mon–Sun | 7 bars Mon→Sun; week starts Monday | P1 |
| STA-03 | Month | Data across month | One bar per day, correct days count (28–31) | P1 |
| STA-04 | KPIs | 10 stops: 8 delivered, 2 failed | Success % = 80% (define & document: by stops or parcels — must match label) | P0 |
| STA-05 | Change vs prev | Yesterday 10 parcels, today 15 | +50% shown; previous period 0 → shows "—" or "new", not ∞/NaN | P1 |
| STA-06 | Best day | Week with clear max | Correct day highlighted; tie handled deterministically | P2 |
| STA-07 | Reasons | Several failures | Reason breakdown counts correct | P1 |
| STA-08 | Midnight | Set clock 23:58, deliver stop; set 00:01, deliver stop | First in yesterday's hour 23, second in today's hour 0 | P1 |
| STA-09 | Week boundary | Deliver Sun 23:59 and Mon 00:01 | Sunday in previous week, Monday in new week | P1 |
| STA-10 | Month / year boundary | Deliver 31 Dec 23:59 and 1 Jan 00:01 | Correct month/year buckets; "previous period" for January = December | P2 |
| STA-11 | DST | Data across last Sunday of March/October (Europe) | No missing/duplicated day; hour chart tolerates 23/25-hour day | P2 |
| STA-12 | Empty | Fresh install → Stats | Friendly empty state; no NaN / Infinity / errors | P0 |

### 5.7 Settings & data

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| SET-01 | Theme | Switch Auto / Day / Night; in Auto toggle OS dark mode | Applies instantly; Auto follows OS; persists after reload | P1 |
| SET-02 | Text size | Set largest | All screens readable, no clipped/overlapping text at 360px | P1 |
| SET-03 | Maps app | Set each of Ask/Google/Apple/Waze | Navigate uses it (§7 cases) | P0 |
| SET-04 | Keep screen on | Enable; leave Today idle > device lock time | Screen stays on (Wake Lock); unsupported browser shows note, no error | P2 |
| SET-05 | Export CSV | Mid-route export | File downloads/shares; columns per AC-16; umlauts correct in Excel (UTF-8 BOM) | P1 |
| SET-06 | Clear route | Clear route → confirm | Route gone, Today empty; stats and settings kept | P0 |
| SET-07 | Delete all | Delete all data → confirm | Route, stats, settings reset; sessionStorage `dr.*` keys removed | P0 |
| SET-08 | Cancel | Cancel either destructive dialog | Nothing changes | P0 |

### 5.8 Maps deep links

Use a stop with coords `52.520008,13.404954` and address `Alexanderplatz 1, 10178 Berlin`.

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| MAP-01 | Google | Maps=Google → Navigate | Opens `https://www.google.com/maps/dir/?api=1&destination=52.520008,13.404954&travelmode=driving` | P0 |
| MAP-02 | Apple | Maps=Apple on iOS → Navigate | Opens `maps://?daddr=52.520008,13.404954&dirflg=d` in Apple Maps | P0 |
| MAP-03 | Waze | Maps=Waze → Navigate | Opens `https://waze.com/ul?ll=52.520008,13.404954&navigate=yes` | P0 |
| MAP-04 | Ask | Maps=Ask → Navigate | Picker with 3 options; choice opens correct link | P1 |
| MAP-05 | No coords | Stop with failed geocode → Navigate (each app) | URL-encoded address used (Google `destination=`, Apple `daddr=`, Waze `q=`); umlauts encoded correctly | P0 |
| MAP-06 | Apple on Android | Maps=Apple on Android | Hidden, disabled, or falls back to Google with a note — never a dead link | P1 |
| MAP-07 | Return | Navigate → come back to PWA | State unchanged; same stop shown | P0 |

### 5.9 Persistence & offline

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| PER-01 | Reload | Mid-route (incl. partial stop) → reload in the same tab | Identical state: statuses, partial counts, reasons, sort, settings | P0 |
| PER-02 | Kill app | Tick a stop, swipe app/browser away, reopen | Fresh start: no route, empty stats, default settings (by design, AC-18b) | P0 |
| PER-03 | Corrupt storage | Edit sessionStorage value to invalid JSON → reload | App doesn't white-screen; offers reset / recovers with message | P1 |
| PER-04 | Quota | Fill sessionStorage near quota (DevTools script) → tick a stop | Error message shown; no silent data loss | P2 |
| PER-06 | New tab | Mid-route → open the app link in a new tab | New tab starts fresh; the original tab still has its route | P0 |
| PER-07 | Legacy data | In DevTools add `localStorage['dr.route.v1']` (any route JSON) → open the app in a new tab | No route shown; `dr.*` keys gone from localStorage | P0 |
| PER-08 | Back from maps | Mid-route → Navigate → return to the browser | Same tab, route kept. If the OS killed the tab, note whether the browser restored it | P1 |
| PER-05 | Private mode | iOS Safari private tab | App works or warns that data won't persist | P2 |
| OFF-01 | Offline shell | Load once online → airplane mode → reopen installed PWA | App shell loads (fresh start, AC-18b); importing/pasting a route works offline | P0 |
| OFF-02 | Banner | Toggle network off/on | Offline banner appears / disappears ≤ 3 s; doesn't cover primary buttons | P0 |
| OFF-03 | Offline actions | Offline: deliver, not done, undo | All work and persist | P0 |
| OFF-04 | Offline import | Offline: paste-import | Import works; geocoding skipped → "distance unknown"; message shown | P1 |
| OFF-05 | Update | Deploy new version → open app | New SW activates (prompt or next load) without losing data | P1 |
| OFF-06 | Install | Lighthouse PWA / install prompt | Installable; manifest icons/name correct | P1 |

### 5.10 Readability, touch, accessibility, layout

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| A11Y-01 | Tap targets | Inspect all interactive elements | ≥ 56×56px; Navigate/checkbox ≥ 72px | P0 |
| A11Y-02 | Text size | Inspect body text at default | ≥ 18px | P1 |
| A11Y-03 | Contrast | axe + contrast checker in Day and Night | AA for text (4.5:1), large text & UI (3:1), incl. amber flags and status colours | P0 |
| A11Y-04 | Not colour-only | Grayscale filter on Stops | todo/partial/delivered/failed distinguishable by icon + text | P1 |
| A11Y-05 | Screen reader | TalkBack (E1) + VoiceOver (E2): complete one stop | Icon buttons have labels; checkbox announces stop + state; snackbar announced (aria-live) | P1 |
| A11Y-06 | Reduced motion | Enable OS reduce motion | No sliding/bouncing animations | P2 |
| A11Y-07 | Zoom | Browser zoom 200% / OS font large | No loss of content or function | P2 |
| LAY-01 | 360px | All screens at 360px width | No horizontal scroll, no truncated buttons | P0 |
| LAY-02 | Landscape | All screens landscape | Usable; snackbar/banner don't cover primary actions | P1 |
| LAY-03 | Safe areas | iPhone with notch, installed PWA | Content not under notch / home indicator | P1 |
| LAY-04 | Keyboard | Edit address on review screen (mobile keyboard open) | Field stays visible; save button reachable | P1 |

## 6. Sample test data

### 6.1 Sample A — paste text (mixed formats, flags)

```text
Friedrichstraße 43, 10117 Berlin 3x
Unter den Linden 77, 10117 Berlin - 2 parcels
Karl-Marx-Allee 90, 10243 Berlin Pakete: 4
Alexanderplatz 1, 10178 Berlin
Torstraße 1, 10119 Berlin 1 parcel
Schönhauser Allee 36, 10435 Berlin 25x
Kurfürstendamm
Müllerstraße 12, 13353 Berlin Pakete:2
```

Expected: 3, 2, 4, 1, 1, 25 (amber: > 20), 1 (amber: no house number / postcode), 2 → total 39 parcels, 8 stops.

### 6.2 Sample B — CSV with qty column

```csv
address,city,qty,note
"Friedrichstraße 43",10117 Berlin,3,
"Unter den Linden 77",10117 Berlin,2,"ring twice, side door"
"Karl-Marx-Allee 90",10243 Berlin,,
"Alexanderplatz 1",10178 Berlin,1,
"Torstraße 1",10119 Berlin,0,
"Oranienstraße 25",10999 Berlin,abc,
```

Expected: 6 stops; qty 3, 2, 1 (blank → 1), 1, 0 → 1 + amber flag, `abc` → 1 + amber flag. Comma inside quoted note does not shift columns.

Semicolon variant (German Excel) — same expected result:

```csv
Adresse;PLZ Ort;Pakete
Friedrichstraße 43;10117 Berlin;3
Unter den Linden 77;10117 Berlin;2
```

### 6.3 Sample C — non-Latin / umlauts

```text
Großbeerenstraße 5, 10963 Berlin 2x
Äußere Uferstraße 7, 13353 Berlin
Öschweg 3, 80995 München Pakete: 2
улица Тверская 7, Москва
Οδός Ερμού 10, Αθήνα 2 parcels
東京都千代田区丸の内1-9-1
شارع الملك فهد 12، الرياض
```

Expected: all characters displayed and exported intact; counts 2, 1, 2, 1, 2, 1, 1; RTL line doesn't break layout.

### 6.4 Sample D — duplicates

```text
Torstraße 1, 10119 Berlin 2x
torstrasse 1, 10119 berlin
Torstraße 1,10119 Berlin
Hauptstr. 5, 10827 Berlin
Hauptstr. 5a, 10827 Berlin
```

Expected: rows 1 and 3 flagged as duplicates and merged → 3 parcels (2+1). Row 2 (`ss` vs `ß`, lowercase) — merged if normaliser handles it, otherwise flagged; document behaviour. `5` and `5a` not merged.

### 6.5 Sample E — 200 stops

Generate in the browser console (or Node) and paste / save as CSV:

```js
const streets = ["Friedrichstraße","Torstraße","Invalidenstraße","Müllerstraße","Sonnenallee","Kantstraße","Bergmannstraße","Prenzlauer Allee"];
const rows = Array.from({ length: 200 }, (_, i) =>
  `"${streets[i % streets.length]} ${1 + (i % 120)}",Berlin,${1 + (i % 4)}`);
console.log(["address,city,qty", ...rows].join("\n"));
```

Expected: 200 stops, 500 parcels; some duplicates by design (exercise merge).

## 7. P0 smoke checklist (release gate)

Run on E1 (Android Chrome, installed) and E2 (iOS Safari, Home Screen). ~20 min per device. All must pass.

- [ ] Fresh install → Today empty state shows Import + Load sample route.
- [ ] Load sample route → Today shows progress "0 / N parcels" and next stop.
- [ ] Paste sample A → review shows 8 stops, counts 3/2/4/1/1/25/1/2, amber flags on rows 6 and 7.
- [ ] Upload sample B CSV and its XLSX version → 6 stops, qty column honoured, blank → 1.
- [ ] Empty paste / empty file → friendly error, no empty route.
- [ ] Review: edit address, stepper (+/−, min 1), remove, add, merge duplicates (parcels summed).
- [ ] Start from current location (allow) and from typed address; location denied → typed fallback works.
- [ ] Default sort is shortest chain; Nominatim blocked → import order + "distance unknown", route still starts.
- [ ] Today: Delivered, Not done (reason sheet), progress X / N and failed count update correctly.
- [ ] Navigate opens Google / Apple (iOS) / Waze with exact deep link; no-coords stop uses address; returning keeps state.
- [ ] Stops: 3-parcel stop → tick 1 = partial, tick all = delivered, moves to Done.
- [ ] Undo within 8 s restores exact state; after timeout, tapping done box reverts.
- [ ] Finish route summary correct; "Retry not-done stops" returns failed stops to Remaining.
- [ ] Reload and kill app mid-route → identical state (including partial counts and reasons).
- [ ] Airplane mode → installed app opens, offline banner shows, ticking stops works and persists.
- [ ] Clear route keeps stats/settings; Delete all data wipes everything; both need confirmation.
- [ ] Stats empty state has no NaN/Infinity; success % correct for 8 delivered / 2 failed.
- [ ] 360px width and Night theme: no horizontal scroll, tap targets ≥ 56px, axe shows no contrast failures.
- [ ] Umlauts (sample C) display correctly in list and in exported CSV.

## 8. Bug report template

```markdown
**Title:** [Area] Short description of the wrong behaviour
**ID / Test case:** e.g. BUG-012 / STP-06
**Severity:** blocker | major | minor | nit      **Priority:** P0 | P1 | P2
**Environment:** device + OS version, browser + version, installed PWA or tab, app version/commit, theme, text size, online/offline
**Preconditions:** e.g. route from sample A imported, sort = shortest chain, undo = 8 s
**Steps to reproduce:**
1.
2.
3.
**Expected:**
**Actual:**
**Reproducibility:** always | intermittent (x/10) | once
**Evidence:** screenshot / screen recording, console errors, sessionStorage dump (Application → Session Storage → copy value)
**Data loss?** yes / no      **Workaround:**
**Notes:** suspected cause, related bugs
```

## 9. Exit criteria & open risks

**Exit (go):** all P0 cases and the smoke checklist pass on E1 + E2; no open blocker/major bugs; P1 pass rate ≥ 90% with remaining failures triaged.

**Risks to watch**
- Nominatim usage policy (≤ 1 req/s, valid User-Agent/Referer, no bulk) — 200-stop imports are slow and may get blocked; fallback path must be solid.
- Parcel-count regex false positives on house numbers / postcodes (IMP-07) — highest parsing risk.
- iOS PWA quirks: `maps://` from standalone mode, Wake Lock support, sessionStorage lost when iOS kills a backgrounded tab, file picker for XLSX.
- sessionStorage write on every tap with 200 stops — check write cost and quota.
- Stats time handling (local time zone, DST, Monday week start, success % definition by stops vs parcels) — needs a written decision from product.
- Duplicate normalisation (`ß`/`ss`, `Str.`/`Straße`) — behaviour must be defined, not accidental.

## 10. v1.1 / v2 additions (2026-12-13)

**Product decisions now implemented**
- Success % = **by stops**: delivered stops / (delivered + failed stops) finished in the period. Shown as "96%" + label "stops delivered". Partial/open stops are not counted; a retried stop counts once by its latest state. Resolves STA-04 and the related risk in §9.
- Duplicate normalisation (comparison only, first occurrence's text is kept): case, whitespace, punctuation, `ß`↔`ss`, `ä/ö/ü`↔`ae/oe/ue`, `Straße`/`Strasse`/`Str.`/`Str` (also as a suffix), `Street`↔`St.`. **Sample D (§6.4) now expects rows 1–3 merged into one stop with 4 parcels (2+1+1)**; `5` vs `5a` still separate.
- Photo, PDF and Word import are live. **AC-06 and IMP-14 are superseded** by the cases below. Out-of-scope note in §1 for Photo/PDF/Word no longer applies.

**New acceptance criteria**
- AC-21 Import offers: Take photo, Photo or screenshot, File (PDF, Word, Excel, CSV, TXT, auto-detected), Paste text, Type manually.
- AC-22 Photo import supports multiple pages, shows the tip "Tip: Flat page, good light, whole list in frame. Neat block letters read best.", progress "Reading text… NN%" and a working Cancel. OCR runs on the device; lines with confidence < 70 are amber ("Hard to read. Check against the original"); "View original" shows the source image(s).
- AC-23 When OCR finds nothing usable or fails to load: "Couldn't read this list. Try a sharper photo in better light, or paste the text." The app stays usable.
- AC-24 After one successful photo import online, photo import works offline (airplane mode).
- AC-25 Legacy `.doc` shows "Old .doc files aren't supported. Save as .docx or PDF and try again."

### 10.1 Test cases

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| V2-STA-01 | Success by stops | Route: 10 stops (mix of 1–5 parcels); deliver 8, fail 2 (fail the two 5-parcel stops) → Stats Today | Tile shows "80%" with label "stops delivered" (not a parcel-based %); screen reader reads "80% stops delivered: 8 of 10 finished stops" | P0 |
| V2-STA-02 | Success by stops | 24 delivered, 1 failed | "96%" stops delivered | P1 |
| V2-STA-03 | Retry | Fail a stop → Retry not-done → deliver it | Counted once, as delivered (100% if it was the only stop) | P1 |
| V2-STA-04 | Partial / none | Only a partial stop (1 of 3 parcels) today; or no finished stops | Success shows "—" (partial isn't counted); no NaN | P1 |
| V2-STA-05 | Period | Failed stop yesterday, delivered today | Today 100%; This week 50% | P2 |
| V2-NRM-01 | Merge: Str. | Paste `Hauptstr. 5, Berlin 1x` / `Hauptstraße 5, Berlin 2x` / `Hauptstrasse 5 Berlin` | One stop, 4 parcels, address text shown as `Hauptstr. 5, Berlin` (first one); info "2 duplicate addresses merged" | P0 |
| V2-NRM-02 | Merge: ß/umlauts | `Müllerstraße 12` + `Muellerstrasse 12`; `Großbeerenstraße 5` + `GROSSBEERENSTR. 5` | Each pair merged | P0 |
| V2-NRM-03 | Merge: Street | `14 Baker Street` + `14 baker st.` | Merged | P1 |
| V2-NRM-04 | Merge: spacing/punctuation | `Torstraße 1, 10119 Berlin` + `  Torstraße  1 ,10119   Berlin ` + `Torstraße 1; 10119 Berlin!` | Merged | P1 |
| V2-NRM-05 | No false merge | `Hauptstr. 5` vs `Hauptstr. 5a`; `Hauptstr. 5` vs `Hauptweg 5`; `14 Baker St` vs `41 Baker St` | Not merged | P0 |
| V2-SRC-01 | Sources | Open Import | 5 sources in order: Take photo, Photo or screenshot, File, Paste text, Type manually; no "Coming soon" | P0 |
| V2-SRC-02 | Type manually | Tap Type manually → enter 2 addresses with Add stop → Continue | Review → start screen works as with pasted text | P1 |
| V2-OCR-01 | Printed photo | Print sample A (§6.1) in 14pt; Take photo (E1, E2) in good light → Read text | Tip shown; "Reading text… NN%" rises; ≥ 7 of 8 addresses correct; parcel counts detected; wrong lines mostly amber | P0 |
| V2-OCR-02 | Handwritten (block letters) | Write 6 addresses in neat block capitals with counts (`3x`) on white paper → photo | Most lines read; anything misread is amber or fixable in review; View original shows the photo, pinch-zoomable | P0 |
| V2-OCR-03 | Handwritten (cursive) | Same list in quick cursive | Expect poor results: either amber lines to fix, or the "Couldn't read this list…" message. No crash, no silent garbage without amber. Record accuracy for the cloud-provider decision | P1 |
| V2-OCR-04 | Blurry / dark | Shaky photo or dim room | Lower accuracy, amber flags; if nothing usable → "Couldn't read this list. Try a sharper photo in better light, or paste the text." | P1 |
| V2-OCR-05 | Multi-page | Take photo (page 1) → Add another page (page 2) → Add from gallery (page 3) → remove page 2 → Read text | Pages numbered 1–2 after removal; stops from both pages in page order; View original shows 2 pages | P0 |
| V2-OCR-06 | Screenshot | Screenshot of a WhatsApp/email list → Photo or screenshot | Text read correctly (small screenshots are upscaled) | P1 |
| V2-OCR-07 | Cancel | Start reading a 3-page list → tap Cancel during "Reading text…" | Returns to the photos step within ~1 s, pages kept, no error, no stops added; Read text works again afterwards | P0 |
| V2-OCR-08 | Cancel during first download | Fresh install, throttled network → Read text → Cancel during "Preparing text reader…" | Returns to photos step; next attempt still works | P1 |
| V2-OCR-09 | Offline after first use | Online: do one photo import. Then airplane mode (installed PWA, production build) → photo import again | Works offline; DevTools: `/ocr/*` served from service worker, `keyval-store` IndexedDB has `./eng.traineddata`, `./deu.traineddata` | P0 |
| V2-OCR-10 | Offline before first use | Fresh install → airplane mode → photo import | Clear "Couldn't read this list…" message (no endless spinner); paste/file import still work | P1 |
| V2-OCR-11 | Self-hosted | DevTools Network during first photo import | Worker, core and language files come from the app's own origin (`/ocr/…`); no requests to jsdelivr/unpkg | P1 |
| V2-OCR-12 | Edit clears amber | Edit an amber (hard-to-read) address | Amber flag for "hard to read" disappears (other flags may still apply) | P2 |
| V2-PDF-01 | Text PDF | Export sample B as PDF table from Word/Excel → File | Rows = stops; Qty column used as parcels; title line and repeated headers / "Page 1 of 2" not imported as stops | P0 |
| V2-PDF-02 | Text PDF list | PDF with one address per line (multi-page) | All lines, page order kept | P1 |
| V2-PDF-03 | Scanned PDF | Scan/print-to-PDF a photographed list (image only) → File | "Reading PDF page…" then "Reading text… NN%"; stops read via OCR with amber flags; View original shows the rendered page(s) | P0 |
| V2-PDF-04 | Mixed PDF | Page 1 text, page 2 scanned | Both pages' stops, in page order | P2 |
| V2-PDF-05 | Bad PDFs | Password-protected PDF; truncated/corrupt PDF | "This PDF is password-protected…" / "Could not open … may be damaged"; stays on Import | P1 |
| V2-DOC-01 | .docx list | Word doc with one address per paragraph (blank lines between) | One stop per non-empty paragraph, counts detected | P0 |
| V2-DOC-02 | .docx table | Word doc with table `Adresse | Pakete` plus a title paragraph | Table rows become stops with Pakete as parcels; title not imported | P1 |
| V2-DOC-03 | .doc rejection | Pick a legacy `.doc` file | "Old .doc files aren't supported. Save as .docx or PDF and try again."; no crash | P0 |
| V2-FILE-01 | Auto-detect | Rename a PDF to `list.txt`, a JPG to `list.dat`, an `.xlsx` to `list` | Each still imported as PDF / photo OCR / spreadsheet | P2 |
| V2-FILE-02 | Unsupported | A `.zip` or binary file | Clear "isn't a supported file" message | P2 |
| V2-SHR-01 | Share target | Android, installed production PWA: share a PDF / photo / text from Files, Gallery or WhatsApp to "Delivery Route" | App opens straight into Import with that file (or text in the paste box) | P2 |
| V2-PERF-01 | OCR performance | Mid-range Android (E1): 1-page photo, first run and second run | First run (incl. ~8 MB download on Wi-Fi) ≤ 30 s; later runs ≤ 10 s per page; UI stays responsive | P1 |
| V2-A11Y-01 | Accessibility | TalkBack/VoiceOver on photos step, reading screen, viewer | Remove-page buttons labelled "Remove page N"; progress announced (aria-live, progressbar); viewer Close is focused and reachable | P1 |

## 11. Cloud handwriting OCR (2026-12-13)

Setup: README "Cloud handwriting setup". Run with `npm run dev:all` (or the production build served by `npm start` with `SERVE_STATIC=true`). Cases marked **[key]** need a real Azure or Google key in `.env`; run them once per provider you plan to use. All others work with `OCR_PROVIDER=none` or a stopped server. Automated coverage (vitest, mocked providers): `server/providers/*.test.ts`, `server/app.test.ts`, `src/lib/ocr/cloud.test.ts`, `src/lib/ocr/engine.test.ts`, `src/lib/parse.test.ts` ("house number rule").

**New acceptance criteria**
- AC-26 With Settings → Handwriting reading = **Auto**, phone online and the server configured, photos are read by the cloud provider; the review screen shows "Read with: Cloud (Azure)" or "Read with: Cloud (Google)".
- AC-27 If the cloud is unreachable, times out or returns an error, the same photos are read on the phone, the notice "Cloud reading unavailable — reading on this phone instead." appears, and the review shows "Read with: This phone (cloud unavailable)". Cancel never falls back.
- AC-28 **On this phone only**, offline, or a server without a provider never uploads anything (no `/api/ocr` POST in DevTools).
- AC-29 Every address whose house number is missing or contains `+ ? # * ~ = ^ < > § $ % | \ !` is flagged amber, whatever engine read it (also for pasted/typed text).
- AC-30 API keys never reach the browser; the server never logs images or recognised text.

### 11.1 Test cases

| ID | Area | Steps | Expected | P |
|----|------|-------|----------|---|
| CLD-SET-01 | Settings | Settings → Handwriting reading | Options "Auto (cloud when available)" (default) and "On this phone only"; one-line note "Auto sends list photos to our secure reading service (EU) and deletes them after reading." Choice survives reload | P0 |
| CLD-ENG-01 | Cloud used **[key]** | Auto, online, server with provider → Take photo of a handwritten list → Read text | Progress "Uploading… NN%" then "Reading handwriting…"; review caption "Read with: Cloud (Azure)" / "Cloud (Google)" | P0 |
| CLD-ENG-02 | Accuracy **[key]** | Same handwritten lists as V2-OCR-02 / V2-OCR-03 (block letters and cursive), cloud vs "On this phone only" | Cloud gets clearly more addresses and house numbers right; record per-list accuracy in OCR_COMPARISON.md | P0 |
| CLD-ENG-03 | Device only | Set "On this phone only" → photo import | "Reading text… NN%"; caption "Read with: This phone"; DevTools: no `/api/ocr` request | P0 |
| CLD-ENG-04 | Offline | Auto, airplane mode (after one device OCR run) → photo import | Read on the phone, no notice, no `/api/ocr` request | P1 |
| CLD-ENG-05 | Not configured | Server running with `OCR_PROVIDER=none` → Auto → photo import | `/api/ocr/status` → `{"enabled":false,"provider":"none"}`; read on the phone without a notice | P1 |
| CLD-ENG-06 | No server | Only `npm run dev` (no OCR server) → Auto → photo import | Status check fails quietly; read on the phone without a notice; no long hang (status check gives up after ~4 s) | P1 |
| CLD-FB-01 | Fallback: network **[key]** | Start reading, then stop the OCR server during "Uploading…" (or DevTools → block `/api/ocr`) | Notice "Cloud reading unavailable — reading on this phone instead."; continues with "Reading text… NN%"; caption "This phone (cloud unavailable)" | P0 |
| CLD-FB-02 | Fallback: error | Server with a wrong key (`AZURE_VISION_KEY=x`) → photo import | Server answers 502 `provider_auth`; app falls back to the phone with the notice | P1 |
| CLD-FB-03 | Fallback: timeout | `OCR_TIMEOUT_MS=1` on the server **[key]** → photo import | Server 504 `provider_timeout`; app falls back with the notice | P2 |
| CLD-FB-04 | Cancel | Tap Cancel during "Uploading…" and during "Reading handwriting…" | Back to the photos step within ~1 s; no fallback, no notice, no stops added | P0 |
| CLD-IMG-01 | Downscale | Upload a 12 MP photo; DevTools → `/api/ocr` request size | Each page sent as JPEG ≤ 2000 px long side, typically 0.3–1 MB | P1 |
| CLD-FLAG-01 | Gartenweg + | Handwritten list with `Gartenweg 7` written so it reads as `Gartenweg +` (or paste `Gartenweg +, 10115 Berlin 2x`) | Amber "No house number found", even when the engine's confidence is high | P0 |
| CLD-FLAG-02 | Odd characters | Paste `Hauptstr. 1?`, `#4 Baker Street`, `Gartenweg 7+` | Each amber "House number looks wrong. Check against the original" | P1 |
| CLD-FLAG-03 | No false flags | Paste `Hauptstr. 5a`, `Torstraße 12-14`, `Am Markt 7/1, 10115 Berlin` | No house-number flag (a 5-digit postcode alone is not a house number) | P1 |
| CLD-FLAG-04 | Cloud threshold **[key]** | Cloud import of a messy list | Lines with provider confidence < 80 % amber "Hard to read"; tune `CLOUD_LOW_CONFIDENCE` if too many / too few | P2 |
| CLD-API-01 | Status | `GET /api/ocr/status` | 200 `{ "enabled": true/false, "provider": "azure" / "google" / "none" }` | P0 |
| CLD-API-02 | Token | `POST /api/ocr` without / with wrong `X-OCR-Token` | 401 `unauthorized`; provider not called | P0 |
| CLD-API-03 | Type | POST a PDF, a GIF, a text file renamed `.jpg` | 415 `unsupported_type` (checked by magic bytes) | P1 |
| CLD-API-04 | Size / count | One 11 MB image; 11 images; zero images | 413 `image_too_large`; 400 `too_many_images`; 400 `no_images` | P1 |
| CLD-API-05 | Rate limit | 31 POSTs within a minute from one IP | 31st gets 429 `rate_limited` with `Retry-After` | P1 |
| CLD-API-06 | Origin | POST with `Origin: https://evil.example` | 403 `forbidden_origin` | P1 |
| CLD-API-07 | Not configured | `OCR_PROVIDER=none` → valid POST | 503 `not_configured` with a readable message | P1 |
| CLD-PRIV-01 | Logs | Do several cloud imports, read the server console | One JSON line per request with provider, images, bytes, ms, status (and error code); no image data, no recognised text, no token, no keys | P0 |
| CLD-PRIV-02 | Keys | Built `dist/` and DevTools Sources: search for the Azure/Google key | Not found (only `OCR_ACCESS_TOKEN` is in the bundle, by design) | P0 |
| CLD-PRIV-03 | EU | Check Azure resource region / Google endpoint in `.env` | West Europe or Germany West Central / `eu-vision.googleapis.com` | P0 |
| CLD-PROD-01 | One process | `npm run build` → `SERVE_STATIC=true npm start` → open `http://localhost:8787` | App loads from the OCR server; photo import uses the cloud; reload on a sub-route still serves the app | P1 |

## 12. Import re-test after the 7 import fixes (2026-12-13)

Gate for sharing the test version with friends: no open blocker/major on import of pack formats 01–09, 12, 13
(`test-data/`), and the production smoke (§12.3) passes. Pack results: `test-data/README.md`.

### 12.1 Adversarial import regressions (over-filtering / wrong counts)

Run against `src/lib/parse.ts` (paste = `parseText`, files = `parseRows(parseCsv())`, then `mergeDuplicates` + `flagDraft`).
"Must" = a real address must never be silently dropped.

| ID | Input | Expected | 2026-12-13 |
|----|-------|----------|------------|
| ADV-01 | `Seitenstraße 4, 80331 München`; `Tourstraße 12, 10115 Berlin`; `Am Fahrerweg 3` | Kept as stops (word "Seite/Tour/Fahrer" inside a street name) | ✅ |
| ADV-02 | Lines `Lieferliste Tour 9`, `Seite 1 von 1`, `Tour 4711` around a real address | Only the address stays | ✅ |
| ADV-03 | `[14.12.26, 06:43] Dispo Kevin: Hauptstraße 5, 10827 Berlin 2x`; Android `14/12/2026, 06:43 - Kevin: …`; iOS with seconds | Prefix removed, address + count kept | ✅ |
| ADV-04 | `Hauptstraße 5 – 2 Pakete – klingeln` | 2 parcels, note `klingeln` | ✅ |
| ADV-05 | `Karl-Marx-Allee 90`, `12a`, `12 a`, `3-5`, `3 - 5`, `7/1` | Kept, no house-number flag; `5` ≠ `5a`, `3-5` ≠ `3`, `7/1` ≠ `7` (no merge) | ✅ |
| ADV-06 | `221B Baker Street, London NW1 6XE`; `12 rue de Rivoli, 75001 Paris`; CH/AT 4-digit postcodes | Kept | ✅ |
| ADV-07 | `Bergmannstraße 15, 10961 Berlin 10x`; CSV qty cell `10x` | 10 parcels | ✅ |
| ADV-08 | CSV `Street,No,Zip,City,Qty` (English, No right after Street) incl. `12a`, `3-5`, `7/1` | House numbers kept, Qty used | ✅ |
| ADV-09 | CSV `Qty,City,Zip,No,Street` (No *before* Street) | House number kept | ✅ fixed 2026-12-13 (No/Nr = house number when a Street column exists and values are house numbers, not 1..N) — QA re-check |
| ADV-10 | XLSX: merged title row, blank row, `#,Recipient,Street,No,Postcode,City,Qty`, footer `Seite 1 von 1` | 4 stops, title/footer not stops | ✅ fixed 2026-12-13 (footer rows dropped) — QA re-check |
| ADV-11 | CSV totals row `,,,,Gesamt,5` | Not a stop | ✅ fixed 2026-12-13 (Gesamt/Summe/Total rows dropped, no parcels) — QA re-check |
| ADV-12 | `Tour 3 – Kantstraße 30 2x`; `Tour 2: Hauptstraße 5`; `Route 1 Hauptstraße 5`; chat `Kevin: Tour 3 Kantstraße 30` | Kept (street + number present) | ✅ fixed 2026-12-13 (prefix stripped, address kept) — QA re-check |
| ADV-13 | `Torstraße 125 👉 2 Pakete`; `📦 Kantstr. 30 🔔 3x` | 2 / 3 parcels | ✅ fixed 2026-12-13 — QA re-check |
| ADV-14 | Chat-prefixed lowercase `unter den linden 77`, `hackescher markt 2`, `lindenhof 3, berlin`, `alt-moabit 101` | Kept (amber is fine) | ✅ fixed 2026-12-13 (kept; amber "Check: is this an address?" unless a street word like `markt` is present) — QA re-check |
| ADV-15 | `Hauptstraße 5 bitte klingeln`; `Torstraße 125 bis 12 Uhr`; `;`-separated paste `Hauptstraße 5, 10827 Berlin; klingeln` | Note split off | ✅ fixed 2026-12-13 — QA re-check |

### 12.2 Pack check

`npx tsc --noEmit` (+ `-p server`), `npm test`, `node scripts/verify-isolated.mjs` (own Vite on :5190, never :5173).
Compare `test-data/verify_results.json` with `ground_truth.csv` line by line, not just the summary.

### 12.3 Production smoke (static host, no `/api`)

`npm run preview:prod` (port 4173, or `PREVIEW_PORT`), headless Chrome/Edge via `test-data/cdp.mjs`. Stop the server after.

- [x] No console errors / exceptions during the whole run
- [x] Today empty state "No route yet"
- [x] Load sample route → next stop card, "0 / 18 parcels"
- [x] Stops tab: tick a stop → Done (1) + Undo snackbar → Undo → Done (0); Today Delivered → Undo restores progress
- [x] Settings: "Test version — data stays on your phone" badge; "Cloud reading not available on this version…"
- [x] Clear route → Import → paste `01_simple_paste.txt` → "10 stops · 24 parcels"
- [x] File import in prod bundle: 04 xlsx 23/39, 03 `;` 20/37, 05b 8/15, 06 15/26, 07 scanned 10/18 ("Read with: This phone"), 12 two photos 14/24, `.doc` error
- [x] Service worker `/sw.js` activated, scope `/`
- [x] `manifest.json` 200, name "Delivery Route", display standalone, icon 200
- Note: `/api/*` returns `index.html` (200, SPA fallback) on the static host; the app correctly treats cloud as unavailable.
