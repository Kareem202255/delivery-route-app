# Import test-data pack

Hand-testing pack for every import type of the delivery app. **All data is synthetic**: recipient names are made up
(`Anna Testmann`, `Ben Beispiel` …), phone numbers are dummies, and the addresses are real *public* streets with
real postcodes in Berlin and Munich so that "Find addresses on the map" (geocoding) can work.

The photos are computer-rendered (system fonts *Segoe Print* / *Ink Free* on canvas). They are **not** a substitute
for real phone photos of real handwriting: for the OCR comparison we still need 5–10 genuine photos from the founder
(different pens, light, paper, angles).

## How to use in the app

Open the app (`npm run dev` → http://localhost:5173, or on the phone), tap **Import**, then:

| Source tile in the app | Use for |
|---|---|
| **Paste text** box → *Read list* | open the `.txt` in Notepad, select all, copy, paste |
| **File** (PDF, Word, Excel, CSV or TXT) | `.csv`, `.xlsx`, `.docx`, `.pdf`, `.doc`, `.txt` |
| **Photo or screenshot** (gallery, several at once) | `.jpg` files; for `12_*` select **both** pages in one go |

On the review screen ("Check your stops") compare the header line `N stops · M parcels · K to check` and the amber
lines with the **Expected** column below. To test photos on a phone, copy the `.jpg` files to the phone's gallery.
For photos the reading mode matters (Settings → text reading: on this phone / auto with cloud). The numbers below
were measured **on this phone** (on-device tesseract) mode.

## Files, purpose and expected result

"Expected" is what a driver needs (the target). "App today" is what the current code produced on 2026-12-13 in the
QA re-test after the 7 import fixes (see *Verification* below). ✅ = matches, ⚠️ = differs but acceptable /
known OCR limit, ❌ = differs.

| File | What it tests | How | Expected | App today |
|---|---|---|---|---|
| `01_simple_paste.txt` | one stop per line; `— 2 Pakete`, `3x`, `Pakete: 2`, `5 Stück`, no count (=1), notes `(klingeln)`, `Hinweis: Abstellgenehmigung Garage` | Paste | 10 stops, 24 parcels, 0 amber, notes on lines 5, 6, 8, 10 | ✅ 10 / 24 / 0 amber, notes ok, trailing dashes gone |
| `02_whatsapp_dispatch.txt` | WhatsApp export with timestamps, greetings, emojis, a blank line, addresses without city (= Berlin) | Paste | 8 stops, 13 parcels; the 5 chat lines ignored (or at least amber) | ✅ 8 / 13 / 0 amber; all chat lines dropped, prefix removed from Warschauer Str. 33 |
| `03_manifest.csv` | comma CSV, quoted cells with commas, columns `Name, Straße, Hausnummer, PLZ, Ort, Pakete, Hinweis` | File | 20 stops, 37 parcels, 0 amber, name + Hinweis in the note | ✅ 20 / 37 / 0 amber, house numbers (incl. `12a`) kept, name + Hinweis in note |
| `03_manifest_semicolon.csv` | same data, German Excel style: `;`, umlauts, UTF-8 BOM | File | same as above | ✅ same; BOM and umlauts fine |
| `04_tour.xlsx` | title row + blank row above the header, `Nr` and `Qty` columns, duplicates in different spelling: row 4 `Hauptstr. 5` + row 15 `Hauptstraße 5`, row 8 `Bergmannstraße 15` + row 18 `Bergmannstrasse 15` (ß/ss) | File | 23 stops, 39 parcels, 2 merges (Hauptstraße 5 → 3 parcels, Bergmannstraße 15 → 3 parcels), 0 amber | ✅ 23 / 39 / 0 amber, 2 merges (3 + 3 parcels); `Nr` ignored; names only in the note |
| `05a_paragraphs.docx` | Word, one stop per paragraph, heading and greeting line | File | 8 stops, 13 parcels; heading + "Viele Grüße" appear as 2 amber lines to delete | ✅ 8 / 13 / 0 amber: heading and greeting are now dropped entirely |
| `05b_table.docx` | Word table with header `Empfänger, Adresse, PLZ, Ort, Pakete, Hinweis` | File | 8 stops, 15 parcels, 0 amber | ✅ |
| `06_route_text.pdf` | text PDF (landscape), title, table of 15 stops, footer `Seite 1 von 1` | File | 15 stops, 26 parcels, 0 amber; title + footer ignored | ✅ |
| `07_scanned.pdf` | image-only PDF (no text layer) → OCR | File | 10 stops, 18 parcels | ✅ 10 / 18, title dropped, ß correct on all lines. Minor: `Müllerstraße 30` read as `Millerstraße 30`, not amber |
| `08_printed_photo.jpg` | printed list on warm paper, rotated 3°, shadow | Photo | 12 stops, 23 parcels | ✅ 12 / 23, 12/12 exact, title dropped |
| `09_handwritten_neat.jpg` | block letters (Segoe Print), lined paper, 8 stops | Photo | 8 stops, 15 parcels | ✅ 8 / 15, no junk lines; text in capitals as written, `Ü` read as `U` on 5 lines |
| `10_handwritten_messy.jpg` | messy script (Ink Free), jitter, rotation, crossed-out `Müllerstr. 30`, a `7` drawn like `+` (Gneisenaustr.), specks | Photo | 7 stops, 13 parcels; crossed-out line must not be a stop; unclear lines amber | ⚠️ as expected for messy writing: 6 stops, **all amber** (correct warning), 3/8 recognisable, crossed-out line not a stop |
| `11_blurry_lowlight.jpg` | same list as 08, dark + blurred + noisy | Photo | most lines amber, "hard to read" banner | ✅ (warning) all 12 lines amber; only ~5 of 12 recognisable |
| `12_multipage_p1.jpg` + `12_multipage_p2.jpg` | 2-page list, pages "Seite 1 von 2 / 2 von 2", `Sendlinger Straße 20` on both pages | Photo (both) | 14 stops, 24 parcels, 1 merge (Sendlinger Straße 20 → 2 parcels), footers ignored | ✅ 14 / 24, 1 merge, title + footers dropped, 15/15 streets exact. Minor: city read `Munchen` / `Miinchen` on 4 lines |
| `13_edge_cases.txt` | blank and whitespace-only lines, duplicate in lower case, `Gartenweg` (no number), `Hauptstr. 1?`, postcode only, ~400-char note, junk `Tour 4711` / `Danke!`, `Pakete: 0`, `40x`, phone number | Paste | 8 entries, 49 parcels; Alexanderplatz merged (3 parcels); amber: Gartenweg, Hauptstr. 1?, 10435, Bergmannstraße 40x, Pakete: 0; Tour 4711 and Danke! not stops (or amber) | ✅ 8 / 49, merge ok, exactly those 5 amber (`Pakete: 0` → 1 + "Parcel count is 0"), `Tour 4711` / `Danke!` dropped |
| `14_large_200_stops.csv` | 200 generated unique stops (performance) | File | 200 stops, 416 parcels, 0 amber, 0 merges, review list stays smooth | ✅ parsed in 5 ms. Geocoding takes about 1 s per address (~3.5 min): use *Skip* if needed |
| `15_empty.txt` | empty file (0 bytes) | File | error "No addresses found…" | ✅ (0 drafts → app shows the error) |
| `16_old_word.doc` | fake legacy Word file (OLE header `D0 CF 11 E0`) | File | error "Old .doc files aren't supported…" | ✅ |

`ground_truth.csv` has one row per expected stop: `file, line_no, street, house_no, postcode, city, parcels, note,
expect_flag`. `line_no` is the line in the text file, the spreadsheet row, or the visual line on the image/PDF
(title = line 1). `parcels = 0` means "must not become a stop" (crossed out / junk). `Berlin (implied)` = no city
given, the driver means Berlin. The 200-stop file has one summary row (see the generator, seed 4711).

## Regenerate and verify

From `delivery-app/` (needs Chrome or Edge; set `CHROME_PATH` if it isn't found):

```powershell
node test-data/generate.mjs        # rebuilds every file + ground_truth.csv (deterministic)
node scripts/verify-isolated.mjs   # runs all files through the app's own import code, own Vite on :5190
node scripts/verify-isolated.mjs 04  # just one case
node test-data/verify.mjs          # same, but reuses a dev server on :5173 if one is running
```

`verify.mjs` uses the dev server on :5173 if it is running, otherwise starts a temporary Vite on :5190 and stops it
afterwards. `scripts/verify-isolated.mjs` never touches :5173 (always its own Vite on :5190), so it is safe while
the founder's dev server is up. Both load `src/lib/importers.ts` and `src/lib/parse.ts` in headless Chrome, call
`importFile` / `importImages` / `parseText` exactly like the Import screen, then `mergeDuplicates` and `flagDraft`,
and compare with `ground_truth.csv`. Full per-line output: `verify_results.json`. No extra npm packages are needed
(`cdp.mjs` talks to Chrome directly).

Matching rule: *exact* = normalised street + house number found in the stop; *close* = up to ~20 % character errors
(e.g. `AdalbertstraBe 10`) but the house number must be present; otherwise *missed*. A driver would recognise
"close" lines, but the geocoder may not. In the script output, `13 edge` shows "exp 7 / 48" because the
postcode-only line has no street to score; the target is 8 entries / 49 parcels.

## Verification results (2026-12-13, QA re-test after the 7 import fixes, on-device OCR)

| Case | Stops (exp) | Parcels (exp) | Amber | Merged | Addresses found | Parcels right |
|---|---|---|---|---|---|---|
| 01 paste | 10 (10) | 24 (24) | 0 | 0 | 10/10 exact | 10/10 |
| 02 WhatsApp | 8 (8) | 13 (13) | 0 | 0 | 8/8 exact | 8/8 |
| 03 CSV `,` | 20 (20) | 37 (37) | 0 | 0 | 20/20 exact | 20/20 |
| 03 CSV `;` BOM | 20 (20) | 37 (37) | 0 | 0 | 20/20 exact | 20/20 |
| 04 XLSX | 23 (23) | 39 (39) | 0 | 2 (2) | 25/25 exact | all (2 merges ok) |
| 05a DOCX paragraphs | 8 (8) | 13 (13) | 0 | 0 | 8/8 exact | 8/8 |
| 05b DOCX table | 8 (8) | 15 (15) | 0 | 0 | 8/8 exact | 8/8 |
| 06 text PDF | 15 (15) | 26 (26) | 0 | 0 | 15/15 exact | 15/15 |
| 07 scanned PDF | 10 (10) | 18 (18) | 0 | 0 | 10/10 (9 exact, 1 close: `Millerstraße`) | 10/10 |
| 08 printed photo | 12 (12) | 23 (23) | 0 | 0 | 12/12 exact | 12/12 |
| 09 neat handwriting | 8 (8) | 15 (15) | 0 | 0 | 8/8 (7 exact, 1 close: `TURKENSTR.`) | 8/8 |
| 10 messy handwriting | 6 (7) | 7 (13) | 6 | 0 | 3/8 | 1/8 |
| 11 blurry low light | 12 (12) | 15 (23) | 12 | 0 | 5/12 | 4/12 |
| 12 two pages | 14 (14) | 24 (24) | 0 | 1 (1) | 15/15 exact | all (merge ok) |
| 13 edge cases | 8 (8) | 49 (49) | 5 | 1 (1) | all | all |
| 14 200 stops | 200 (200) | 416 (416) | 0 | 0 | – | – |
| 15 empty | 0 → error | – | – | – | – | – |
| 16 .doc | error (correct message) | – | – | – | – | – |

The production build (`npm run preview:prod`, static host, no `/api`) gives the same review headers for 01, 03 `;`,
04, 05b, 06, 07, 12 and the `.doc` error.
