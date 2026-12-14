# Delivery Route — Next Steps & Sprint 1 Plan

Owner: project-manager · Written Mon 14 Dec 2026 · Inputs: `PROJECT_STATE.md`, `delivery-app/PROJECT_PLAN.md` (§9 decisions), `delivery-mobile/` scaffold, founder update of 14 Dec.

**What changed today**
- Founder wants a **native Android app first** (Expo / React Native, same UI as the PWA), owned by **mobile-developer**. The PWA stays as the fallback, for iPhone users and as a web link.
- A trainee is pushing the code to `github.com/Kareem202255/Kareem202255`. If that works and is verified, the "git backup" item is covered.

**Where `delivery-mobile/` stands right now** (checked 14 Dec)
- Already done: the screens (Today, Stops, StopDetail, Progress, Stats, Settings), the ported logic (`parse`, `geo`, `stats`, `progress`, `routeOps`, `docx`, `pdfLines`), an AsyncStorage-based `store.ts`, a theme and icons. Expo SDK 58, React Native 0.88.
- Missing: `App.tsx` is still the Expo template, so none of the screens are wired up. There's no navigation or tab bar and **no Import screen**. Packages the code needs aren't installed (`@react-native-async-storage/async-storage`, navigation, document picker, file system). There's no test runner, no Android package ID in `app.json`, no `eas.json` and no APK build yet (that build was interrupted). The vulnerable `xlsx@0.18.5` was copied over.
- Photo OCR and PDF parsing in the PWA use browser libraries. They **don't carry over 1:1** to native and need cloud OCR or a native module.

---

## 1. Prioritised TODO list (all next steps)

P0 = this sprint, blocks other work · P1 = this sprint if capacity allows, or early January · P2 = can wait until after the pilot starts.

### Founder decisions
| # | Item | Owner | P |
|---|---|---|---|
| F1 | Make the GitHub repo **private**, give it a real name (e.g. `delivery-route`) and ideally move it to a company org. Right now it is the profile-README repo name, which is often public. | founder | P0 |
| F2 | Confirm the platform split: **the Android app is the pilot app for Android drivers, and the PWA stays live for iPhone and as the fallback**. iOS native waits until the beta. | founder | P0 |
| F3 | App name + **Android package ID** (e.g. `de.deliveryroute.app`). This can never be changed once the app is on Play. | founder | P0 |
| F4 | Build path: create an **Expo (EAS) account** for cloud builds, or approve a local Android SDK build on this PC. Keep the signing key in the founder's password manager. | founder | P0 |
| F5 | Founder availability over the holidays: 2 × 30-minute check-ins plus one real-phone test session before 23 Dec | founder | P0 |
| F6 | Log in to the free hosting account (Netlify or Cloudflare Pages) for one session so the PWA can be deployed permanently | founder | P0 |
| F7 | Google Play developer account: **personal** (US$25; new personal accounts must run a 12-tester, 14-day closed test before going public) or **organisation** (needs a D-U-N-S number, which takes days to weeks) | founder | P1 |
| F8 | The open PROJECT_PLAN §9 decisions: accept roles and dates (§9.1), hire #1 founding engineer (§9.3), budget (§9.4), counsel + DPO (§9.5), legal entity / Impressum (§9.6) | founder | P1 |
| F9 | Cloud OCR provider + key (Azure West Europe preferred) with a budget alert. This unblocks photo import on Android. | founder | P1 |
| F10 | Geocoding/routing provider, login model, pricing hypothesis, retention rule (§9.7, 9.9–9.11) | founder | P2 (by 29 Jan) |

### Mobile app (Android, Expo)
| # | Item | Owner | P |
|---|---|---|---|
| M1 | Resume the interrupted Android build: install the missing packages, wire `App.tsx` with the 4 tabs + StopDetail, set the app identity in `app.json` | mobile-developer | P0 |
| M2 | Native Import screen: paste, CSV, Excel, Word through the document picker, with the review screen (amber lines) | mobile-developer | P0 |
| M3 | Core flow parity: sort from the start point, Google Maps/Waze deep links, tick stops and parcels with undo, not-done reasons, data that survives killing the app | mobile-developer | P0 |
| M4 | Installable signed **APK** (EAS preview profile or local Gradle) | mobile-developer | P0 |
| M5 | Replace `xlsx@0.18.5` with the patched SheetJS build in the mobile app | mobile-developer | P0 |
| M6 | Android "Share to Delivery Route" (receive text or files from WhatsApp, mail, files) | mobile-developer | P1 |
| M7 | Photo import: camera/gallery to cloud OCR through the existing proxy (on-device ML Kit later) | mobile-developer | P1 (needs F9) |
| M8 | PDF import on native | mobile-developer | P1 |
| M9 | Google Play internal testing track upload | mobile-developer | P1 (needs F3, F7) |
| M10 | iOS build | mobile-developer | P2 |

### Development / web (PWA + shared logic)
| # | Item | Owner | P |
|---|---|---|---|
| D1 | Replace `xlsx@0.18.5` in `delivery-app` (B07) | software-developer | P0 |
| D2 | GitHub Actions CI for both apps: typecheck, unit tests, build, `npm audit` | software-developer | P0 |
| D3 | i18n layer + German as the default language, shared string keys for PWA and mobile (B03) | software-developer | P1 |
| D4 | Manual reorder, pin first/last stop (B13) | software-developer | P1 |
| D5 | Move the shared logic (`src/lib`) into one package so web and mobile don't drift apart | software-developer | P1 |
| D6 | Accounts/sync, per-user OCR auth, production geocoding and road routing (B08–B12) | software-developer (+ founding engineer) | P2 |

### Testing / QA
| # | Item | Owner | P |
|---|---|---|---|
| T1 | Android smoke checklist (≤ 30 steps) + a PWA-vs-Android parity matrix | software-tester | P0 |
| T2 | Get the existing `src/lib` unit tests running in `delivery-mobile` (jest-expo) | software-tester | P0 |
| T3 | Real-phone run of T1 on at least 1 Android phone (the founder's) + bug reports | founder (run), software-tester (triage) | P0 |
| T4 | Update `TEST_PLAN.md` to v2 (photo/PDF/Word are live, mobile added) (B22) | software-tester | P1 |
| T5 | Device matrix: 3 Android phones (1 low-end) + 2 iPhones, field-test script for the pilot (B05) | software-tester | P1 |
| T6 | OCR comparison with a real key (`OCR_COMPARISON.md`) (B06) | software-tester | P2 (needs F9) |

### Design
| # | Item | Owner | P |
|---|---|---|---|
| G1 | Android parity spec: what must look identical to the PWA, and Android specifics (system back button, safe areas, tab bar, splash screen, icon, night theme) | ui-designer | P0 |
| G2 | App icon + splash screen + Play-ready name/short description (DE/EN) | ui-designer | P1 |
| G3 | German copy deck for all strings (input to D3) | ui-designer | P1 |
| G4 | Manual reorder flow spec (input to D4) | ui-designer | P2 |

### Infra / Deploy
| # | Item | Owner | P |
|---|---|---|---|
| I1 | **Verify the GitHub backup**: both `delivery-app` and `delivery-mobile` pushed, no `node_modules`, no secrets, a fresh clone builds | trainee (founder confirms) | P0 |
| I2 | Permanent PWA hosting from `DEPLOY.md` (Netlify or Cloudflare Pages) + a stable URL | software-developer | P0 |
| I3 | Signing key + Expo/Play credentials stored in the founder's password manager | founder | P0 |
| I4 | EU staging host for the OCR proxy (B02), needed for photo import on mobile | software-developer | P1 |
| I5 | Monitoring (Sentry EU) for web + mobile (B14) | software-developer | P2 |

### Legal / Business
| # | Item | Owner | P |
|---|---|---|---|
| L1 | Play Store requirements digest: account types, 12-tester rule, Data Safety form, privacy-policy URL, target API level | trainee | P1 |
| L2 | First drafts of the privacy policy and Impressum, for counsel review only and not to be published | trainee | P1 |
| L3 | Request 2–3 privacy/IT-law counsel quotes (decision due 8 Jan) | hr-manager (draft), founder (send) | P1 |
| L4 | Update the founding-engineer job post with React Native/Expo review skills, post it once F8 is approved | hr-manager | P1 |
| L5 | Cost model per active driver (B24) | trainee | P2 |
| L6 | Driver interview guide + recruiting 5 pilot drivers for January (peak season now, so book only) | ui-designer (guide), founder (recruit) | P2 |

### Project management
| # | Item | Owner | P |
|---|---|---|---|
| P1 | Board setup for this sprint, check-ins on Fri 18 Dec and Tue 22 Dec, review on Tue 29 Dec | project-manager | P0 |
| P2 | Re-baseline the Jan–May roadmap for native-first (pilot 18 Jan, beta 1 Mar, Play 14-day test) and update `PROJECT_STATE.md` after the review | project-manager | P1 |

---

## 2. Sprint 1 plan — "Android on a real phone"

**Dates:** Tue 15 Dec → Tue 29 Dec 2026 (2 weeks, holiday-shortened).
**Capacity:** about 7 working days for humans (15–23 Dec) plus 2 light days (28–29 Dec). 24–27 Dec is off. The AI agents keep working asynchronously, but **anything that needs the founder (logins, accounts, the phone test) must be done by Wed 23 Dec.** 30 Dec–3 Jan is a buffer, and the next sprint starts Mon 4 Jan.
**Ceremonies:** planning (async) Tue 15 Dec · check-ins Fri 18 Dec and Tue 22 Dec (15 min, founder + PM) · real-phone test Tue 22 Dec · review + retro Tue 29 Dec, demo on the founder's phone.

### Sprint goal
> **The founder installs a Delivery Route APK on their own Android phone and completes import → sorted route → navigate → tick-off → stats on test data, with the same UI as the PWA. All code is safely in a private GitHub repo, and the PWA is on a permanent URL as the fallback.**

### Committed backlog
Estimates are in agent-days (ideal days). "Done" always includes: committed to GitHub, CI green (once S1-03 lands), and no secrets in the repo.

| ID | Item | Owner | Est. | Acceptance criteria | Depends on |
|---|---|---|---|---|---|
| **S1-01** | Verify the GitHub backup (I1) | trainee; founder confirms | 0.5 d · by Wed 16 Dec | Repo is **private** and properly named. Both `delivery-app` and `delivery-mobile` are present. `.gitignore` excludes `node_modules`, `dist`, `.env`, keystores. A secret scan finds no OCR token or keys (rotate the token if it was ever pushed publicly). A fresh clone runs `npm ci && npm test` green for the web app. Tagged `v0.1-pwa`. | F1 |
| **S1-02** | Android parity spec (G1) | ui-designer | 1 d · by Wed 16 Dec | One page that maps every PWA screen to its native version and lists allowed differences. Covers the Android back button, safe areas, tab bar, night theme, tap targets ≥ 56 dp, and app name/icon placeholders. | — |
| **S1-03** | Patch `xlsx` + CI for both apps (D1, M5, D2) | software-developer | 1.5 d | `xlsx` comes from the patched SheetJS build in both apps, and `npm audit` shows no high or critical issues. A GitHub Actions workflow runs typecheck + tests + build (web) and typecheck + tests (mobile) on every push. | S1-01 |
| **S1-04** | Resume the Android build: wire the app (M1) | mobile-developer | 2 d | Missing packages installed, `npx expo-doctor` clean, `tsc` clean. `App.tsx` shows the 4 tabs + StopDetail with the sample route. `app.json` has the name, package ID and icon. The app runs on the emulator or a phone. | F3 (a placeholder ID is fine until decided), S1-02 |
| **S1-05** | Native Import: paste, CSV, Excel, Word (M2) | mobile-developer | 3 d | Every matching file in `test-data/` (txt/csv/xlsx/docx) produces the **same number of stops and parcels and the same amber lines as the PWA**. Users can fix or remove unclear lines before the route is created. Errors show readable messages, never a crash. | S1-04 |
| **S1-06** | Core flow parity (M3) | mobile-developer | 2 d | Sort from the start point gives the same order as the PWA on the sample data. Navigate opens Google Maps or Waze at the right address. Ticking stops and parcels works with undo (~5 s), and not-done reasons can be picked. Day/week/month stats are correct. The route and history survive killing the app and rebooting the phone. | S1-05 |
| **S1-07** | Installable signed APK (M4) | mobile-developer | 1 d · by Mon 21 Dec | A signed APK (EAS `preview` profile or local Gradle) installs on Android 10+ without a store. The signing key and credentials are in the founder's password manager. How to build is documented in the mobile README. | F4, S1-06 (a build of an earlier version can go out first) |
| **S1-08** | Get the unit tests running in mobile (T2) | software-tester | 1 d | `npm test` in `delivery-mobile` runs the ported `src/lib` tests (parse, geo, stats, progress, pdfLines, fileKind), all green, and they are included in CI. | S1-03, S1-04 |
| **S1-09** | Android smoke checklist + parity matrix (T1) | software-tester | 1 d · by Fri 18 Dec | A checklist of ≤ 30 steps covering install, import of each format, sort, navigate, tick/undo, not-done, stats, kill/restart, airplane mode. A matrix marks each PWA feature as present, missing or deferred on Android. | S1-02 |
| **S1-10** | Real-phone test session (T3) | founder runs; software-tester triages | 1.5 h · **Tue 22 Dec** | The founder runs S1-09 on their own phone with the S1-07 APK. Every failure is filed as a bug using the `TEST_PLAN.md` template. Blocker bugs are fixed and the APK rebuilt by 29 Dec. | S1-07, S1-09 |
| **S1-11** | Permanent PWA hosting (I2) | software-developer; founder logs in | 1 d · by Wed 23 Dec | A stable HTTPS URL opens the PWA on a phone. The sample route works, it can be installed to the home screen, and it works offline after the first load. The URL is recorded in `DEPLOY.md`. Cloud OCR stays off. | F6, S1-01 |
| **S1-12** | Decision pack + Play Store digest (P1, L1) | project-manager (decisions), trainee (digest) | 1 d · by Wed 16 Dec | The founder gets one message with decisions F1–F9, each with a recommendation and a deadline. A one-page digest covers Play Store account types, the 12-tester/14-day rule, the Data Safety form and the privacy-policy requirement, and what each means for the 1 Mar beta date. | — |

**Committed load:** mobile-developer about 8 d (the critical path, fits 9 days with little slack), software-developer about 2.5 d, software-tester about 2 d, ui-designer 1 d, trainee about 1 d, founder about 4 h total.

### Stretch (only once all committed items are green, in this order)
1. **M6 Share-to-app on Android** (mobile-developer, 1.5 d). Strong differentiator: forward a WhatsApp list and get a route.
2. **D3 i18n layer + German default** in the PWA, string keys shared with mobile (software-developer, 3 d; needs G3 from ui-designer, 1 d). Needed for the 18 Jan pilot, so it moves to the top of the January sprint if it doesn't fit here.
3. **G2 icon, splash and store texts** (ui-designer, 1 d).
4. **M7 photo import through cloud OCR** (mobile-developer, 2 d), only if the founder delivers the F9 key.
5. **L2 privacy policy + Impressum first drafts** (trainee, 1 d), plus **L4 job post update** (hr-manager, 0.5 d) if F8 is decided.
6. **T4 TEST_PLAN v2** (software-tester, 1 d).

### Explicitly not in this sprint
iOS build, accounts/sync, production geocoding/routing, Play Store listing, legal publishing, landing page, payments, driver interviews (peak delivery season; only book January slots).

### Risks
| # | Risk | Impact | Mitigation | Owner |
|---|---|---|---|---|
| R1 | **Holiday capacity.** The founder is unavailable after 23 Dec, so the logins, the APK install and the phone test slip into January. | Sprint goal missed | Decisions due by Wed 16 Dec, phone test fixed for Tue 22 Dec, review on Tue 29 Dec. Agents keep fixing bugs asynchronously over 28–29 Dec. | project-manager, founder |
| R2 | **The GitHub repo is public, personal or incomplete** (profile-README repo name, `delivery-mobile` in a different session folder, possible OCR token in the history). | Code or secret leak; the backup isn't really done | S1-01 checklist: make it private, rename, secret scan, rotate the token if it was exposed, check both folders are present. | trainee, founder |
| R3 | **Android build path blocked** (no Expo account or local SDK), or the signing key is lost. | No APK. A lost key means the Play app can never be updated. | Decide F4 on day 1. EAS-managed credentials or the key in the password manager. Backup plan: run the app in Expo Go on the phone for the 22 Dec test. | mobile-developer, founder |
| R4 | **Expectation gap: "same UI" isn't "same features".** Photo OCR and PDF import don't port directly. | Founder disappointed at the review | The S1-09 parity matrix states what's deferred. Photo import needs the F9 key, and PDF import comes in January. | project-manager |
| R5 | **The two codebases drift apart** (`delivery-app/src/lib` vs `delivery-mobile/src/lib` copies). | Bugs fixed in one app and not the other | Run the same tests in both apps in CI (S1-08). Extract a shared package in January (D5). | software-developer |
| R6 | **Native-first takes time from pilot readiness.** German UI and staging aren't started, and Play's 14-day closed-test rule applies. | 18 Jan pilot and 1 Mar beta at risk | Re-baseline in P2. Pilot drivers can use the hosted PWA if the APK isn't ready. Start the Play closed test by early Feb at the latest. | project-manager |
| R7 | **§9 decisions still open** (hire #1, budget, counsel). | Founding engineer not starting 4 Jan; legal path late | Included in the S1-12 decision pack with an 18 Dec deadline. | founder |

### Founder decisions needed
**Before or at sprint start (by Wed 16 Dec):** F1 make the repo private and rename it · F2 confirm Android app for the pilot with the PWA as fallback · F3 app name + package ID · F4 Expo account or local build · F5 holiday availability incl. the **Tue 22 Dec** phone test.
**During the sprint (by Fri 18 Dec, latest Wed 23 Dec):** F6 hosting login · F7 Play account type · F8 §9.1/9.3/9.4/9.5/9.6 (roles and dates, hire #1, budget, counsel, legal entity) · F9 cloud OCR key (optional, unlocks stretch item M7).

---

## Next milestone
**M-A1 "Android on a real phone" by Tue 22 Dec 2026** (accepted at the review on Tue 29 Dec): the founder installs the signed APK on their own Android phone and completes import → route → navigate → tick-off → stats on test data. The code is in a private GitHub repo with green CI, and the PWA is live on a permanent URL.
