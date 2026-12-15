# Delivery Route — Android app (Expo)

Native Android port of the Delivery Route PWA. Same screens, colours, type scale and copy as the web app.
Expo SDK 58, React Native 0.88, TypeScript. iOS builds later (EAS cloud, no Mac needed).

## See it on an Android phone — fastest (Expo Go, no build)

1. On the phone, install **Expo Go** from Google Play.
2. On the PC (Node 20+):
   ```bash
   cd delivery-mobile
   npm install
   npx expo start --go
   ```
   (`--go` is required: `expo-dev-client` is installed, so plain `npx expo start` makes a QR code Expo Go can't open.)
3. Open Expo Go and scan the QR code shown in the terminal.
   - The phone and the PC must be on the **same Wi-Fi**.
   - Different network, or a company/guest Wi-Fi that blocks devices? Run `npx expo login` once, then `npx expo start --tunnel --go`.
4. Press `Ctrl+C` in the terminal to stop.

Photo import (OCR) doesn't work in Expo Go: the Photo tile stays greyed out with "Needs the full app build". Everything
else works.

## Install a real APK (EAS cloud build, no Android SDK needed)

Photo OCR needs one of these builds, because it uses our own native module (`modules/mlkit-ocr`).

```bash
npm i -g eas-cli
eas login                      # founder's Expo account
eas build -p android --profile preview
```

- On the first run, EAS asks to create the project and an Android keystore. Say yes; EAS stores the keystore.
- After about 10–20 minutes EAS shows a link and a QR code. Open it on the phone, download the `.apk`, and allow
  "install unknown apps" for the browser when Android asks.

| Profile | Output | Use it for |
| --- | --- | --- |
| `preview` | Standalone APK | Testing like a driver. JS is baked in, no PC needed. |
| `development` | APK with the Expo dev client | Developing: loads JS live from `npx expo start`, so JS changes need no rebuild. |
| `production` | AAB | Google Play upload (later). |

### Development build (live reload with OCR)

```bash
eas build -p android --profile development   # rebuild only when native code or app.json plugins change
npx expo start --dev-client                  # then open the installed "Delivery Route" app, scan the QR code
```

### Testing photo OCR

1. Import → **Photo or screenshot** → take one or more photos or choose them from the gallery (up to 10 pages) →
   **Read list**.
2. Text is read **on the phone** (Google ML Kit, Latin script, model bundled in the APK, works offline). Rows split
   across columns (address … "3x") are joined back together.
3. Lines that ML Kit is less than 75% sure about show up **amber** ("hard to read") on the review screen, like the
   web app's tesseract results. Tune `MLKIT_LOW_CONFIDENCE` in `src/lib/ocr/types.ts` after real lists.
4. Scanned PDFs (picture-only pages with an embedded JPEG) go through the same OCR. Black-and-white fax-style scans
   show a "take a photo instead" message.

Cloud OCR is **off**. It turns on only if the build sets `EXPO_PUBLIC_OCR_API_URL` (our `/api/ocr` proxy, provider
keys stay on the server) and the driver's Settings allow it. If the cloud fails, the phone reads the list instead.

iOS has no OCR module yet (Apple Vision comes later), so the Photo tile stays disabled there.

The package id `com.deliveryroute.app` in `app.json` is a **placeholder**. Confirm it before the first Play upload,
because it can't be changed afterwards.

## Developer commands

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | TypeScript (`tsc --noEmit`) |
| `npm test` | Jest (`jest-expo` preset): parsers, importers, geo, stats, progress, App smoke test |
| `npx expo export --platform android --output-dir <tmp>` | Production JS bundle builds |
| `npx expo-doctor` | Dependency and config health (needs internet) |
| `npx expo prebuild --platform android --no-install` | Native project generates (then delete `android/`; it is gitignored and `package.json` scripts get rewritten, so revert them) |

## Ported vs pending

**Ported (works in Expo Go and APK)**
- Today / Stops / Stats / Settings tabs, plus the Import, Progress and Stop detail overlays.
- Import from pasted text, CSV/TXT, Excel (.xlsx/.xls), Word (.docx), and PDFs with selectable text.
- Route ordering from the current location (asked once, while the app is in use; no background location).
  Address geocoding is cached.
- Handoff to Google Maps, Apple Maps or Waze. Deliver with undo, "Not done" reasons, parcel ticking, retrying failed stops.
- Offline-first: the route, history and settings are saved on the phone (AsyncStorage). Screen stays awake while driving.
- Night mode, left-handed layout, text size, CSV export via the share sheet, sample route.

**Ported (dev / preview APK only)**
- Photo import with on-device OCR, and scanned PDFs (see "Testing photo OCR" above).

**Pending**
- Device check of OCR on a mid-range Android phone (speed and memory with 10 pages, confidence threshold).
- Legacy Word `.doc` files (only `.docx` is supported, same as the PWA).
- German UI strings. Copy currently mirrors the PWA (English); German-first i18n comes before launch.
- Crash reporting (Sentry), E2E tests (Maestro), app icons/splash art, and the Play Store listing and privacy labels.
- iOS build and testing.
