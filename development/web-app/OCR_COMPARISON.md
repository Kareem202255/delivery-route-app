# OCR comparison protocol: on-device vs cloud handwriting reading

**Question:** Should "Auto (cloud when available)" become the default for reading delivery-list photos, with "On this phone only" kept as the offline fallback?

**Engines under test**

| Code | Engine | How it is selected in the app |
|---|---|---|
| `DEV` | tesseract.js on the phone (eng+deu), amber below confidence 70 | Settings → Handwriting reading → **On this phone only** |
| `AZ` | Azure AI Vision Read (Image Analysis 4.0), amber below confidence 80 | Settings → **Auto (cloud when available)**, server `OCR_PROVIDER=azure` |
| `GG` | Google Cloud Vision DOCUMENT_TEXT_DETECTION, amber below confidence 80 | Settings → **Auto (cloud when available)**, server `OCR_PROVIDER=google` |

The server can use only one cloud provider at a time, so `AZ` and `GG` are separate runs with a server restart in between. If only one key is available, run `DEV` against that one cloud engine. That still answers the question.

**Effort:** about 1 day to collect photos and write ground truth, and about 1 day to run and score (15 lists × 3 engines).

---

## 1. Test set

### 1.1 Size and mix

Use **15 lists** (minimum 10, maximum 20) with about **8–12 stops each**, which gives roughly 150 stops in total. With that many stops, a 20-point difference is clear, and each wrong house number can be checked individually.

Every list must cover at least one row of the matrix below. The minimum counts add up to more than 15 because one list can cover several conditions (for example, cursive on crumpled paper).

| Dimension | Values (minimum lists per value) |
|---|---|
| Writing style | neat block letters (3), cursive (3), mixed print and handwriting (3), fully printed or typed (2) |
| Pen | ballpoint (5), marker or felt-tip (3), pencil (1, optional) |
| Paper | lined (4), unlined (4), crumpled or folded (3), squared/notebook (1) |
| Lighting | daylight or good indoor light (8), low light / van interior at dusk (4), flash glare (1) |
| Angle | flat, top-down (8), angled about 30° or more (4), partly cut off at the edge (1) |
| Camera | the drivers' typical phone (all), plus an older or low-end phone for 3–4 lists |

The lists must also include these content traps, spread across the set:

- **House numbers that OCR confuses:** 1/7 (European 7 with a crossbar), 4/9, 5/6, 0/6, and 7 written so it could become `+` or `T`. *Known on-device miss: "Gartenweg 7" read as "Gartenweg +" with no amber flag.*
- House-number suffixes and ranges: `12a`, `12 A`, `3-5`, `14/2`.
- Umlauts and ß: `Müllerstraße`, `Schloßallee`, `Grüner Weg`.
- Abbreviations: `Str.`, `str.`, `Pl.`, `Hauptstr.`
- Parcel-count formats: `3 Pakete`, `3x`, `x3`, `1 Paket`, and no count at all (the default should be 1).
- Notes: `klingeln`, `bei Nachbar Nr. 14` (a number inside a note must not become the house number), `Hinterhaus`, `nicht vor 10 Uhr`.
- Postcodes with a leading zero (`01067 Dresden`), and lines with no postcode or city.
- One crossed-out line and one line squeezed into the margin.

### 1.2 Collection (consent and privacy)

1. **Do not use real customer addresses.** Preferred: write lists by hand from a **fake address sheet**. Use real Berlin, Hamburg and Dresden street names and postcodes with made-up numbers (real streets keep the parser realistic) and no person names.
2. Ask 3–5 different people to handwrite them, ideally drivers, because handwriting variety matters more than list count. Get **written consent** (one line is enough: "I agree that photos of my handwriting are used to test the app and stored for up to 6 months"), and record it in `consent.csv` (`writer_id, date, signed_by`).
3. If real used lists are donated, **redact names, phone numbers and door codes** with a thick black marker *before* photographing. Never store unredacted photos. Change the house numbers on a photocopy or rewrite the list.
4. Photograph each list **once**, using the in-app **Take photo** button on the test phone, or the stock camera app at its default settings. Do not edit, crop or filter the photo. Save the original JPEG.
5. Strip GPS EXIF from the photos before sharing (Windows: right-click → Properties → Details → "Remove properties").
6. Store the photos in a private shared folder, not in the repository.

### 1.3 Naming convention

```
L{NN}_{style}_{pen}_{paper}_{light}_{angle}_{phone}.jpg
```

| Field | Values |
|---|---|
| `NN` | 01–20 |
| `style` | `block`, `cursive`, `mixed`, `print` |
| `pen` | `ball`, `marker`, `pencil` |
| `paper` | `lined`, `plain`, `crumpled`, `grid` |
| `light` | `good`, `low`, `glare` |
| `angle` | `flat`, `angled`, `cut` |
| `phone` | short model tag, e.g. `a54`, `ip11` |

Example: `L07_cursive_ball_crumpled_low_angled_a54.jpg`. Multi-page lists add `_p1`, `_p2`. The `list_id` is the `L{NN}` prefix.

### 1.4 Ground truth (`ground_truth.csv`)

Write it from the **paper** (or the fake address sheet), never from any OCR output. UTF-8, comma-separated, one row per stop in the order written.

```csv
list_id,line_no,street,house_no,postcode,city,parcels,note
L01,1,Hauptstraße,12,10115,Berlin,3,
L01,2,Gartenweg,7,10115,Berlin,1,klingeln
L01,3,Müllerstraße,14a,13353,Berlin,2,bei Nachbar Nr. 16
L01,4,Schloßallee,3-5,,,1,Hinterhaus
```

Rules:

- Write `street` as it should be read (written `Hauptstr.` becomes `Hauptstraße`), because the matching rules in section 2.2 accept both.
- `parcels` = 1 when no count is written.
- Leave `postcode` and `city` empty when they are not on the paper.
- Crossed-out lines are **not** stops. List them in a separate `excluded.csv` (`list_id, description`) so that a stop created from one counts as a false stop.
- A second person checks the ground truth for 3 lists against the paper. Any disagreement means the whole file gets re-checked.

---

## 2. Metrics

### 2.1 Definitions

A **stop** is one ground-truth row. A **detected line** is a draft stop that the review screen shows before any correction.

| # | Metric | Definition | Notes |
|---|---|---|---|
| M1 | Line detection rate | ground-truth stops that have a matching draft line ÷ all ground-truth stops | Also count **false stops**: drafts with no ground-truth row (noise, crossed-out lines, a split line). |
| M2 | Street exact match | matched stops whose street equals ground truth (after 2.2) ÷ all stops | |
| M3 | **House number exact match** (critical) | matched stops with an exactly equal house number ÷ all stops | `12` vs `12a` is **wrong**. A missing house number is wrong. |
| M4 | Postcode match | stops with a postcode in ground truth whose postcode is exactly equal ÷ those stops | All 5 digits, including a leading 0. |
| M5 | Parcel count match | matched stops with an equal parcel count ÷ all stops | |
| M6 | **Stop fully correct** | stops where street, house number, postcode (if present), city (if present) and parcels are **all** correct **and** the line is not amber ÷ all stops | This is the share of stops the driver does not need to touch. Notes are excluded here and scored separately in M6b. |
| M6b | Note match | stops with a note whose note keeps the key word (`klingeln`, `Nachbar`, …) ÷ stops with a note | Loose match only. |
| M7 | **Dangerous errors** | stops where the **house number, street or postcode is wrong** and the line is **not amber** | Report the count and list every case. A wrong house number that is not flagged is the worst case, because the driver goes to the wrong door. |
| M8 | False amber | stops flagged amber where everything is in fact correct ÷ amber stops | Too much amber trains drivers to ignore it. |
| M9 | Time per list | seconds from tapping the read button until the review screen is fully shown | Use a stopwatch or a screen recording (preferred). |
| M10 | Driver correction time | seconds from the review screen opening until the tester confirms a list that matches ground truth | Also record the **number of edits**. |
| M11 | Cloud cost per list | number of images sent × provider price per image | One image is one billable call for both providers. Check current list prices on the [Azure AI Vision pricing page](https://azure.microsoft.com/pricing/details/cognitive-services/computer-vision/) and the [Google Cloud Vision pricing page](https://cloud.google.com/vision/pricing). Both are around US$1.50 per 1,000 images at low volume, and Google gives the first 1,000 per month free. Multiply by expected lists per driver per day to get a monthly figure. |

### 2.2 Matching rules (apply the same way to every engine)

- Ignore case and leading or trailing whitespace. Treat several spaces as one.
- `Str.`, `str.`, `Strasse` and `Straße` are equal. `Pl.` equals `Platz`.
- **`ß` vs `ss`: equal. `ue` vs `ü`: equal.** Navigation apps tolerate both.
- A missing or wrong umlaut that changes the letters (`Muller` for `Müller`) counts as a **street error**, but not as a dangerous error unless navigation would resolve it to a different street. Note such cases.
- House number: equal after removing spaces and comparing case-insensitively (`12 A` = `12a`). Nothing else counts as equal. `7` vs `+`, `1` vs `7`, and `14/2` vs `142` are all wrong.
- A number that moves from the note into the house number (`bei Nachbar Nr. 16` becoming house number 16) is a house-number error.

### 2.3 What counts as amber

A stop is amber if the review screen shows the amber/unclear marker on it before any edit. This includes the parser flagging an empty or unparseable address. Lines the app marks as empty count as amber.

---

## 3. Procedure

### 3.1 Fixed setup (write it in the results header)

- **Device:** one mid-range Android phone, the same model drivers use most. Record the model, OS version, browser and app version (the footer says "Delivery Route v1"; also record the build or commit date). Optional second pass of `DEV` only on an old low-end phone, because on-device speed varies most by phone.
- **Same photos for every engine:** always import the saved originals through **Import → Photo or screenshot** (gallery). Do not re-photograph per engine. Live camera capture is used once, during collection only.
- **Network:**
  - Main runs: good Wi-Fi.
  - Network check: repeat **3 lists** on a mobile connection with weak signal, or with DevTools throttled to "Slow 4G" or "3G" on a cabled phone. Record only M9 and whether the cloud failed.
  - Offline check: with the phone in **airplane mode** and Auto selected, run 2 lists. Expected result: the phone engine reads them with no error and the review caption shows "Read with: This phone". When the phone knows it is offline, the app skips the cloud, so there is no "(cloud unavailable)" suffix. That suffix only appears when a cloud call was attempted and failed (for example, weak signal or a server error during the network check). This must work, because it is the fallback.
- **Server:** the founder's server with `OCR_PROVIDER` set, `OCR_ACCESS_TOKEN` set, and an EU endpoint (see `.env.example`). Open `/api/ocr/status` in a browser before each cloud run and confirm `{"enabled":true,"provider":"azure"}` (or `"google"`).

### 3.2 Avoiding learning bias

The tester learns each list, which makes later corrections faster. To even this out:

- Alternate the engine order per list. Odd lists go `DEV → cloud`, even lists go `cloud → DEV`. If you test both clouds, rotate through `DEV/AZ/GG`.
- Read speed and accuracy (M1–M9) are not affected by order. Only M10 (correction time) is. If two testers are available, give each tester a different engine for the same list.

### 3.3 Steps per list and engine

1. Settings → Handwriting reading → choose the engine's option (table at top). For cloud runs, confirm the server provider first (3.1).
2. In the app, clear any current route if needed: Settings → **Clear route** (this keeps history).
3. Import → **Photo or screenshot** → select the list's photo(s). Start the stopwatch or screen recording on the read tap.
4. Stop the timer when the review screen is fully shown. Record M9.
5. **Check the caption "Read with: …"**:
   - `DEV` run: it must say "This phone".
   - Cloud run: it must say "Cloud (Azure)" or "Cloud (Google)". If it says "This phone" or "(cloud unavailable)", **the run is void**. The app fell back to the phone, sometimes without telling the driver (for example, when the server has no provider configured). Fix the server and repeat.
6. **Take a screenshot of the review screen before touching anything**, scrolling to capture every line. Name it `{list_id}_{engine}_raw_{n}.png`. These screenshots are the evidence for M1–M8.
7. Start the M10 timer. Correct every line to match ground truth, using the paper as the reference, the way a driver would. Count the edits. Confirm the list, then stop the timer.
8. Note anything unusual in the `notes` column: errors, a spinner hanging longer than 20 seconds, wrong page order, and similar.
9. For cloud runs, record the number of images sent (the number of pages).

### 3.4 Scoring

Score from the raw screenshots into `results.csv`, one row per stop and engine:

```csv
list_id,line_no,engine,detected,street_ok,house_ok,postcode_ok,city_ok,parcels_ok,note_ok,amber,read_as
L01,2,DEV,1,1,0,1,1,1,1,0,"Gartenweg +, 10115 Berlin"
```

Use `1`, `0`, or empty (not applicable). In a spreadsheet, M6 is `street_ok * house_ok * (postcode_ok or n/a) * (city_ok or n/a) * parcels_ok * (1 - amber)`, and M7 is `amber = 0 AND (house_ok = 0 OR street_ok = 0 OR postcode_ok = 0)`. Add one row per **false stop** with `line_no = FS1`, `FS2`, ….

Score every engine's screenshots in one sitting, with the same person if possible.

---

## 4. Results template

### 4.1 Header

| Field | Value |
|---|---|
| Date(s) | |
| Tester(s) | |
| Phone / OS / browser | |
| App build | |
| Server provider(s) and region | Azure ______ / Google EU endpoint |
| Network for main runs | |
| Lists scored / total stops | |

### 4.2 Per list (copy for each list)

**L__ — `filename.jpg`** — stops: __ — conditions: ____

| Metric | DEV | AZ | GG |
|---|---|---|---|
| Read with (caption) | This phone | Cloud (Azure) | Cloud (Google) |
| Lines detected / stops | /  | /  | /  |
| False stops | | | |
| Street correct | | | |
| House number correct | | | |
| Postcode correct | | | |
| Parcels correct | | | |
| Stops fully correct | | | |
| **Dangerous (wrong, not amber)** | | | |
| Amber total / false amber | / | / | / |
| Read time (s) | | | |
| Correction time (s) / edits | / | / | / |
| Images sent / cost | n/a | | |
| Notes (worst error, quoted) | | | |

### 4.3 Summary (all lists)

| Metric | DEV | AZ | GG | Target for the cloud |
|---|---|---|---|---|
| M1 Line detection rate | % | % | % | ≥ 97% |
| False stops (total) | | | | ≤ DEV |
| M2 Street exact | % | % | % | |
| M3 **House number exact** | % | % | % | ≥ 95% |
| M4 Postcode | % | % | % | |
| M5 Parcels | % | % | % | |
| M6 **Stop fully correct** | % | % | % | ≥ DEV + 20 points |
| M6b Note match | % | % | % | |
| M7 **Dangerous errors (count)** | | | | 0 (see rule) |
| M8 False amber rate | % | % | % | ≤ 30% |
| M9 Read time, median / worst (s) | / | / | / | median ≤ 8 s on Wi-Fi |
| M10 Correction time per list, median (s) | | | | ≤ DEV |
| M11 Cost per list (US$) / per month at expected volume | 0 | | | founder decides |
| Offline fallback works (2/2) | n/a | ✓/✗ | ✓/✗ | must be ✓ |

Break M6 and M7 down by condition (cursive, low light, angled, marker, crumpled) in a short extra table. That shows where the phone engine is still good enough offline.

**Dangerous-error log** (every M7 case, all engines):

| list_id | line | engine | truth | read as | why it was not amber (confidence if visible) |
|---|---|---|---|---|---|
| L01 | 2 | DEV | Gartenweg 7 | Gartenweg + | |

---

## 5. Decision rule

Adopt **Auto (cloud)** as the default, with **On this phone only** as the offline fallback, if **all** of these hold for the better cloud engine:

1. **Stop fully correct (M6) improves by at least 20 percentage points** over `DEV`.
2. **Dangerous errors (M7) are at or near 0:**
   - **0** across the set: passes.
   - **1** case: passes only if a parser or flagging fix that would have caught it is filed and confirmed by a unit test. The "Gartenweg +" type, where a house number contains no digit, should always be amber regardless of OCR confidence.
   - **2 or more**: fails, whatever M6 says.
3. **House number exact (M3) is at least 95%**, and line detection (M1) is at least 97%.
4. **False amber (M8) is no higher than `DEV`'s**, or no higher than 30%.
5. Median read time on Wi-Fi is no more than 8 seconds, there are no voided runs from unexplained failures, and the **offline fallback check passes**.
6. The founder accepts the cost per month at expected volume.

Other outcomes:

- **Choosing between Azure and Google:** pick the engine with fewer dangerous errors. If tied, pick higher M6. If within 3 points, pick the cheaper one or whichever key the founder already has.
- **Cloud wins on M6 but fails rule 2:** do not change the default. Fix the flagging first (raise the amber threshold for the house number, or flag any house number without a digit), then re-score the **same screenshots** after re-running the affected lists. Do not collect new photos.
- **Cloud does not reach +20:** keep "On this phone only" as the default. Offer "Auto" as opt-in only if it is clearly better on cursive or low-light lists.
- **Whatever the outcome:** if `DEV` has any dangerous errors, file each one as a **blocker** bug for the on-device path, because the phone engine stays the offline fallback.

Severity guide for findings: **blocker** = an unflagged wrong house number, street or postcode, or a cloud run silently falling back with no caption. **major** = a missed line, false stop, or wrong parcel count that is not amber. **minor** = too much amber, or a slow read (> 15 s). **nit** = note text garbled while its meaning is kept.

---

## 6. What the founder must provide

1. **The photos:** 15 (10–20) list photos following section 1 (fake or redacted addresses, consent recorded), plus the matching `ground_truth.csv`, or the paper lists so QA can write it.
2. **A cloud key configured on the server** (in `.env`, never in the app or the repository):
   - Azure: `OCR_PROVIDER=azure`, `AZURE_VISION_ENDPOINT` (EU region resource with Image Analysis 4.0) and `AZURE_VISION_KEY`, **and/or**
   - Google: `OCR_PROVIDER=google` and `GOOGLE_VISION_API_KEY` (restricted to the Cloud Vision API; the EU endpoint is the default).
   - `OCR_ACCESS_TOKEN` set and built into the test app. Without it, cloud OCR stays off and Auto silently uses the phone.
   - With both keys: permission to restart the server to switch `OCR_PROVIDER` between runs.
3. **One test phone** like the drivers' (and an old one, optionally), plus the app URL or build.
4. **Expected volume** (lists per driver per day × drivers) to turn cost per list into a monthly cost, and a **budget ceiling**. A full test run uses about 45–100 cloud calls, which fits inside the free tier or costs under US$1.
5. **Rough timing:** about 0.5 day of the founder's time for photos and consent, and about 2 days of QA time to run and score.
