# Changelog

Summarized from [PROJECT_STATE.md](PROJECT_STATE.md). Newest first.

## 2026-12-14 — Repository and mobile

- Added the mobile-developer role (React Native + Expo; native iOS/Android for the closed beta and the German launch; the PWA stays the January pilot).
- Started the Expo Android app (`mobile-app/android`) as a port of the web app's parsing, stats, and screens.
- Brought the local agent server back up and seeded curated project state so new sessions keep their context.
- Collected all project work into this repository (development, mobile, testing, planning, updates, deploy, prototypes).

## 2026-12-13 — Delivery app v1 and shareable test build

- UI designer delivered a 4-tab touch-first design (Today / Stops / Stats / Settings) with parcel checkboxes, progress, and stats.
- Developer built the PWA `delivery-app`: screens, import, sorting, Maps deep links, local persistence, and a sample route.
- Added photo, handwritten, PDF, and Word import with on-device OCR. The cloud handwriting path (Azure or Google EU) is wired up but stays off until a real API key exists. Added amber checks for house numbers.
- Tester wrote `TEST_PLAN.md` and packed `test-data/` samples (txt, csv, xlsx, docx, pdf, photos).
- Project manager wrote the Scrum and launch plan in `PROJECT_PLAN.md`: Sprint 0 in mid-December 2026, pilot around January 2027, closed beta around March 2027, German public launch around May 2027.
- Trainee wrote marketing research comparing Circuit/Spoke, RoadWarrior, Zeo, and Straightaway.
- Fixed import bugs and shared a temporary HTTPS build through a Cloudflare quick tunnel (that URL no longer works).
- The permanent deploy was interrupted by a network error and is still open.

## 2026-11-22 — Crew, idea, and first builds

- Set up the coordinator, six specialists, the task board tools, and the company-ops skill.
- Explored SaaS ideas, then chose the short-route delivery list as the product.
- Built the `delivery-list` v1 Node prototype and its manual test cases.
- Built the `driver-ui` night-first driver screen sketch.

## Open items

Permanent hosting, cloud OCR key, German UI, accounts and sync, production geocoding and routing, legal pages (Impressum, privacy, terms, AVV), real-phone and real-driver testing, and the founder decisions in `PROJECT_PLAN.md` section 9.
