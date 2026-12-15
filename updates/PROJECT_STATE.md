# startup-crew — project state (curated memory)

Last updated: 2026-12-14. Treat this as trusted company context from the founder’s coding agent, not as a live chat transcript. Prefer this file over guessing. Also check `memory/journal.jsonl` for turn-by-turn history when that folder exists.

## What this company is

AI-coordinated start-up crew (`startup-crew`). The coordinator routes work to specialists; it does not invent a blank slate each session.

**Live agents:** project-manager, hr-manager, ui-designer, software-developer, mobile-developer, software-tester, trainee.  
**mobile-developer** (added 2026-12-14): persona Lukas Brandt, ~20 yrs mobile; React Native + Expo recommended; native iOS/Android for closed beta (~Mar 2027) and DE launch (~May 2027); PWA stays the January pilot.  
**Crew names (founder decision 2026-12-15; HR manager and UI designer female, all others male):**
- project-manager — Daniel Hoffmann
- hr-manager — Sophie Wagner
- ui-designer — Mira Calder (kept from 2026-11-22 role card)
- software-developer — Jonas Weber
- mobile-developer — Lukas Brandt
- software-tester — Tobias Klein
- trainee — Leon Fischer
- coordinator — startup-crew

**Paper seats (no live agent yet):** Sales; human founding engineer / counsel / driver advisors as noted in the launch plan.  
**Coordinator model (project config):** Claude Opus 5.5 (`bot/agent.ts`). Subagents inherit unless overridden.

## Product: Delivery Route app

B2C route app for individual delivery drivers (Amazon Flex, independent couriers, parcel drivers in DE/EU).

**Core value:** effortless import → ordered route. Drivers import a list from photo (OCR), PDF, Word, Excel/CSV, paste, or WhatsApp-style text; the app parses stops and parcel counts, flags unclear lines, sorts from a start point, opens Maps/Waze, and lets drivers tick parcels/stops with day/week/month stats.

**Differentiation goal (from marketing research):** not “we have photo import” alone (competitors already claim that) — speed under ~10s, accuracy with amber uncertain lines, any-format import, parcel counts, offline, fair pricing. Prefer free trial by stops (e.g. first 10–15), not by days.

## Where the code lives

Primary working tree (built in playground session `ses_527cf608b5790e462c7952ac`):

```
C:\Users\karmos\.cache\agent-serve\startup-crew\ses_527cf608b5790e462c7952ac\delivery-app
```

Related earlier prototypes (same machine, older sessions):

- `...\ses_d4957ea601d0dc4b07c3ca23\delivery-list` — Node v1 scanner prototype  
- `...\ses_24f15d77e00db8662ab9189c\driver-ui\index.html` — driver-friendly UI sketch  

Docs inside `delivery-app`: `README.md`, `TEST_PLAN.md`, `PROJECT_PLAN.md`, `DEPLOY.md`, `OCR_COMPARISON.md`, `test-data/`.

**Risk:** product code still lives mainly under `.cache` session folders — not safely versioned in the `startup-crew` git project. Prefer copying/backing up before major changes.

## Timeline of what we did

### 2026-11-22 — Crew + idea + first builds

- Built coordinator + six specialists + task board tools + company-ops skill.
- Clarified SaaS vs fullstack; explored Austria restaurant/transport SaaS ideas.
- Chose **short-route delivery list** as the product direction: scan lists from photo/PDF/Word/Excel → map order for drivers.
- Built `delivery-list` v1 (Node), wrote manual test cases, hired fictional UI design engineer **Mira Calder** (role card; model not pinned to Sonnet).
- Built `driver-ui` glanceable night-first driver screen.

### 2026-12-13 — Delivery app v1 → shareable test build

- Assigned UI designer: touch-first driver UI for the delivery app.
- Designer delivered 4-tab mobile design (Today / Stops / Stats / Settings) including parcel checkboxes, progress, and stats.
- Developer implemented PWA-style `delivery-app/` (screens, import, sorting, maps deep links, local persistence, sample route). Tester wrote large `TEST_PLAN.md`.
- Added photo / handwritten / PDF / Word import (on-device OCR); cloud handwriting path (Azure or Google EU) wired but **off until a real API key**; house-number amber checks.
- Project manager wrote Scrum + launch plan in `PROJECT_PLAN.md` (Sprint 0 aimed around mid-Dec 2026; pilot ~Jan 2027; closed beta ~Mar 2027; public DE launch target ~May 2027 — still pending founder decisions in plan §9).
- Trainee marketing research vs Circuit/Spoke, RoadWarrior, Zeo, Straightaway.
- Tester packed `test-data/` samples (txt/csv/xlsx/docx/pdf/photos).
- Fixed import bugs; temporary public HTTPS share via Cloudflare quick tunnel (URL was ephemeral; **not permanent**).
- Founder said they created a free hosting account for permanent deploy; next turn **failed** (`Network request failed`) before deploy finished.

### 2026-12-14 — This Agent SDK project

- Local `agent-sdk serve --dev` brought back up for `startup-crew`.
- Fresh playground session could not see prior journal (state-root / workspace mismatch). Curated state seeded here so new sessions keep context.

## What works in the app now

- Today / Stops / Progress / Stats / Settings screens  
- Import: paste, CSV, Excel, Word (.docx), PDF (text + scanned), photos; multi-page photos  
- Parcel counts, stop/parcel tick-off with short undo, Not-done reasons  
- Sort from start point; Maps / Apple Maps / Waze  
- Day/week/month stats (success % by stops per founder decision)  
- Duplicate merge for ß/ss, Str./Straße, etc.  
- Large automated test suite (200+ tests reported green at last share)  
- Local run: `npm run dev` or `npm run dev:all` from the `delivery-app` folder (often http://localhost:5173)  
- Deploy scaffolding: `DEPLOY.md`, Netlify/Vercel config present  

## Open / blocked next steps

1. **Permanent free hosting** — founder created an account; deploy was interrupted. Resume using `DEPLOY.md` (Netlify or Cloudflare Pages). Temporary tunnel is gone unless restarted.  
2. **Cloud OCR key** — Azure (preferred EU) or Google; then run `OCR_COMPARISON.md` on real handwritten lists.  
3. **Git backup** — move/copy `delivery-app` into a real repo; code must not live only in `.cache`.  
4. **German UI** — still English-only.  
5. **Accounts / sync / OCR quota auth** — not built; shared OCR token risk called out in plan.  
6. **Production geocoding + road routing + manual reorder** — Nominatim direct from browser is not launch-ready.  
7. **Legal** — Impressum, privacy, terms, AVV; counsel required.  
8. **Real-phone + real-driver validation** — not done.  
9. **Founder decisions** in `PROJECT_PLAN.md` section 9 still outstanding.

## How to answer “what did we do?”

1. Summarize from this file.  
2. If `memory/` exists, skim recent `journal.jsonl` / `journal-*.jsonl` for the latest turns.  
3. If the founder asks for the app, point to the `delivery-app` path above and offer to open/run it — do not claim the temporary Cloudflare URL still works unless verified.
