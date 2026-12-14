# Delivery Route — Android app (Expo)

Native Android port of the Delivery Route PWA. Same screens, colours, type scale and copy as the web app.
Expo SDK 58, React Native 0.88, TypeScript. iOS builds later (EAS cloud, no Mac needed).

## See it on an Android phone — fastest (Expo Go, no build)

1. On the phone, install **Expo Go** from Google Play.
2. On the PC (Node 20+):
   ```bash
   cd delivery-mobile
   npm install
   npx expo start
   ```
3. Open Expo Go and scan the QR code shown in the terminal.
   - The phone and the PC must be on the **same Wi-Fi**.
   - Different network, or a company/guest Wi-Fi that blocks devices? Run `npx expo start --tunnel` instead.
4. Press `Ctrl+C` in the terminal to stop.

Photo import (OCR) doesn't work in Expo Go. Everything else does.

## Install a real APK (EAS cloud build, no Android SDK needed)

```bash
npm i -g eas-cli
eas login                      # founder's Expo account
eas build -p android --profile preview
```

- On the first run, EAS asks to create the project and an Android keystore. Say yes; EAS stores the keystore.
- After about 10–20 minutes EAS shows a link and a QR code. Open it on the phone, download the `.apk`, and allow
  "install unknown apps" for the browser when Android asks.
- The `preview` profile builds an installable APK. The `production` profile builds an AAB for Google Play.

The package id `com.deliveryroute.app` in `app.json` is a **placeholder**. Confirm it before the first Play upload,
because it can't be changed afterwards.

## Developer commands

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | TypeScript (`tsc --noEmit`) |
| `npm test` | Jest (`jest-expo` preset): parsers, importers, geo, stats, progress, App smoke test |
| `npx expo export --platform android --output-dir <tmp>` | Production JS bundle builds |
| `npx expo-doctor` | Dependency and config health (needs internet) |

## Ported vs pending

**Ported (works in Expo Go and APK)**
- Today / Stops / Stats / Settings tabs, plus the Import, Progress and Stop detail overlays.
- Import from pasted text, CSV/TXT, Excel (.xlsx/.xls), Word (.docx), and PDFs with selectable text.
- Route ordering from the current location (asked once, while the app is in use; no background location).
  Address geocoding is cached.
- Handoff to Google Maps, Apple Maps or Waze. Deliver with undo, "Not done" reasons, parcel ticking, retrying failed stops.
- Offline-first: the route, history and settings are saved on the phone (AsyncStorage). Screen stays awake while driving.
- Night mode, left-handed layout, text size, CSV export via the share sheet, sample route.

**Pending**
- **Photo OCR and scanned PDFs.** The JS side is ready (`src/lib/ocr`), but the native ML Kit module
  (`modules/mlkit-ocr`, Kotlin, on-device) isn't written yet. Until then, the Photo tile is disabled with a
  "needs the full app build" hint, and scanned PDFs show a clear message asking you to paste the text instead.
- Legacy Word `.doc` files (only `.docx` is supported, same as the PWA).
- German UI strings. Copy currently mirrors the PWA (English); German-first i18n comes before launch.
- Crash reporting (Sentry), E2E tests (Maestro), app icons/splash art, and the Play Store listing and privacy labels.
- iOS build and testing.
