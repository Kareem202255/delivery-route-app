# Delivery Route app — startup-crew

A route app for individual delivery drivers (Amazon Flex, independent couriers, and parcel drivers in Germany and the EU). Drivers import a stop list from a photo (OCR), PDF, Word, Excel/CSV, pasted text, or a WhatsApp message. The app parses the stops and parcel counts, flags unclear lines, sorts the route from a start point, opens Maps or Waze, and tracks stops and parcels with day, week, and month stats.

Current status: the PWA is the January 2027 pilot build. The native Expo app (Android first) is in progress and targets a closed beta around March 2027 and a German public launch around May 2027. See [updates/PROJECT_STATE.md](updates/PROJECT_STATE.md).

## Contents

| Folder | What's inside |
| --- | --- |
| [development/web-app/](development/web-app/) | The PWA (React + Vite) and its OCR proxy server (`server/`). Self-contained and buildable; includes its own copies of the docs, `test-data/`, and the Netlify/Vercel configs. |
| [mobile-app/android/](mobile-app/android/) | Expo / React Native app (partial port of the web app, Android first). |
| [testing/](testing/) | [TEST_PLAN.md](testing/TEST_PLAN.md), [OCR_COMPARISON.md](testing/OCR_COMPARISON.md), and the [test-data/](testing/test-data/) import sample pack. |
| [planning/](planning/) | [PROJECT_PLAN.md](planning/PROJECT_PLAN.md) (Scrum and launch plan) and [PROJECT_BOARD.md](planning/PROJECT_BOARD.md) (proposed GitHub Project cards). |
| [updates/](updates/) | [PROJECT_STATE.md](updates/PROJECT_STATE.md) (curated company state) and [CHANGELOG.md](updates/CHANGELOG.md) (timeline). |
| [deploy/](deploy/) | [DEPLOY.md](deploy/DEPLOY.md): hosting guide (Netlify / Cloudflare Pages / Vercel). |
| [prototypes/](prototypes/) | Early experiments: [delivery-list](prototypes/delivery-list/) (Node v1 scanner) and [driver-ui](prototypes/driver-ui/) (night-first driver screen sketch). |

## Quick start

Web app (Node 22.18 or newer):

```bash
cd development/web-app
npm install
npm run dev        # http://localhost:5173
npm test
```

Mobile app:

```bash
cd mobile-app/android
npm install
npm run android
```

Cloud OCR keys go in `development/web-app/.env` (copy from `.env.example`). Never commit `.env`.

## Note on the docs

`testing/`, `planning/`, and `deploy/` contain copies of documents that also live in `development/web-app/`, so the app folder stays complete on its own. If you edit a document, update both copies, or treat the category folder as the source of truth.
