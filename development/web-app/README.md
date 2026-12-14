# Delivery Route — v2

Mobile-first PWA for delivery drivers: import a delivery list (photo, PDF, Word, Excel, CSV, text), sort stops by distance, navigate with your maps app, tick off parcels, and see progress and stats. Data lives only in the current browser tab (sessionStorage) and **every app open starts fresh** (see below). The only backend is an **optional** small OCR proxy (`server/`) for cloud handwriting recognition; without it, photos are read on the phone.

Stack: React 19 + TypeScript + Vite, plain CSS with design tokens. Runtime dependencies besides React are all lazy-loaded, only when that import type is used: `tesseract.js` (photo OCR), `pdfjs-dist` (PDF), `mammoth` (Word .docx), `xlsx` (Excel). The OCR server is plain Node (built-in `http` + `fetch`, no npm dependencies) and runs TypeScript directly (Node ≥ 22.18).

## Run

```powershell
npm install          # also copies OCR/PDF runtime files into public/ocr and public/pdfjs (scripts/copy-assets.mjs)
npm run dev          # http://localhost:5173 (app only; photos are read on the phone)
npm run server       # OCR server on http://localhost:8787 (node --watch, reads .env)
npm run dev:all      # both together; Vite proxies /api → the OCR server. Extra args go to Vite: npm run dev:all -- --host
npm test             # vitest unit tests (app + server)
npm run typecheck    # tsc --noEmit for the app and for server/
npm run build        # type-check + production build into dist/
npm run preview      # serve the production build (service worker active here; also proxies /api)
npm start            # production: OCR server (+ dist/ when SERVE_STATIC=true)
```

### Open on a phone (same Wi-Fi)

```powershell
npm run dev -- --host
```

Vite prints a `Network:` URL such as `http://192.168.1.23:5173`; open it on the phone. If it does not load, allow Node.js through Windows Firewall for private networks.

Note: browsers only allow **GPS location, clipboard, Wake Lock and the service worker** on `https://` or `localhost`. Over plain `http://192.168…` the app works, but "My current location", "Keep screen on" and offline install may be unavailable. For full testing on a phone, deploy `dist/` to any static HTTPS host (Netlify, Vercel, GitHub Pages) or use a tunnel (e.g. `cloudflared tunnel --url http://localhost:5173`).

For a quick demo, tap **Load sample route** on the empty Today screen (10 stops in London with coordinates).

## Features (v1)

- **Today**: parcel progress card, next stop (number, large address, parcel chip, note, distance), 72px Navigate button, Delivered / Not done buttons, "Then:" next-stop row, empty state and all-done state with Finish route.
- **Import** (full screen), sources: **Take photo**, **Photo or screenshot** (gallery, several pages), **File** (PDF, Word .docx, Excel, CSV, TXT, auto-detected from the file's content, not just the extension), **Paste text**, **Type manually**. Detects parcel counts like `3x`, `x3`, `3 parcels`, `3 Pakete`, `Pakete: 3`, `qty 3`, or a column named parcels/qty/pakete/anzahl/count (default 1). Also picks up notes (`note: …`, `(…)`, ` | …`), phone numbers, and lat/lng columns. See "Import v2" below.
  - Review: edit addresses, parcel stepper (56px − / +), remove, add stop, amber flags for empty/short/number-less rows and **hard-to-read OCR lines** (confidence < 70), **View original** for photo/scanned imports, duplicates merged automatically (parcels added up, first occurrence's text kept). Duplicate matching ignores case, spacing and punctuation, and treats `ß` = `ss`, `ä/ö/ü` = `ae/oe/ue`, `Straße` = `Strasse` = `Str.` = `Str` (also as a suffix: `Hauptstr. 5` = `Hauptstraße 5`), and `Street` = `St.`. `5` and `5a` stay separate.
  - Start point: GPS ("My current location") or a typed address. Sort: **Shortest chain (nearest next)** (default) or **Straight distance from start**.
  - Geocoding (optional): OpenStreetMap Nominatim, 1 request/second, results cached on the device. If an address is not found, or you're offline, or you skip, the app keeps import order and shows "distance unknown". The provider lives behind the `Geocoder` interface in `src/lib/geocode.ts` so it can be swapped.
- **Stops**: sticky mini progress, Remaining / Done tabs, 88px rows with a 72×72 tap-area checkbox (todo / partial "1 of 3" / delivered ✓ / failed ✕ + reason). The chevron expands per-parcel checkboxes. Tapping a done checkbox again reverts it. An undo snackbar appears after each delivery.
- **Stop detail**: address, copy, note, `tel:` call link, per-parcel checkboxes, Navigate, Delivered, Not done (bottom sheet: Not home, No safe place, Refused, Wrong address, Access problem, Other).
- **Progress**: big parcel counter, tiles (stops, failed, km to go as straight line), remaining/done lists, Finish route → summary (delivered vs not done, duration) with **Retry not-done stops**.
- **Stats** (Today / This week / This month): parcels delivered, stops completed, **success % by stops** (shown as e.g. "96% stops delivered" = delivered stops / (delivered + failed stops) finished in the period; parcel counts don't weigh in, partial/open stops aren't counted, a retried stop counts once by its latest state), change vs previous period, CSS bar chart (per hour / Mon–Sun / per day of month), best day, not-done reasons. Computed from a timestamped history log; undo is accounted for because only the latest state of each parcel counts.
- **Settings**: theme Auto/Day/Night, text size Large/Extra large, maps app (Ask each time / Google Maps / Apple Maps / Waze), left-handed layout, undo duration 5/8/15 s, keep screen on (Wake Lock), export history CSV, clear route, delete all data.
- **PWA**: `manifest.json` (standalone, "Delivery Route"), service worker caching the app shell, and an offline banner ("Offline. Ticks are saved on this phone.").
- **Accessibility**: all tap targets ≥ 56px, checkbox states use icon + text + color, aria-labels such as "Stop 6, 14 Baker Street, 3 parcels, not delivered", tabular numbers, `prefers-reduced-motion` respected, borders instead of shadows.

## Import v2: photos, PDF, Word

- **Photo / screenshot / handwritten note**: camera (`capture="environment"`) or gallery, multiple pages ("Add another page"). Each page is preprocessed on a canvas (EXIF rotation, max 2000 px long side, small screenshots enlarged up to 2×, grayscale, contrast stretch for low-contrast photos), then read **on the device** with tesseract.js (English + German, LSTM engine). The progress screen shows "Reading text… 45%" with **Cancel**, which terminates the OCR worker immediately. If nothing usable is found: "Couldn't read this list. Try a sharper photo in better light, or paste the text."
- **PDF** (`pdfjs-dist`, legacy build for older phones): text is extracted per page and lines are rebuilt from the text positions (`src/lib/pdfLines.ts`). Wide gaps become columns, so table manifests keep their Qty column; titles, repeated headers and "Page 1 of 2" footers are dropped. Pages with (almost) no text are rendered to a canvas and sent through OCR. Password-protected and damaged PDFs get a clear message.
- **Word .docx** (`mammoth`): `extractRawText` for normal documents. If the document contains a table, the table rows are used instead (raw text would put every cell on its own line). Legacy `.doc`: "Old .doc files aren't supported. Save as .docx or PDF and try again."
- **Share to the app** (Android, installed PWA): `share_target` in `manifest.json` accepts files and text. `public/sw.js` stores the shared item and opens `/?shared=1`, and the app opens Import with it. This only works with the production build (the service worker isn't registered in `npm run dev`). iOS doesn't support Web Share Target.

### Where OCR / PDF files come from (no CDN)

By default tesseract.js downloads its worker, WASM core and language data from jsDelivr. This app **self-hosts all of them**: `scripts/copy-assets.mjs` (runs on `postinstall`, `predev`, `prebuild`) copies them from `node_modules` into `public/` (git-ignored):

| Path | Source | Size | Loaded |
|------|--------|------|--------|
| `/ocr/worker.min.js` | `tesseract.js/dist` | 0.1 MB | first photo import |
| `/ocr/core/tesseract-core-{,simd-,relaxedsimd-}lstm.wasm.js` | `tesseract.js-core` | 3.7 MB each | only the one matching the phone's WASM SIMD support |
| `/ocr/lang/{eng,deu}.traineddata.gz` | `@tesseract.js-data/*` `4.0.0_best_int` | 2.8 + 1.3 MB | first photo import |
| `/pdfjs/wasm`, `/pdfjs/standard_fonts`, `/pdfjs/iccs` | `pdfjs-dist` | ~2.2 MB total | only for PDFs that need them (JPEG2000/JBIG2 scans, non-embedded fonts) |

The pdf.js worker is bundled by Vite (`?url` import). **Offline**: the first photo import downloads about 8 MB. After that, the service worker serves `/ocr/*` from its cache, and tesseract.js also keeps the language data in IndexedDB (`keyval-store`), so OCR works in airplane mode. The service worker cache name was bumped to `delivery-route-v2`.

### OCR providers

All OCR goes through the `OcrProvider` interface in `src/lib/ocr/types.ts`:

```ts
interface OcrProvider {
  readonly id: string;
  readonly lowConfidence: number; // amber-flag threshold 0–100 for this engine's lines
  recognize(images: OcrImage[], onProgress: (p: OcrProgress) => void, signal: AbortSignal): Promise<OcrResult>;
}
// OcrResult = { text: string; lines: { text: string; confidence: number /* 0–100 */; page: number }[] }
```

Two implementations: `tesseractProvider` (on the device) and `CloudOcrProvider` (`src/lib/ocr/cloud.ts`, posts to our own `/api/ocr`). `readImages` in `src/lib/ocr/engine.ts` picks one per import:

- Setting **Handwriting reading: Auto** (default), phone online, and `GET /api/ocr/status` says `enabled` → cloud. Images are downscaled to max 2000 px and sent as colour JPEG (quality 0.85), typically 0.3–1 MB per page. Progress: "Uploading… NN%" → "Reading handwriting…".
- Otherwise (setting **On this phone only**, offline, no server, or server not configured) → tesseract, exactly as before.
- If the cloud call fails (network, timeout, any HTTP error, bad answer) → the same photos are read on the phone, with the notice "Cloud reading unavailable — reading on this phone instead." Cancel never falls back.
- The review screen shows "Read with: Cloud (Azure)" / "Cloud (Google)" / "This phone".

Amber flags: tesseract lines below 70, cloud lines below `CLOUD_LOW_CONFIDENCE` = 80 (provider confidence 0–1 × 100, lowest word in the line; constant in `src/lib/ocr/types.ts`, tune it with real lists). Independent of the engine, every address whose house number is missing (postcodes don't count) or contains `+ ? # * ~ = ^ < > § $ % | \ !` is flagged ("Gartenweg +, 10115 Berlin" → "No house number found").

### OCR server (`server/`)

| Endpoint | |
|---|---|
| `GET /api/ocr/status` | `{ "enabled": true, "provider": "azure" }` (or `false` / `"none"`) |
| `POST /api/ocr` | Header `X-OCR-Token`. Body: `multipart/form-data` (file fields, e.g. `image`) or JSON `{ "images": [{ "data": "<base64 or data: URL>", "type": "image/jpeg" }] }`. 1–10 images, ≤ 10 MB each, ≤ 32 MB per request, JPEG/PNG/WEBP/HEIC (checked by magic bytes; Azure and Google can't read HEIC, so HEIC gets a clear 415; the app always sends JPEG). Returns `{ text, lines: [{ text, confidence /* 0–1 */, page }], provider }` |

Errors are JSON `{ "error": { "code", "message" } }`: `not_configured` 503, `unauthorized` 401, `forbidden_origin` 403, `rate_limited` 429 (+ `Retry-After`), `payload_too_large` / `image_too_large` 413, `unsupported_type` 415, `too_many_images` / `no_images` 400, `provider_timeout` 504 (20 s per image), `provider_error` / `provider_auth` 502, `provider_busy` 503, `image_rejected` 422.

Protection: shared token (`OCR_ACCESS_TOKEN`, required, otherwise cloud OCR stays off), origin check (same origin or `ALLOWED_ORIGINS`), 30 requests/min per IP (in memory). Logs are one JSON line per request with provider, image count, bytes, duration, status and error code only, never images, recognised text or the token. Nothing is written to disk. Files: `config.ts` (env), `app.ts` (routes), `validate.ts` (body/type/size), `rateLimit.ts`, `static.ts` (optional `dist/` hosting), `providers/azure.ts`, `providers/google.ts` (one adapter file each).

## Cloud handwriting setup

Tesseract is trained on print; Azure AI Vision Read and Google Cloud Vision are much better on handwriting. Pick **one** provider. You don't need both.

### 1. Common steps

1. `Copy-Item .env.example .env` (`.env` is git-ignored; never commit it).
2. Generate the access token and paste it as `OCR_ACCESS_TOKEN` in `.env`:
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
3. Do one of the provider sections below.
4. `npm run dev:all` → the console shows `Cloud OCR on: Azure AI Vision` (or Google). If it says `Cloud OCR off: …`, the reason is printed.
5. In the app: Import → Take photo → Read text. The review screen should say "Read with: Cloud (Azure)".

### 2a. Azure AI Vision (EU)

1. [portal.azure.com](https://portal.azure.com) → Create a resource → **Computer Vision** (Azure AI services | Vision).
2. **Region: West Europe** (Netherlands) or **Germany West Central**. Both are EU, but first check that the region is listed for *Image Analysis 4.0* in Microsoft's region-availability table; if the portal doesn't offer it, use West Europe. Pricing tier: **Free F0** for testing (limited transactions per month and per minute), **Standard S1** for production.
3. Resource → **Keys and Endpoint** → copy *Endpoint* and *KEY 1* into `.env`:
   ```
   OCR_PROVIDER=azure
   AZURE_VISION_ENDPOINT=https://<your-resource>.cognitiveservices.azure.com
   AZURE_VISION_KEY=<key 1>
   ```
4. Restart the server. API used: `POST {endpoint}/computervision/imageanalysis:analyze?api-version=2024-02-01&features=read` (adapter: `server/providers/azure.ts`). Microsoft also offers Document Intelligence "Read"; if Image Analysis Read is ever retired, only that one adapter file has to change.

### 2b. Google Cloud Vision (EU)

1. [console.cloud.google.com](https://console.cloud.google.com) → create a project and link a billing account (needed even for the free tier).
2. APIs & Services → Library → **Cloud Vision API** → Enable.
3. APIs & Services → Credentials → Create credentials → **API key** → Edit → *API restrictions: Restrict key → Cloud Vision API*. Optionally also restrict it to your server's outgoing IP.
4. `.env`:
   ```
   OCR_PROVIDER=google
   GOOGLE_VISION_API_KEY=<key>
   GOOGLE_VISION_ENDPOINT=https://eu-vision.googleapis.com/v1/images:annotate
   ```
   The `eu-vision` endpoint (the default) keeps processing in the EU. The key is sent in the `X-Goog-Api-Key` header, never in the URL. Service-account auth isn't implemented (an API key restricted to Vision is enough here).

### 3. Cost

Both bill **per image** (one photo page = one transaction/unit) and have a **free monthly tier** (Azure F0; Google's first units per month are free). Beyond that, both are roughly in the range of a cent or two per page or less. **Check the current prices on the Azure AI Vision and Google Cloud Vision pricing pages before going live**, and set a **budget alert** in the cloud account. The server's rate limit (30 requests/min per IP, up to 10 pages each) is a safety net, not a budget control.

### 4. GDPR checklist

Delivery lists contain names and addresses, which are personal data. This checklist is not legal advice; check it with your data-protection adviser.

- [ ] **EU processing**: Azure resource in an EU region / Google `eu-vision.googleapis.com` endpoint. Host our server in the EU too (App Service West Europe, Render Frankfurt, Fly `fra`).
- [ ] **Data processing agreement**: Microsoft's Products and Services DPA (part of the Azure customer agreement) or Google's Cloud Data Processing Addendum (review/accept in the Cloud console). Add the provider to your list of sub-processors.
- [ ] **No storage**: our server keeps images in memory only for the request and doesn't log images or text (covered by a unit test). Confirm in the provider's data-privacy docs that images sent for OCR aren't stored or used for training.
- [ ] **Privacy policy** line, e.g.: *"If 'Handwriting reading: Auto' is on, photos of delivery lists are sent over an encrypted connection to our reading service, which uses Microsoft Azure AI Vision [or: Google Cloud Vision] in the EU to recognise the text. Photos are not stored; they are deleted after reading. You can switch to 'On this phone only' in Settings."*
- [ ] **Drivers informed and able to opt out**: Settings → Handwriting reading shows the one-line note; "On this phone only" never uploads.
- [ ] Records of processing (Art. 30) updated; legal basis documented.
- [ ] HTTPS everywhere (the server itself speaks HTTP; the host's HTTPS front end terminates TLS).

### 5. Production

One process can host everything:

```powershell
$env:OCR_ACCESS_TOKEN = '<token>'   # must be set at build time too: it's built into the app
npm run build
# on the host: env vars from the dashboard (not a .env file), then
#   SERVE_STATIC=true  TRUST_PROXY=true  OCR_PROVIDER=…  OCR_ACCESS_TOKEN=…  (+ provider keys)
npm start                            # node server/index.ts, listens on $PORT
```

- Hosts with HTTPS: **Azure App Service** (Linux, Node 22+ LTS, region West Europe), **Render** (Web Service, region Frankfurt), **Fly.io** (region `fra`). Start command `npm start`, build command `npm ci && npm run build`. Use `GET /api/ocr/status` as health check.
- **`TRUST_PROXY=true` is required behind these hosts.** Without it, every driver appears with the proxy's IP and they share one 30 requests/min bucket.
- App on a static host (Netlify/Vercel) and server elsewhere: build with `VITE_OCR_API_URL=https://your-ocr-server` and set `ALLOWED_ORIGINS=https://your-app-domain` on the server.
- `public/sw.js` never caches `/api/*`.

## Fresh start on every open

Until accounts/sync exist, opening the app link always starts from zero: no route, ticks, progress, stats history or custom settings.

| Action | Result |
| --- | --- |
| Refresh / pull-to-refresh in the same tab | Route, ticks, stats and settings are kept |
| Open the link in a new tab or new visit | Fresh start |
| Close and reopen the browser / installed app | Fresh start |
| Another device | Fresh start (nothing is synced) |

- Route, history, settings and the geocode cache use `sessionStorage` (`src/state/store.ts`, `src/lib/geocode.ts`).
- On startup the store deletes any `dr.*` keys left in `localStorage` by older versions, so existing testers get a clean start too.
- There's no confirmation dialog.

## Project structure

```
delivery-app/
  index.html
  .env.example       config template for the OCR server (copy to .env)
  server/            optional OCR proxy: index.ts (entry), app.ts, config.ts, validate.ts, rateLimit.ts, static.ts,
                     providers/azure.ts, providers/google.ts, *.test.ts
  scripts/           copy-assets.mjs (self-hosted OCR/PDF files → public/), dev-all.mjs (server + Vite together)
  public/            manifest.json, sw.js, icon.svg (+ generated ocr/, pdfjs/)
  src/
    main.tsx         entry, service worker registration (production only)
    App.tsx          tabs, overlays (import/progress/stop), sheets, snackbar, offline banner
    ui.tsx           UI context (open screens, navigate, undo/toast)
    hooks.ts         online status, theme, wake lock
    styles.css       design tokens (day/night) + components
    types.ts         Route / Stop / Parcel / HistoryEvent / Settings
    state/store.ts   sessionStorage-backed store (saves after every change; clears legacy localStorage on startup)
    lib/
      parse.ts       text/CSV/row/OCR-line parsing, address normalization, duplicate merge, flags
      importers.ts   file/photo import orchestration (auto-detect → PDF / Word / Excel / CSV / text / OCR)
      fileKind.ts    file type detection by magic bytes + extension/MIME
      pdfLines.ts    PDF text-item → line reconstruction, table rows, scanned-page check (pure)
      ocr/           OcrProvider interface, tesseract.js + cloud providers, engine choice/fallback, preprocessing
      share.ts       reads files/text shared to the app (share_target)
      geo.ts         haversine, sorting (chain / radial), leg distances
      progress.ts    stop status derivation, progress counts, km to go
      routeOps.ts    pure route mutations that emit timestamped history events
      stats.ts       period ranges and stats aggregation
      maps.ts        Google / Apple / Waze deep links
      geocode.ts     swappable Geocoder + Nominatim implementation (rate limited)
      exportCsv.ts   history CSV export
      sample.ts      sample route
      *.test.ts      unit tests
    screens/         Today, Stops, StopDetail, Import, Progress, Stats, Settings
    components/      Icons, StopCheckbox, ProgressBar, Sheet
```

## Known limitations

- Sorting uses straight-line distances (no road routing); "km to go" is a straight-line estimate.
- Nominatim is a free public service: about 1 address per second, and it's not meant for heavy production use. Swap the `Geocoder` before scaling.
- Data lives only in the current tab (sessionStorage). Closing the tab or browser deletes it, and there is no sync between devices. If the phone OS kills a backgrounded browser, some browsers restore the tab with its data and others don't, so the driver may have to import the route again.
- `public/sw.js` is registered by `src/main.tsx` and referenced in the host configs, but the file is not in the project, so production has no service worker (no offline shell, no share target) until it's restored. It must not cache route data.
- `xlsx@0.18.5` (the last version on npm) has open advisories (prototype pollution / ReDoS when parsing malicious files). The risk is low here because drivers import their own files locally, but switch to SheetJS's patched build when your network allows it: `npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`.
- The service worker uses a simple cache-first strategy for assets. Bump `CACHE` in `public/sw.js` to force an update.
- **Handwriting OCR on the phone is limited.** Tesseract is trained on print. Neat block capitals usually work, while cursive and quick scribbles often don't. Low-confidence lines are flagged amber, but tesseract sometimes misreads with high confidence (e.g. `7` → `F`, `5` → `9`), so drivers should always check house numbers against **View original**. Cloud handwriting reading (see "Cloud handwriting setup") is much better but needs the server, a provider account and a connection.
- **Cloud OCR**: the cloud adapters were tested against mocked Azure/Google responses only. Verify with a real key before rollout (step 5 of the setup). Cloud engines can also misread with high confidence, which is why the house-number rule applies to every engine. The cloud amber threshold (80) is a starting value. Google sometimes splits a line into separate blocks when there's a wide gap (e.g. address … `3x` far right), which turns the count into its own stop; fix it in review.
- **OCR server protection is basic**: `OCR_ACCESS_TOKEN` is built into the app bundle, so anyone with the app can find it. Together with the origin check and the in-memory rate limit (per process, reset on restart; drivers behind one carrier NAT share an IP) it stops casual abuse, not a determined attacker. Keep a budget alert on the cloud account. Real per-driver auth would need logins.
- OCR is CPU-heavy: on mid-range phones expect a few seconds per page, plus about 8 MB to download on first use. Very long multi-page photo lists may be slow; Cancel is always available.
- PDF line rebuilding assumes horizontal, left-to-right text. Rotated pages, multi-column layouts and complex tables may need cleanup in review.
- Share target works only on Android/Chromium with the app installed (production build). iOS has no Web Share Target.
- `dist/` is about 20 MB because all three tesseract core variants are shipped. Each phone downloads only one (about 3.7 MB), and only when it first reads a photo.
