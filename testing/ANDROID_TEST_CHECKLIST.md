# Delivery Route Android: real-phone test checklist

**Session:** Tue 22 Dec 2026 · **Runs it:** founder · **Prepared by:** Tobias Klein (software-tester) · **Triage:** Tobias
**App:** `delivery-mobile` v0.1.0 (Expo SDK 58), package `com.deliveryroute.app` (placeholder)
**Time:** about 40 min for the core checks. Optional checks and the photo (OCR) checks add 10 to 15 min.
**Sprint link:** S1-09 / S1-10 in `NEXT_SPRINT.md`. Reference behaviour is the PWA in `delivery-app/`.

How to use this sheet: do the steps in order and tick **Pass** or **Fail** in each row. If something looks wrong, take a
screenshot (hold **Power + Volume down**), write one line in *Notes*, and keep going. Don't stop to debug anything.
Tobias turns the notes into bug reports afterwards (section 5).

---

## 1. Setup (Tobias + founder, before the session)

### 1.1 Pick the app build

| Build | When to use | What it can't do |
|---|---|---|
| **APK (preferred)** | The real test. The app runs on its own with no PC needed. | Photo import only works once Lukas's ML Kit module is included in the build |
| **Expo Go (fallback)** | If the APK isn't ready (sprint risk R3) | No photo import and no scanned PDFs. The PC must stay on. Killing the app or going offline means the app has to reload from the PC (see section 2, checks E and F) |
| **Dev / preview build with OCR** | Only for the checks marked **build only** in section 2, check O | — |

### 1.2 Route A: Expo Go (no build needed)

On the phone:
1. Install **Expo Go** from Google Play. Expo Go must support **SDK 58**. If it says "project is incompatible", use the APK route instead.
2. Create a free Expo account at expo.dev, or use the founder's existing one.

On the PC (PowerShell, Node 20 or newer):

```powershell
cd C:\Users\karmos\.cache\agent-serve\startup-crew\ses_785a40b270459ee0066501df\delivery-mobile
npm install
npx expo login            # same Expo account as on the phone
npx expo start --tunnel --go
```

- `--tunnel` works even when the phone and PC are on different networks (for example phone on mobile data). If it asks to install `@expo/ngrok`, answer **y**.
- `--go` matters. The project includes `expo-dev-client`, so without it `expo start` makes a **development-build** QR code that Expo Go can't open. If the QR still opens a "development build" error, press **`s`** in the terminal to switch to Expo Go, then scan again.
- In Expo Go, sign in with the same account. The project shows up under **Projects**, or you can scan the QR code from the terminal with Expo Go's **Scan QR code** button.
- The first load takes 30 to 90 s over the tunnel. Keep the PC awake and the terminal open for the whole session.

### 1.3 Route B: installable APK (EAS cloud build)

On the PC (one time, about 15 to 20 min of build time):

```powershell
cd ...\delivery-mobile
npm i -g eas-cli
eas login                                  # founder's Expo account
eas build -p android --profile preview     # standalone APK
```

On the phone:
1. Open the link or QR code that EAS shows → **Download** the `.apk`.
2. Android asks to allow "Install unknown apps" for Chrome (or Files) → **Allow** → **Install**.
3. If Play Protect warns "App not scanned" → **More details → Install anyway**. This is expected for test builds.
4. The app icon **Delivery Route** appears in the app drawer.

For the OCR **build only** checks, Lukas provides a separate build that includes `modules/mlkit-ocr`. A `preview`
build works on its own. A `development` build needs `npx expo start --dev-client` running on the PC.

> Expo Go and the APK keep **separate data**. Do the whole session in one of them.

### 1.4 Get the test files onto the phone (Tobias, the day before)

Files come from `delivery-mobile\test-data\` (same files as `delivery-app\test-data\`). The photos only exist in
`delivery-app\test-data\`.

| Method | How | Good for |
|---|---|---|
| **Google Drive (easiest)** | Upload the whole `test-data` folder into a Drive folder `DR-test`. In the app's file picker, open the ☰ menu → **Drive** → `DR-test`. | All files |
| **USB cable** | Phone set to "File transfer" → copy `test-data` into the phone's `Download\DR-test`. In the picker: ☰ → **Downloads**. | All files, works offline |
| **Email / WhatsApp to yourself** | Attach the files, open them on the phone, choose **Save to Downloads**. | A few files |
| **Photos (build only)** | Copy `08_printed_photo.jpg`, `09_handwritten_neat.jpg`, `10_handwritten_messy.jpg`, `12_multipage_p1.jpg`, `12_multipage_p2.jpg` into the phone's `Pictures\DR-test` (USB) or save them from Drive. They then show up in the gallery. | Photo import |

For the **paste** checks, the text has to be on the phone's clipboard. Open `01_simple_paste.txt` or `02_whatsapp_dispatch.txt`
in Drive or Files, long-press → **Select all → Copy**. Another option: send the text to yourself in WhatsApp and long-press → **Copy**.

### 1.5 Before you start

- [ ] Phone charged above 50%, **online** (Wi-Fi or mobile data), **location on**
- [ ] Google Maps installed (Waze optional)
- [ ] Phone font size at **default** (Settings → Display → Font size)
- [ ] Note the phone model and Android version (Settings → About phone): ______________________
- [ ] Build used: ☐ APK  ☐ Expo Go  ☐ OCR build · build date / version: ______________

---

## 2. Checklist

**Core checks** are not marked. Rows marked **(optional)** are only for when there's time left. Rows marked **build only** need the OCR build.

### A. First launch (2 min)

| # | Do this | Expected result | Result | Notes |
|---|---|---|---|---|
| A1 | Open the app for the first time | A short spinner, then the **Today** screen: "No route yet", a big blue **Import delivery list** button and **Load sample route**. No red error screen. | ☐ Pass ☐ Fail | |
| A2 | Tap **Stops**, **Stats** and **Settings** at the bottom | Stops: "No stops" + Import button. Stats: "No deliveries yet…". Settings: amber chip "Test version — data stays on this phone only", Theme **Auto**, Text size **Large**, Maps **Ask each time**, Undo **8 s**, "Delivery Route v0.1.0" at the bottom. | ☐ Pass ☐ Fail | |

### B. Sample route: navigate, tick, undo, Not done (10 min)

| # | Do this | Expected result | Result | Notes |
|---|---|---|---|---|
| B1 | **Today → Load sample route** | "0 / 18 parcels", "0 of 10 stops". NEXT STOP is badge **1**, "8 Paddington St, London W1U 5QH", "1 parcel", "318 m". "Then: 2 · 60 Marylebone High St". | ☐ Pass ☐ Fail | |
| B2 | Tap the **Stops** tab | "Remaining (10)" / "Done (0)". Order: Paddington, Marylebone High, Chiltern, Dorset, Blandford, Baker, York, Crawford, Seymour, Gloucester. | ☐ Pass ☐ Fail | |
| B3 | Today → **Navigate** | Sheet "Open in" with **Google Maps** and **Waze** only (no Apple Maps). Press the phone's **Back** → the sheet closes and nothing opens. | ☐ Pass ☐ Fail | |
| B4 | **Navigate → Google Maps** | Google Maps opens in driving directions to Paddington St, London. Switch back to Delivery Route → the same screen and the same stop. | ☐ Pass ☐ Fail | |
| B5 | **Navigate → Waze** | Waze opens with navigation to the same place. If Waze isn't installed, waze.com opens in the browser instead. Switch back → state unchanged. | ☐ Pass ☐ Fail | |
| B6 | Today → **Delivered** | A dark bar at the bottom: "✓ 8 Paddington St… delivered" with **UNDO**. The card shows "1 / 18 parcels". The next stop becomes **2 · 60 Marylebone High St**. | ☐ Pass ☐ Fail | |
| B7 | Tap **UNDO** within 8 s | Back to "0 / 18". Paddington is the next stop again. | ☐ Pass ☐ Fail | |
| B8 | **Delivered** again, then wait about 10 s | The bar disappears after about 8 s. Stops → **Done (1)** shows Paddington with a green "Delivered" tag. Tap its checkbox → it goes back to Remaining (no undo bar). Deliver it once more. | ☐ Pass ☐ Fail | |
| B9 | **Parcel counts:** Stops → the row "14 Baker St" (3 parcels) → tap the **▾ arrow** → tick **one** parcel box | 3 parcel boxes appear. After one tick, the row shows an amber "1 of 3" and stays in Remaining. The parcel count at the top goes up by 1. | ☐ Pass ☐ Fail | |
| B10 | Tick the other 2 parcels of Baker St | The row turns **Delivered** and moves to Done. Top count is now **4 / 18** (Paddington 1 + Baker 3). | ☐ Pass ☐ Fail | |
| B11 | **Not done:** Today → **Not done** | Sheet "Why not done? · Stop N" with 6 reasons: Not home, No safe place, Refused, Wrong address, Access problem, Other. Press **Back** → the sheet closes and the stop is unchanged. | ☐ Pass ☐ Fail | |
| B12 | **Not done → Not home** | Bar "✕ <address>: Not home" with UNDO. Today shows "· 1 failed". The next stop moves on. In Stops → Done the stop has a red "Not home" tag. | ☐ Pass ☐ Fail | |
| B13 | **Stop detail:** Stops → tap the address text of **40 Dorset St** | Stop screen: badge, "To do", distance, **Copy address**, **Call**, note "Ring twice", "PARCELS · 0 of 2 delivered". Tap Copy → toast "Address copied". Tap Call → the phone dialer opens with +442071234567 (**don't** call). Come back with Back. | ☐ Pass ☐ Fail | |
| B14 | Tap the **progress card** (top of Today) | Progress screen: the same numbers as Today (4 / 18 parcels, 1 failed), Remaining and Done lists, "to go (straight line)" in km. | ☐ Pass ☐ Fail | |
| B15 | On Progress tap **Finish route** | "Route summary": parcels delivered **4**, parcels not done **14**, stops delivered **2/10**, a duration, and a button "Retry 1 not-done stop". Note: there's no "Are you sure?" question (same as web). | ☐ Pass ☐ Fail | |
| B16 | Tap **Retry 1 not-done stop**, then go to Today | The route is open again and the failed stop is back in Remaining as To do. Delivered stops stay delivered. | ☐ Pass ☐ Fail | |
| B17 | **(optional)** Settings → Undo time **15 s** → deliver a stop | The undo bar stays about 15 s. Set it back to **8 s**. | ☐ Pass ☐ Fail | |

### C. Stats (2 min)

| # | Do this | Expected result | Result | Notes |
|---|---|---|---|---|
| C1 | **Stats → Today** | "parcels delivered" = the parcels count on Today (undone ticks **not** counted). "stops completed" = number of delivered stops. "stops delivered" % = delivered ÷ (delivered + failed). After the Retry the failed stop is open again, so expect **100%** and "No failed stops in this period". A bar at the current hour. Never "NaN" or "Infinity". | ☐ Pass ☐ Fail | |
| C2 | Switch to **This week** and **This month** | The same totals. The bar is on **Tue** (week) or day **22** (month). The "vs last week (0)" tile shows **—**. | ☐ Pass ☐ Fail | |
| C3 | Today → Not done → **Refused** on any stop → back to Stats | "NOT DONE REASONS" lists **Refused 1** and the % drops. | ☐ Pass ☐ Fail | |

### D. Import: every file type (14 min)

Start: **Settings → Clear route**. The dialog "Clear route" first → tap **Cancel** → nothing changes. Do it again → **Clear route** → toast "Route cleared", Today shows "No route yet", Stats still has your numbers.

Tip: on the "Check your stops" screen, **Back** (the button at the bottom of the screen) returns to the Import screen without creating a route. That lets you go through D4 to D12 one after another without clearing anything.

| # | Do this | Expected result | Result | Notes |
|---|---|---|---|---|
| D1 | **Paste:** copy all of `01_simple_paste.txt` (see 1.4) → Today → **Import delivery list** → **Paste from clipboard** → **Read list** | "Check your stops" says **10 stops · 24 parcels** and nothing amber. Umlauts look right (Torstraße, Schönhauser, München). Leopoldstraße shows **5** parcels and "Note: bei Nachbarn abgeben". | ☐ Pass ☐ Fail | |
| D2 | **Sort from a typed start:** Continue → "Where do you start?" → **Type an address** → `Alexanderplatz 1, 10178 Berlin` → keep **Shortest chain** and **Find addresses on the map** on → **Start route** | "Finding addresses… x / 11" counts up (about 15 s). Today: stop **1 = Alexanderplatz 1**, 0 m or a few metres away. The two **München** stops are **9 and 10** (stop 9 is about 500 km away). | ☐ Pass ☐ Fail | |
| D3 | **Sort from GPS:** Settings → Clear route → paste the same list again → Continue → **My current location** | Android asks for location permission → **While using the app** → "✓ Location found" → Start route. Stop 1 is the address **closest to where you are now**, and the two München stops are **next to each other** in the list. | ☐ Pass ☐ Fail | |
| D4 | **WhatsApp text:** Clear route → copy `02_whatsapp_dispatch.txt` → Paste from clipboard → Read list | **8 stops · 13 parcels**, nothing amber. No chat lines (greetings, timestamps, emojis) are listed as stops. Tap **Back**. | ☐ Pass ☐ Fail | |
| D5 | **CSV:** **File** → pick `03_manifest.csv` | **20 stops · 37 parcels**, 0 to check. Each stop has the person's name and the "Hinweis" in its Note. House number `12a` kept. Back. | ☐ Pass ☐ Fail | |
| D6 | **CSV German Excel:** File → `03_manifest_semicolon.csv` | The same **20 · 37**. Umlauts correct (no "Ã¼"-style garbage). Back. | ☐ Pass ☐ Fail | |
| D7 | **Excel:** File → `04_tour.xlsx` | **23 stops · 39 parcels**, blue note "2 duplicate addresses merged (parcels added up)." "Hauptstr. 5" has **3** parcels. Back. | ☐ Pass ☐ Fail | |
| D8 | **Word (paragraphs):** File → `05a_paragraphs.docx` | **8 stops · 13 parcels**. The heading and "Viele Grüße" are not stops. Back. | ☐ Pass ☐ Fail | |
| D9 | **Word (table):** File → `05b_table.docx` | **8 stops · 15 parcels**, 0 to check. Back. | ☐ Pass ☐ Fail | |
| D10 | **PDF with text:** File → `06_route_text.pdf` | **15 stops · 26 parcels**. The title and "Seite 1 von 1" are not stops. Back. | ☐ Pass ☐ Fail | |
| D11 | **Scanned PDF:** File → `07_scanned.pdf` | **APK / Expo Go without OCR:** a red message "This PDF is a scan (a picture of a list). Reading scans needs the full app build…". You stay on Import and the app doesn't crash. (OCR build: see O7.) | ☐ Pass ☐ Fail | |
| D12 | **Edge cases + amber lines:** File → `13_edge_cases.txt` | **8 stops · 49 parcels · 5 to check**, plus a blue note that 1 duplicate was merged (Alexanderplatz 1 → **3** parcels). **Amber** boxes with a reason on: Gartenweg ("No house number found"), Hauptstr. 1?, the line "10435", Oranienstraße ("Parcel count is 0. Set to 1, please check"), Bergmannstraße with **40** parcels ("Unusually many parcels"). "Tour 4711" and "Danke!" are not stops. | ☐ Pass ☐ Fail | |
| D13 | **Fix amber lines** (same screen): change Gartenweg to `Gartenweg 3, 10115 Berlin` · tap **🗑** on "10435" · on Oranienstraße tap **+** then **−** · tap **Add stop** and type `Sonnenallee 1, 12045 Berlin` | The Gartenweg box turns normal. The header updates live to **8 stops**, "**2** to check" (only Hauptstr. 1? and Bergmannstraße 40 stay amber; Oranienstraße turns normal after +/−). **−** is greyed out at 1 parcel. The new stop appears with 1 parcel. | ☐ Pass ☐ Fail | |
| D14 | Continue → **Type an address** `Alexanderplatz 1, Berlin` → Start route | The route starts. Today shows stop 1. If any address isn't found: toast "N addresses not found: placed at the end." | ☐ Pass ☐ Fail | |
| D15 | **Bad files:** Clear route → Import → File → `15_empty.txt`, then File → `16_old_word.doc` | Empty file: red "No addresses found. Put one stop per line…". .doc: red "Old .doc files aren't supported. Save as .docx or PDF and try again." No crash either time. | ☐ Pass ☐ Fail | |
| D16 | **200 stops:** File → `14_large_200_stops.csv` → scroll to the bottom → Continue → turn **Find addresses on the map OFF** → Start route | **200 stops · 416 parcels**. Scrolling the review list doesn't freeze. After Start: toast "No locations found. Kept your list order." Stops tab scrolls smoothly. Ticking stop 200 works. | ☐ Pass ☐ Fail | |
| D17 | **Photo tile** (APK / Expo Go without OCR): Settings → Clear route → Import → look at **Photo or screenshot** → tap it | The tile is greyed with a dashed border: "Needs the full app build (coming soon)". Tapping shows the red message "Reading photos needs the full app build…". No crash. | ☐ Pass ☐ Fail | |

### E. Data survives killing the app (4 min)

First load the sample route again (Today → Load sample route), deliver 2 stops, tick **1 of 3** parcels on Baker St, mark one stop **Not done → Not home**, and set Settings → Theme **Night**.

| # | Do this | Expected result | Result | Notes |
|---|---|---|---|---|
| E1 | Open the phone's **recent apps** view and **swipe Delivery Route away** (Expo Go: swipe Expo Go away). Reopen it. | The same route: the same delivered stops, Baker St still "1 of 3", "Not home" still there, Night theme still on, Stats unchanged. *(Expo Go: reopen the project from Expo Go → Projects. The PC must still be running.)* | ☐ Pass ☐ Fail | |
| E2 | Deliver a stop and **within 1 second** swipe the app away. Reopen. | That last delivery is still saved. | ☐ Pass ☐ Fail | |
| E3 | **(optional, APK)** Restart the phone → open the app | The route, ticks, settings and stats are unchanged. | ☐ Pass ☐ Fail | |

### F. Offline: airplane mode (4 min)

> **Expo Go:** while offline, don't kill or reload the app (it needs the PC to load). Check F5 is APK only.

| # | Do this | Expected result | Result | Notes |
|---|---|---|---|---|
| F1 | Turn on **Airplane mode** (check that Wi-Fi is off too) | Within about 3 s an amber banner at the top: "Offline. Ticks are saved on this phone." It doesn't cover any buttons. | ☐ Pass ☐ Fail | |
| F2 | Offline: **Delivered**, **Not done → Access problem**, then **UNDO**. Tap **Navigate → Google Maps**. | All ticks work. Maps opens (it may say no connection); switch back → the app is fine. | ☐ Pass ☐ Fail | |
| F3 | Offline import: Settings → Clear route → paste `01_simple_paste.txt` → Read list → Continue | The start screen says "Offline: list order will be kept" and the map switch is greyed out. Start route → toast "No locations found. Kept your list order." Stop 1 = **Alexanderplatz 1**, stop 10 = **Leopoldstraße 50**. Distances say "distance unknown". | ☐ Pass ☐ Fail | |
| F4 | Turn **Airplane mode off** | The banner disappears within about 3 s. | ☐ Pass ☐ Fail | |
| F5 | **(APK only)** Airplane mode on → swipe the app away → reopen → airplane mode off | The app opens offline with the route intact. | ☐ Pass ☐ Fail | |

### G. Android look and feel (6 min)

| # | Do this | Expected result | Result | Notes |
|---|---|---|---|---|
| G1 | **Night theme** (already on): look at Today, Stops, Stats, a "Not done" sheet, the undo bar, and Import → review with amber lines | Dark background everywhere. All text readable, amber lines still clearly amber, the status bar icons light. | ☐ Pass ☐ Fail | |
| G2 | Settings → Theme **Auto** → pull down quick settings → toggle Android **Dark theme** on/off | The app follows the phone right away. Leave it on **Day** afterwards. | ☐ Pass ☐ Fail | |
| G3 | **Rotation:** turn on auto-rotate, turn the phone sideways on Today and on a Stop screen | The app **stays upright** (portrait only, by design). Nothing reloads, nothing is lost. | ☐ Pass ☐ Fail | |
| G4 | **Back button:** open a Stop → Back → (back on list) · go to Stats tab → Back → (Today tab) · on Today → Back | Each Back goes one level up. On Today, Back closes the app to the home screen. Reopen → the route is still there. | ☐ Pass ☐ Fail | |
| G5 | **Back in the middle of an import:** Import → paste 01 → Read list → edit one address → press the phone **Back** | Today now (current behaviour): you're back on Today and the edits are lost without a warning. Note whether this would annoy a driver. | ☐ Pass ☐ Fail | |
| G6 | **Large text:** phone Settings → Display → **Font size: largest** (and Display size one step larger if offered). App Settings → Text size **Extra large**. Visit Today, Stops (open a 3-parcel row), a Stop screen, Stats (scroll to "Not done reasons"), Import review, and deliver once to see the undo bar. | Everything readable. **Navigate / Delivered / Not done** fully visible. Tab bar labels not cut off. The **UNDO** button visible. Nothing overlaps or runs off screen. Screenshot anything cut off. Set both back to normal afterwards. | ☐ Pass ☐ Fail | |
| G7 | **(optional)** Settings → **Left-handed** on → Stops | Checkboxes move to the left edge. Turn it off. | ☐ Pass ☐ Fail | |
| G8 | **(optional)** Settings → **Keep screen on** → leave Today alone longer than the phone's screen timeout | The screen stays on. Turn it off. | ☐ Pass ☐ Fail | |
| G9 | **(optional)** Settings → **Export history (CSV)** → share to Gmail or Drive → open on PC in Excel | The file has rows with time, type, status, address, reason. Check whether umlauts show correctly in Excel. | ☐ Pass ☐ Fail | |
| G10 | **Delete all data** → dialog → **Cancel** (nothing changes) → again → **Delete all** | Toast "All data deleted". Today empty, Stats "No deliveries yet…", settings back to defaults. | ☐ Pass ☐ Fail | |

### O. Photo import (OCR): **build only**, about 10 min

Only with Lukas's dev/preview build that includes ML Kit. Expected numbers are the **web app's** results (on-device
tesseract). ML Kit may differ a little. Record the actual numbers instead of failing on small differences.

| # | Do this | Expected result | Result | Notes |
|---|---|---|---|---|
| O1 | Import → **Photo or screenshot** | The tile is enabled: "Camera or gallery, several pages at once" → "Photos of your list" screen. | ☐ Pass ☐ Fail | |
| O2 | **Choose from gallery** → `08_printed_photo.jpg` → **Read list** | "Reading text…" with progress, then review: about **12 stops · 23 parcels**, few or no amber lines. Record the actual numbers: ____ | ☐ Pass ☐ Fail | |
| O3 | Back → Back → Photo → gallery: select **both** `12_multipage_p1.jpg` and `12_multipage_p2.jpg` → **Read 2 pages** | "Reading page 1 of 2…" then about **14 stops · 24 parcels**, note "1 duplicate address merged" (Sendlinger Straße 20 → 2 parcels). | ☐ Pass ☐ Fail | |
| O4 | **Take photo** → permission prompt → **Allow** → photograph a printed list (print `01_simple_paste.txt`, or photograph it on the PC screen) → Read list | The camera opens, the page thumbnail shows, and most of the 10 addresses are read. Anything misread is amber or easy to fix. | ☐ Pass ☐ Fail | |
| O5 | Handwriting: gallery `09_handwritten_neat.jpg`, then `10_handwritten_messy.jpg` | Neat: about **8 stops**, mostly right. Messy: many **amber** lines or "Couldn't read this list. Try a sharper photo…". No crash and no confident-looking garbage. | ☐ Pass ☐ Fail | |
| O6 | Add 3 pages → **Read 3 pages** → tap **Cancel** straight away · then remove one page with **✕** | Back on the photos screen within about 1 s with the pages kept and no error. After ✕ the pages renumber. | ☐ Pass ☐ Fail | |
| O7 | File → `07_scanned.pdf` | Instead of the "needs the full app build" message: about **10 stops · 18 parcels**. | ☐ Pass ☐ Fail | |
| O8 | Airplane mode on → Photo → `08_printed_photo.jpg` → Read list | Still works offline (on-device reading). | ☐ Pass ☐ Fail | |
| O9 | **(optional)** Deny camera permission (Android Settings → Apps → Delivery Route → Permissions → Camera → Don't allow) → Take photo | Red message "Camera permission denied. Allow it in Android settings, or choose photos from the gallery." | ☐ Pass ☐ Fail | |

### Session result

| | Count |
|---|---|
| Core checks passed / run | ____ / 52 |
| Optional checks passed / run | ____ / 5 |
| OCR (build only) passed / run | ____ / 9 |
| Screenshots taken | ____ |

Overall gut feeling (1 = unusable, 5 = would give to a driver tomorrow): ☐1 ☐2 ☐3 ☐4 ☐5
Biggest annoyance: _____________________________________________

---

## 3. Web (PWA) vs Android: feature by feature

Based on reading both codebases on 15 Dec. These shared files are **identical** in both apps, so parsing, amber flags,
sorting, ticking, undo and stats should behave the same: `parse.ts`, `geo.ts`, `stats.ts`, `progress.ts`, `routeOps.ts`,
`pdfLines.ts`, `fileKind.ts`, `sample.ts`.

| Feature | Web (PWA) | Android app | Verdict |
|---|---|---|---|
| Install | Browser → Add to Home Screen | APK (EAS preview) or Expo Go | Different |
| **Data after closing the app** | **Starts fresh on every open** (sessionStorage, founder rule AC-18b). Settings chip: "data is cleared when you close the app" | **Kept**: route, ticks, history, settings survive killing the app and rebooting (AsyncStorage). Chip: "data stays on this phone only" | **Different (deliberate?)**. Needs a founder decision, see risk 1 in the summary |
| Tabs (Today / Stops / Stats / Settings) and overlays (Import, Progress, Stop) | Yes | Yes, same layout and copy | Same |
| Back button | Browser history closes overlays | Hardware Back: closes sheet → overlay → returns to Today tab → exits app | Same intent, Android-specific |
| Import sources | 5 tiles: Take photo, Photo or screenshot, File, Paste, Type manually | 4 tiles: File, Photo or screenshot (camera is inside the photo step), Paste, Type manually | Different |
| "Paste from clipboard" button | No (long-press paste in the box) | Yes | Android only |
| Paste / TXT / CSV (`,` and `;`) / XLSX / DOCX parsing | Yes | Yes (same parser) | Same |
| Text PDF | pdf.js | Own `pdfText.ts` reader, same line logic | Same result expected (check D10) |
| Scanned PDF | OCR (tesseract) | Message "needs the full app build". ML Kit in the OCR build | **Missing** until the OCR build |
| Photo OCR | On-device tesseract + optional cloud | ML Kit on-device (native module not written yet) + optional cloud if the build has `EXPO_PUBLIC_OCR_API_URL` | **Missing** in Expo Go/APK; build only |
| Photo pages limit | No limit in code | Max 10 pages per import | Different |
| "View original" photo viewer on review | Yes | No | Missing |
| "Read with: Cloud / This phone" label | Yes | No (only a notice when cloud fails) | Missing |
| OCR mode setting | Always shown (Auto / On this phone only) | Toggle shown only when OCR + cloud are in the build | Different |
| Legacy `.doc` rejection | Yes | Yes, same message | Same |
| Share to app (from WhatsApp, Files) | Yes (installed PWA share target) | No (sprint item M6) | Missing |
| Review: amber flags, edit, ± parcels (1–99), remove, add, merge duplicates | Yes | Yes | Same |
| Start point: GPS or typed | Browser geolocation | Android permission dialog ("While using the app") | Same |
| Geocoding | Nominatim, cache per tab | Nominatim with app User-Agent, **cache kept forever** (until Delete all data) | Different |
| Sort: shortest chain / straight distance | Yes | Yes | Same |
| Maps handoff | https links for Google/Waze, `maps://` for Apple. **Apple Maps offered on Android** (dead link) | Native intents (`google.navigation:`, `waze://`) with https fallback. Apple Maps hidden on Android | Different (Android better) |
| Deliver / undo bar (5/8/15 s) / Not done reasons / per-parcel ticks / retry | Yes | Yes | Same |
| Finish route (no confirmation, open stops not counted as failed) | Yes | Yes | Same (both questionable, see bugs) |
| Stats today / week / month, success by stops, reasons | Yes | Yes | Same |
| Export CSV | Browser download | Android share sheet | Different, same content (both without UTF-8 BOM) |
| Clear route / Delete all data confirmations | Browser `confirm()` | Native dialog | Same |
| Theme Auto / Day / Night, Text size Large / XL, Left-handed, Undo time | Yes | Yes | Same |
| Keep screen on | Wake Lock API (some browsers unsupported) | expo-keep-awake (always works) | Same intent |
| Offline | Service worker shell, banner | Bundled in APK (Expo Go needs the PC to load), same banner text | Same in APK |
| Orientation | Portrait and landscape | **Portrait only** (`app.json`) | Different |
| Phone font size | Browser zoom | Follows Android font size **with no upper limit** on top of app XL | Different (risk) |
| Copy address / Call | Yes | Yes | Same |
| Language | English | English | Same (German comes later, D3) |

---

## 4. Severity guide

| Severity | Meaning | Examples for this app |
|---|---|---|
| **blocker** | Can't finish a route, data loss, crash, or the app won't install/start | APK won't install; crash on Import; ticks lost after killing the app; Navigate sends the driver to the wrong place; route sorted wrongly so stops are skipped |
| **major** | A feature is broken but there's a workaround, or the result is wrong in a way a driver would notice | A file type imports the wrong number of stops/parcels; Undo doesn't restore; stats count wrong; offline banner never appears; Waze doesn't open but Google Maps does |
| **minor** | Cosmetic, or a rare case with an easy workaround | Text cut off at the largest font; wrong toast text; Back loses review edits; slow 200-stop review |
| **nit** | Polish | Spacing, wording, icon alignment |

Priority for fixing before the 29 Dec review: all blockers, then majors on the import → route → navigate → tick → stats path.

---

## 5. Bug report template

**Founder quick note** (during the session, one line per problem in the *Notes* column is enough):

> Check # · what I did · what I expected · what happened · screenshot name

**Full bug report** (Tobias, after the session; same fields as `delivery-app/TEST_PLAN.md` §8 plus Android details):

```markdown
**Title:** [Area] Short description of the wrong behaviour
**ID / Check:** e.g. AND-BUG-007 / D7
**Severity:** blocker | major | minor | nit      **Priority:** P0 | P1 | P2
**Build:** APK (EAS build id / date) | Expo Go (SDK 58, commit) | OCR build (id)
**Phone:** model, Android version, font size + display size, app theme, app text size, online / offline / airplane
**Preconditions:** e.g. sample route loaded, 2 stops delivered, undo = 8 s, file 04_tour.xlsx from Drive
**Steps to reproduce:**
1.
2.
3.
**Expected:**
**Actual:**
**Reproducibility:** always | intermittent (x/10) | once
**Evidence:** screenshot / screen recording (Quick settings → Screen record), Expo terminal output or `adb logcat` excerpt if available
**Same on web (PWA)?** yes / no / not checked
**Data loss?** yes / no      **Workaround:**
**Notes:** suspected cause (file:line), related bugs
```

---

## 6. Known issues found while reading the code (check them on the phone)

| # | Where | What | Suggested severity | Check |
|---|---|---|---|---|
| K1 | `App.tsx:93-111`, `src/screens/Import.tsx:192-198, 369-411` | Pressing Back (hardware or the top-left arrow) during "Finding addresses…" closes Import, but `start()` keeps running and **still creates the route** with the rest unsorted | minor | Optional: D2, press Back during "Finding addresses" |
| K2 | `App.tsx:100-102` | Back on the review screen throws away all edits without asking (web behaves the same) | minor | G5 |
| K3 | `src/screens/Progress.tsx:86-90` + `src/state/store.ts:96-101` | "Finish route" has no confirmation. The hint says open stops "will count as not done", but they aren't marked failed, so Stats never counts them (same on web, TEST_PLAN FIN-05) | major | B15 |
| K4 | `src/lib/exportCsv.ts:22` + `src/screens/Settings.tsx:38` | CSV is written without a UTF-8 BOM, so umlauts may show as "Ã¼" in Excel (TEST_PLAN SET-05 expects a BOM; web is the same) | minor | G9 |
| K5 | `App.tsx:114-119` | Any toast (e.g. "Address copied", "Could not open Waze") replaces a pending **UNDO** bar, so the undo chance is lost | minor | Deliver, then tap Copy address on the next stop within 8 s |
| K6 | `src/lib/geocode.ts:63-66` | "Address not found" is cached **permanently** in phone storage. A one-off miss is never retried until Delete all data (the web cache dies with the tab) | minor | — |
| K7 | `README.md:10-13` vs `package.json:11` | README says `npx expo start` for Expo Go, but `expo-dev-client` is installed, so the QR targets a dev build. Needs `--go` or pressing `s` | minor (setup) | Section 1.2 |
| K8 | `src/screens/Stats.tsx:80, 105`, `App.tsx:204-207, 258` | Fixed sizes (tab bar 72 dp, chart labels height 20, reason label width 150, undo text one line) with no cap on Android font scaling, so text is likely to clip at the largest font | minor | G6 |
| K9 | `src/screens/Import.tsx:64-104` | The disabled Photo tile is styled as disabled but stays tappable and isn't announced as disabled to TalkBack | nit | D17 |
