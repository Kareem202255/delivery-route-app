# Delivery Route — Project Plan: Scrum Setup, Launch Readiness, Hiring

Owner: project-manager · Version 1.0 · 13 Dec 2026 · Status: **draft, waiting for the founder decisions in section 9**

Grounded in `README.md`, `TEST_PLAN.md`, `OCR_COMPARISON.md` and the code in this folder. Cost and salary figures are rough estimates and need a quote before anyone commits money.

**Findings from the code that the brief doesn't mention**

- **No version control.** `delivery-app/` is not a git repository. The code exists only on one disk, with no history and no backup. Fix this first.
- **UI is English-only.** There is no i18n layer. Every label, the not-done reasons (`FAIL_REASONS` in `src/types.ts`) and the sample route (London) are English. The German UI has to be built.
- **`TEST_PLAN.md` is out of date.** It still treats Photo, PDF and Word import as "Coming soon" stubs (AC-06, IMP-14), but they are implemented, and its section 1 lists cloud OCR as out of scope.
- **Drivers can't reorder stops by hand** and can't pin the first or last stop. Experienced drivers will expect to.
- **The browser sends addresses directly to `nominatim.openstreetmap.org`.** That is personal data going to a third party, so it has to appear in the privacy policy. It also breaks Nominatim's usage policy at production volume.
- **The OCR access token is built into the app bundle** (`OCR_ACCESS_TOKEN`), so anyone who has the app can read it and use our paid OCR budget.

---

## 1. Product vision, goal and launch definition

**Vision.** Delivery Route turns whatever delivery list a parcel driver gets (a printout, PDF, spreadsheet, chat message or handwritten note) into a sensibly ordered, offline-capable route on their phone in under 3 minutes. They can then navigate, tick off parcels and see their day at a glance. The target market is Germany/EU, the app runs in German and English, and it is GDPR-compliant by design. **Goal for the next ~5 months:** prove with real drivers that it saves them time every working day and that a defined customer segment will pay for it. Then launch publicly in Germany.

**Launch stages**

| Stage | Who | Target date | Purpose |
|---|---|---|---|
| Pilot with friendly drivers | 5 drivers known to the founder/advisor. Current architecture with local data, on HTTPS staging, German UI. | starts Mon 18 Jan 2027 | Real-route feedback on import, order quality and usability before investing in the backend |
| **Closed beta** | 20–30 recruited drivers, invite only, free | **Mon 1 Mar 2027** | Validate retention, import quality, routing quality and willingness to pay with accounts and backup in place |
| **Public launch (DE)** | Open sign-up, German first | **Tue 4 May 2027** (go/no-go Fri 23 Apr) | Start acquiring paying users |

**Closed-beta entry criteria (all must be true)**

1. The app is deployed on EU-hosted HTTPS staging and production. CI is green on `main`, and staging deploys automatically.
2. German UI is the default, with English selectable. There are no hard-coded strings.
3. Accounts exist with server-side backup of routes and history. The shared OCR token is replaced by per-user authentication with quotas.
4. Geocoding runs on a production provider with a signed DPA, not public Nominatim.
5. Privacy policy, Impressum, beta terms, data processing agreement (AVV) template, sub-processor list, records of processing and retention rules are published or filed, all reviewed by counsel.
6. All P0 test cases pass on at least 3 real Android phones and 2 real iPhones. There are 0 open blocker bugs and 0 open major bugs.
7. Error monitoring, uptime alerts and a cloud budget alert are live.
8. At least 20 drivers have signed up, a feedback channel exists, and support response time is under 24 hours on workdays.

**Public-launch criteria (measured over at least 3 weeks of beta)**

| Metric | Target |
|---|---|
| Weekly active beta drivers (used it on at least 3 days that week) | ≥ 15 of 25, still active in week 4 (≥ 60% retention at week 4) |
| Median time from opening import to first "Navigate" (50-stop list) | ≤ 3 min |
| Import success: route created with ≤ 1 manual correction per 10 stops | ≥ 90% for typed/printed/PDF lists, ≥ 75% for handwritten lists (cloud OCR) |
| Wrong house number that survives the review screen (field reports) | < 0.5% of stops |
| Road distance of our order compared with the drivers' own order (sample routes) | ≤ the driver's own order on ≥ 70% of routes |
| Crash-free sessions (from monitoring) | ≥ 99.5% |
| Sean Ellis test: "very disappointed" if the app disappeared | ≥ 40% |
| Willingness to pay at the planned price (survey plus pre-order or "pay when we launch" commitment) | ≥ 30% of active beta drivers |
| Variable cost per active driver per month (OCR + geocoding + routing + hosting) | ≤ 15% of the planned price |
| Security | 0 open critical or high findings. Dependency audit has no high or critical issues. |
| Accessibility | Lighthouse Accessibility ≥ 95; axe reports 0 serious issues on all screens |
| Legal | Counsel sign-off on privacy policy, terms, AVV and Impressum |

---

## 2. Scrum team setup

### 2.1 Roles

| Scrum role | Who | Human or AI | Notes |
|---|---|---|---|
| **Product Owner** | **Founder** | Human (required) | Owns vision, backlog order, acceptance, budget and the go/no-go call. Needs about 50% of the founder's time, mostly on customer contact. |
| **Scrum Master / delivery lead** | **project-manager** facilitates. The **founder is accountable** until a human tech lead joins. | AI + human | PM runs ceremonies, the board, risks and the plan. A human signs off releases and owns escalations. |
| Developers | software-developer (AI) | AI | Feature code, unit tests, technical proposals |
| | **Founding engineer** (hire #1) | Human, from Jan | Architecture, backend/DevOps, code review of AI output, security, on-call |
| | software-tester (AI) | AI | Acceptance criteria, test plans, automated tests, bug reports, regression checklists |
| | ui-designer (AI) | AI | Flows, wireframe specs, DE/EN UI copy, usability test scripts |
| | trainee (AI) | AI | Research digests, first drafts (legal drafts for counsel review, help articles, interview summaries), checklists |
| Stakeholders and advisors | Driver/logistics advisor, privacy counsel/DPO, field-test drivers | Human | Attend reviews and validate. They don't take part in the sprint's internal ceremonies. |

### 2.2 What humans must own (AI agents cannot)

| Area | Why it must be a human | Owner |
|---|---|---|
| Product decisions and priorities, go/no-go | Accountability; agents have no business context outside their prompt | Founder (PO) |
| Legal identity: Impressum, GDPR controller, contracts, AVVs/DPAs, terms acceptance | Legally needs a person or company | Founder + counsel |
| Accounts, billing and credentials (GitHub org, domain, hosting, Azure/Google, geocoding/routing APIs, Sentry, app stores, payments) | Agents must never own secrets or payment methods. Store them in a password manager owned by the founder. | Founder; founding engineer as admin |
| Customer contact: interviews, beta recruiting, support replies, sales calls | Trust, consent and nuance | Founder, later growth/CS hire |
| Real-device and field testing (phones in a van, gloves, sunlight, poor signal) | Agents can't hold a phone | Field-test drivers + founder; tester (AI) writes the scripts |
| Code review and merge approval for auth, data, infra and security changes | AI code needs a responsible human reviewer | Founding engineer |
| Incident response and production access | Needs someone reachable at 7:00 when routes start | Founding engineer (on-call), founder as backup |
| Hiring and paying people | Contracts and money | Founder (HR agent can draft) |
| Final German copy | Native-speaker review for tone and legal wording | Founder or a freelance reviewer |

### 2.3 Cadence and ceremonies

- **Sprint length: 2 weeks**, Monday to Friday of the following week. Sprint 0 is 1 week. No sprint runs over Christmas: 21 Dec–1 Jan is a buffer, and agents may do low-risk prep only.
- Times are CET. Human attendance is required where marked. The AI agents take part asynchronously: the PM turns every outcome into board tasks, and each agent reports status on the board when it runs.

| Ceremony | When | Duration | Attendees | Output |
|---|---|---|---|---|
| Sprint planning | Mon, week 1, 09:30 | 90 min | PO*, founding engineer*, PM | Sprint goal, committed stories, tasks assigned to agents |
| Daily stand-up (async) | Every workday by 09:30 | 10 min to read | Everyone posts on the board; PO and engineer do a 15-min live sync at 09:30 | Board updated, blockers listed |
| Backlog refinement | Wed, week 1, 14:00 | 60 min | PO*, engineer*, PM, designer/tester (async input) | Top ~10 stories meet the Definition of Ready |
| Real-device test session | Thu, week 2, 10:00 | 90 min | Founder/field testers*, tester (scripts) | Device test results, bug reports |
| Sprint review | Fri, week 2, 13:00 | 60 min | PO*, engineer*, PM, advisor; beta drivers from Sprint 5 | Demo **on a real phone**, release decision, backlog updates |
| Retrospective | Fri, week 2, 14:15 | 45 min | PO*, engineer*, PM | 1–3 improvement actions on the board |
| Release | Staging: every merge. Production: weekly on Tue 10:00 during beta. | — | Engineer* | Changelog, smoke test result |

\* human attendance required

### 2.4 Definition of Ready (a story may enter a sprint when…)

1. It is written as a user story ("As a driver, I want … so that …") or as a clearly scoped technical task with a reason.
2. Acceptance criteria are testable (Given/When/Then), including edge cases and the offline behaviour.
3. UI stories have a designer spec or wireframe and **DE + EN copy**.
4. Dependencies are cleared: accounts, API keys and founder decisions are in place before the sprint starts.
5. It has a **privacy flag**: does it touch personal data, add a sub-processor or change retention? If yes, a privacy note is attached.
6. It is sized S or M. L items are split before they enter a sprint.
7. The tester has noted how it will be tested: unit, manual or real device.

### 2.5 Definition of Done

1. Code is merged to `main` through a pull request, reviewed by the founding engineer (required for auth, data, infra and security changes).
2. CI is green: typecheck, unit tests, lint, production build, and `npm audit` with no high or critical issues.
3. New logic has unit tests, and the existing 175+ tests still pass.
4. The tester has verified every acceptance criterion on staging. P0 smoke passes.
5. **Real devices:** UI changes are checked on at least 1 Android and 1 iPhone by a human.
6. **Accessibility:** tap targets ≥ 56 px (primary 72 px), WCAG AA contrast in Day and Night themes, aria-labels present, axe reports no serious issues, and the screen is usable at 360 px width and at text size XL.
7. **i18n:** no hard-coded UI strings, and DE and EN copy are both present.
8. **Privacy and security:** no personal data in logs, no secrets in the client, inputs validated, new processors added to the sub-processor list, retention defined.
9. README, changelog and the test plan are updated where behaviour changed.
10. Deployed to staging and **accepted by the PO**.

### 2.6 Tools

| Need | Tool (suggested) | Set up by |
|---|---|---|
| Repo | GitHub private repo in a company-owned org (2FA enforced) | Founder creates the org; developer pushes the code |
| Board | GitHub Projects (Backlog → Ready → In progress → Review → Done), mirrored on the session task board for agents | PM |
| CI/CD | GitHub Actions: typecheck, test, build, audit on every PR; auto-deploy `main` to staging; manual promotion to prod | Developer + engineer |
| Hosting | EU region only. Candidates: Hetzner (DE), Render Frankfurt, Fly `fra`, Azure West Europe. | Engineer recommends; founder pays |
| Errors and uptime | Sentry (EU data region) or a self-hosted equivalent; an uptime monitor on `/api/health` | Engineer |
| Analytics | Cookie-less, EU-hosted (Plausible or Matomo) plus anonymous product events from our own backend | Engineer |
| Secrets | Password manager owned by the founder; host environment variables. Never `.env` files in the repo. | Founder |
| Docs | This plan and the README in the repo; a decision log as a pinned board issue | PM |
| Feedback and support | Support email on our domain, an in-app feedback link, an EU-hosted form tool | Founder + trainee |

### 2.7 Working agreements

- WIP limit: **1 story in progress per agent** and 2 for the founding engineer. Finish before starting new work.
- Pull requests stay small (< 400 changed lines). Each one references a board item.
- **Never use real customer data in development or tests.** Use the fake address sheets from `OCR_COMPARISON.md`.
- Founder decisions go in the decision log within 48 h of being asked. A blocked decision is escalated at the next stand-up.
- The product is German first. Code, commits and technical docs are in English.
- Agents never create cloud accounts, accept terms or handle keys. They request them on the board.
- Bugs found in the field are written up within 24 h using the bug template in `TEST_PLAN.md`.
- Sprint goals are fixed once planned. New urgent work replaces committed work of the same size, decided by the PO.

---

## 3. Launch-readiness gap analysis

Priority: **Beta** = must have for closed beta · **Launch** = must have for public launch · **Later** = after launch.

| Area | Current state | What's missing | Priority | Owner |
|---|---|---|---|---|
| **Market: target customer** | Undecided: independent drivers, courier subcontractors or fleets | 10–12 interviews; a decision on the beta segment; a check of whether carrier drivers (DHL/Hermes/DPD/GLS/Amazon subcontractors) already get routes on scanners or are forbidden from using private apps | **Beta** (decide by 29 Jan) | Founder (PO); designer writes the interview guide; trainee summarises |
| **Market: competitors** | Not analysed | Comparison of route-planner apps on price and features (e.g. Circuit, Routific, Upper, MyRouteOnline, local German tools) | Beta | Trainee → PO |
| **Market: value proof** | 0 real drivers | Pilot with 5 drivers, then a 20–30 driver beta with metrics (section 1) | Beta | Founder + field drivers |
| **UX: real driver testing** | Built to a spec, never used in a van | Moderated tests in real conditions: sunlight, gloves, one hand, poor signal, 100+ stops | Beta | Designer (script), founder + field testers (run) |
| **UX: language** | English only | i18n framework; German default; translated not-done reasons, errors and help; a German sample route | **Beta** | Developer + designer; founder reviews the copy |
| **UX: route control** | Automatic sort only | Manual reorder, pin first/last stop, end point (depot/home), skip or postpone a stop | Beta | Designer + developer |
| **UX: onboarding** | Empty state with sample route | First-run flow (language, maps app, OCR consent, permissions), short German help | Launch | Designer + developer |
| **Eng: source control** | None, single local copy | Git repo, branch protection, backup | **Beta (now, Sprint 0)** | Founder + developer |
| **Eng: backend and DB** | Only a stateless OCR proxy; data in localStorage | API + database (EU, e.g. Postgres) with migrations and backups | Beta | Founding engineer |
| **Eng: accounts and sync** | None. Clearing browser data loses everything. | Sign-up/login (email magic link or passkey), offline-first sync of route and history, account deletion and export | Beta (backup + login); Launch (multi-device sync) | Founding engineer + developer |
| **Eng: auth/security** | Shared OCR token in the bundle; in-memory rate limit per process | Per-user tokens, per-user OCR quotas, persistent rate limiting, CSP/security headers, secrets management | **Beta** | Founding engineer |
| **Eng: geocoding** | Public Nominatim from the browser, 1 request/s, no DPA | Production geocoder with EU processing and a DPA, server-side proxy with cache. Candidates to evaluate: Geoapify, HERE, Google, or self-hosted Photon/Nominatim on Germany data. | **Beta** | Founding engineer; founder signs |
| **Eng: routing** | Straight-line nearest-neighbour | Real road distances and an optimised order with time windows later. Candidates: GraphHopper (Berlin, EU), HERE, Google Route Optimization, or self-hosted OSRM/Valhalla. | Beta (road-based order); Launch (optimisation quality target met) | Founding engineer + developer |
| **Eng: hosting/HTTPS** | Local only | EU host, domain, TLS, staging and production environments | **Beta** (staging by the pilot) | Founding engineer; founder buys the domain |
| **Eng: CI/CD** | None | GitHub Actions pipeline, auto-deploy to staging, one-click production promotion, rollback | Beta | Developer + engineer |
| **Eng: monitoring** | JSON request logs on the OCR server only | Error tracking (front end + server), uptime alerts, cost/budget alerts, basic dashboards | Beta | Founding engineer |
| **Eng: dependencies** | `xlsx@0.18.5` with open advisories | Switch to the patched SheetJS build or another library; Dependabot | **Beta (Sprint 0)** | Developer |
| **Eng: OCR quality** | Cloud OCR built but never tested with real keys; handwriting accuracy unproven | Real-key test; run the `OCR_COMPARISON.md` protocol; decide provider and default mode; tune the cloud amber threshold | Beta | Developer + tester; founder provides the key |
| **Eng: analytics** | None | Privacy-friendly events that measure the launch KPIs: imports, corrections, time to navigate, retention | Beta | Engineer + developer |
| **Eng: app stores** | PWA only. iOS has no share target. | Optional Google Play listing via TWA. iOS App Store only if beta users demand it (wrappers risk Apple rejection). | Later (Play: Could for launch) | Engineer |
| **QA: test plan** | 175 unit tests; plan out of date (import stubs) | Update the plan to v2 scope (photo/PDF/Word/cloud OCR, accounts, sync); automated end-to-end tests for P0 flows | Beta | Tester |
| **QA: real devices** | Never run on real phones | Device matrix of 3 Android phones (incl. 1 low-end) and 2 iPhones; human test sessions every sprint | **Beta** | Tester (plan) + founder/field testers (run) |
| **QA: beta programme** | None | Beta recruitment, onboarding, feedback form, weekly triage, bug SLA | Beta | Founder + PM + trainee |
| **QA: security testing** | Unit tests for validation only | Security review, light penetration test of auth/API/OCR proxy, dependency scan | Launch (light review for beta) | Engineer + tester; optional external tester |
| **Legal: roles under GDPR** | Not analysed | Settle who is controller and who is processor. A driver uploading recipients' addresses on behalf of a carrier or subcontractor makes us their **processor**, so we need an AVV (Art. 28) in the terms. | **Beta** | Counsel + founder |
| **Legal: documents** | None | Privacy policy (DE/EN), **Impressum** (§ 5 DDG), terms/beta terms, AVV template, sub-processor list (host, OCR, geocoding, routing, monitoring, email), records of processing (Art. 30), TOMs, short DPIA screening | **Beta** | Counsel/DPO; trainee drafts |
| **Legal: data retention** | Data kept indefinitely on the device | Retention rules, e.g. delete addresses from finished routes after N days and keep anonymous stats. Implement automatic deletion. | Beta (rule); Launch (automated) | Counsel + founder decide; engineer implements |
| **Legal: DPAs with vendors** | None signed | Microsoft/Google DPA (OCR), host, geocoding/routing provider, Sentry, email provider | **Beta** | Founder signs; engineer lists the vendors |
| **Legal: other** | — | DPO: probably not mandatory at our size (§ 38 BDSG), but B2B customers will ask, so plan an external DPO. Works council (§ 87 BetrVG) applies if fleets use driver stats. BFSG accessibility: the micro-enterprise exemption is likely, confirm it. | Launch | Counsel |
| **Business: model and pricing** | None | Hypotheses (e.g. free tier + driver Pro subscription; per-seat for subcontractors), price test in beta, payment provider (e.g. Paddle as merchant of record, or Stripe), invoices/VAT | Launch (hypothesis by beta) | Founder; trainee researches |
| **Business: unit costs** | Unknown | Cost per active driver per month: OCR pages × price + geocoding calls (minus cache hits) + routing calls + hosting/monitoring. Set budget alerts. | **Beta** | Founder + engineer; trainee builds the spreadsheet |
| **Business: company basics** | Unknown | Legal entity, business bank account, tax advisor, insurance (liability/cyber) | Launch | Founder |
| **Go-to-market: channels** | None | Driver communities (Facebook/Telegram/WhatsApp groups, forums), subcontractor associations, TikTok/YouTube shorts, SEO for "Tourenplaner Paketzusteller" | Launch (beta: recruiting only) | Growth/CS hire; founder until then |
| **Go-to-market: landing page** | None | German landing page, beta sign-up with double opt-in, privacy policy and Impressum links | **Beta** | Designer + developer; founder writes the copy |
| **Go-to-market: onboarding and activation** | — | Welcome email, 60-second video, first-route checklist | Launch | Growth/CS + designer |
| **Support/ops** | None | Support email, FAQ/help centre (DE), response SLA, incident runbook, status page, on-call rota (engineer + founder) | Beta (email + runbook); Launch (help centre, status page) | Founder + engineer; trainee drafts FAQ and runbook |

---

## 4. Hiring recommendations

Keep it lean. The AI agents cover most of the drafting, coding and test-design throughput. Hire humans only for **accountability, judgement, legal standing, customer contact and the physical world**. Do not hire full-time staff before the beta shows retention.

| Order | Role | Type | Start | Why now | Rough cost (estimate) |
|---|---|---|---|---|---|
| 0 | **Product Owner = Founder** | Not a hire; ≥ 50% time commitment | Now | Someone must decide, talk to drivers and own go/no-go | — |
| 1 | **Founding engineer (full-stack, backend/DevOps focus)** | Freelance, 3 days/week for ~4 months; option to convert to full-time with equity after launch | **4 Jan 2027** (search starts this week) | Backend, accounts, auth, hosting, security and on-call are the largest Beta gaps. AI code needs a responsible human reviewer. | ~€70–100/h in DE, about €7–10k/month at 3 d/wk |
| 2 | **Privacy & IT-law counsel + external DPO** | Fixed-fee package + small monthly DPO retainer | Engage **by 8 Jan**; documents by 12 Feb | GDPR roles, AVV, privacy policy, Impressum and terms are hard blockers for the beta | ~€2–5k one-off + ~€100–300/month (get 2–3 quotes) |
| 3 | **Driver/logistics domain advisor** (ex-driver or subcontractor owner) | Advisor, ~6–8 h/month, paid hourly or with small equity | **Jan 2027** | Opens doors to drivers, validates the segment and workflows, and checks whether carrier rules allow private apps | ~€50–80/h or 0.1–0.25% equity |
| 4 | **Field-test drivers (pool of 5–10)** | Paid per session or a beta stipend | Pilot from 18 Jan; beta from 1 Mar | Real-device, real-route testing is impossible for AI agents | ~€30–50 per session or €100–150 per beta driver |
| 5 | **Growth & customer success generalist** (German native) | Part-time, 20 h/week, freelance or contract | **Feb 2027** (before the beta) | Beta recruiting, onboarding, support, community channels, landing page copy, pricing interviews | ~€2.5–4k/month at 20 h |
| Later | **B2B sales (courier subcontractors/fleets)** | Commission-heavy freelance first | Only if the founder picks the subcontractor/fleet segment and the beta validates it (after May 2027) | Sales cycles to companies need a dedicated owner | Base + commission |
| Later | **Native mobile engineer** | Freelance | Only if PWA limits block growth (iOS share target, background location, App Store demand) | The PWA is enough for beta and launch | — |
| No hire | Full-time designer, QA, PM, marketing agency | — | — | Covered by AI agents plus the people above | — |
| Service providers | Tax advisor (Steuerberater), German copy reviewer (a few hours a month, unless the founder is native) | Freelance | Q1 2027 | Bookkeeping, VAT and final copy | Small |

**Budget envelope (4 months, Jan–Apr):** about €40–55k for people (mostly hire #1) plus €1–3k for infrastructure, APIs and tools. Confirm with the founder (decision 4).

---

## 5. Role definitions

### 5.1 Existing Scrum roles

**Product Owner — Founder (human)**
- **Mission:** Decide what we build and for whom, so the product earns daily use and payment.
- **Responsibilities:** order the backlog; write or approve acceptance criteria; run customer interviews and the pilot/beta relationship; accept stories at review; own the budget, vendors, contracts and credentials; make the release go/no-go call; be the legal contact (Impressum).
- **First 90 days:** target segment decided (29 Jan); 12 interviews done; pilot and closed beta launched; pricing hypothesis tested; hires #1–#3 contracted; all DPAs signed.
- **Required skills:** decisiveness, customer empathy, basic product sense, German.
- **Nice to have:** logistics network, B2B sales experience.
- **KPIs:** decisions answered within 48 h; ≥ 5 driver conversations per sprint; beta and launch dates hit; KPIs from section 1.
- **Reports to:** company/investors. **Time:** ≥ 50%. **Timing:** now.

**Scrum Master / Delivery lead — project-manager (AI), founder accountable**
- **Mission:** Keep the team shipping the right small increments, with risks visible early.
- **Responsibilities:** facilitate ceremonies; maintain the board, roadmap, risk register and decision log; break epics into owner-ready tasks; check DoR/DoD; prepare release checklists; chase founder decisions.
- **First 90 days:** Sprint 0 setup done; 6 sprints run with goals written down; beta entry checklist complete.
- **Required skills:** Scrum, backlog management, risk tracking.
- **Nice to have:** GDPR-aware delivery.
- **KPIs:** sprint goal hit rate ≥ 70%; no decision blocked > 1 week; carry-over < 20% of committed points.
- **Reports to:** Founder. **Time:** each sprint (AI). **Timing:** now.

**Software Developer — software-developer (AI)**
- **Mission:** Turn ready stories into tested, reviewable code quickly.
- **Responsibilities:** implement front-end features (i18n, reorder, onboarding, consent UI); write unit tests; propose technical options with trade-offs; fix bugs; keep the README current; open small PRs for human review.
- **First 90 days:** repo + CI; xlsx fix; German UI; manual reorder; OCR real-key fixes; client side of accounts/sync and of the geocoding/routing switch.
- **Required skills:** React 19, TypeScript, Vite, PWA/service workers, testing with vitest.
- **Nice to have:** offline-first sync patterns, map APIs.
- **KPIs:** stories meeting the DoD per sprint; 0 failing CI on `main`; escaped defects per sprint ≤ 2 major.
- **Reports to:** founding engineer (technical), PO (scope). **Time:** each sprint (AI). **Limits:** no production access, no secrets, all merges reviewed by a human.

**Software Tester — software-tester (AI)**
- **Mission:** Make sure nothing reaches drivers that would lose their data or their route.
- **Responsibilities:** update `TEST_PLAN.md` to the v2 scope; write acceptance criteria with the PO; design real-device and field-test scripts for humans; automate P0 flows (Playwright); triage and write bug reports; run the OCR comparison scoring; release smoke checklists.
- **First 90 days:** plan v2; device matrix and scripts; OCR comparison report; end-to-end suite for the import → route → tick-off → stats flow; beta bug-triage process.
- **Required skills:** test design, exploratory testing, accessibility testing (axe, Lighthouse), Playwright.
- **Nice to have:** security testing basics (OWASP).
- **KPIs:** P0 automated coverage ≥ 80%; escaped blocker bugs = 0; bug report quality (reproducible on the first try ≥ 90%).
- **Reports to:** PM / founding engineer. **Time:** each sprint (AI). **Limits:** humans execute all real-device tests.

**UI Designer — ui-designer (AI)**
- **Mission:** Make the app fast and safe to use one-handed in a van.
- **Responsibilities:** specs for i18n layouts (German strings are ~30% longer), manual reorder, onboarding, consent, account and landing-page flows; DE/EN microcopy; usability test scripts and interview guides; synthesis of field findings into design changes.
- **First 90 days:** interview guide; German copy deck; reorder, onboarding and account flows; landing page; 2 rounds of field-test-driven fixes.
- **Required skills:** mobile UX, accessibility (WCAG AA), UX writing, wireframe specs.
- **Nice to have:** logistics/field-worker UX.
- **KPIs:** task success in field tests ≥ 90% on core tasks; median import-to-navigate ≤ 3 min; 0 serious axe issues.
- **Reports to:** PO. **Time:** each sprint (AI). **Limits:** a native speaker reviews final German copy; humans run the tests.

**Trainee — trainee (AI)**
- **Mission:** Take drafting and research off the team's plate.
- **Responsibilities:** competitor and pricing digests; interview note summaries; first drafts of the privacy policy, FAQ, runbook, sub-processor list and records of processing (all reviewed by counsel or the engineer); cost-model spreadsheet; beta recruitment messages; release notes.
- **First 90 days:** competitor matrix; cost model; legal first drafts; German FAQ (20 questions); beta onboarding pack.
- **Required skills:** clear writing, summarising, structured research.
- **Nice to have:** German legal and logistics vocabulary.
- **KPIs:** turnaround ≤ 1 sprint; ≥ 80% of drafts accepted with only minor edits.
- **Reports to:** PM. **Time:** each sprint (AI). **Limits:** never publishes legal text without counsel review.

### 5.2 Recommended hires

**1. Founding Engineer (Full-Stack, Backend/DevOps focus)**
- **Mission:** Own the architecture, the backend and production, so drivers' data is safe, synced and always available at 7:00.
- **Responsibilities:** design and build the API, database, accounts and offline-first sync; replace the shared OCR token with per-user auth and quotas; integrate production geocoding and routing; set up EU hosting, CI/CD, monitoring, backups and security headers; review all AI-generated PRs; own secrets with the founder; on-call during the beta; produce the technical input for the TOMs/AVV.
- **First 90 days:** (d30) staging live on EU HTTPS, CI/CD, monitoring, provider evaluation done. (d60) accounts + backup + per-user OCR auth + production geocoding live. (d90) road-based routing, retention jobs, security review passed, beta running with ≥ 99.5% crash-free sessions.
- **Required skills:** TypeScript/Node, PostgreSQL, auth (magic link/passkeys/OAuth), cloud hosting in the EU, Docker, CI/CD, web security (OWASP), GDPR-aware engineering, reviewing others' code.
- **Nice to have:** PWA/offline sync (IndexedDB, CRDTs or event logs), routing/geocoding APIs or OSRM/GraphHopper, Sentry, German.
- **KPIs:** beta entry criteria 1, 3, 4 and 7 met by 26 Feb; uptime ≥ 99.5% during driving hours; 0 data-loss incidents; mean time to restore < 2 h; PR review within 1 workday.
- **Reports to:** Founder. **Time:** freelance 3 d/week (convertible to full-time). **Priority:** #1, start 4 Jan 2027.

**2. Privacy & IT-Law Counsel + External Data Protection Officer**
- **Mission:** Make Delivery Route lawful to use with real recipient addresses in Germany/EU.
- **Responsibilities:** settle the controller/processor roles; draft or approve the privacy policy (DE/EN), Impressum, terms/beta terms, AVV template and sub-processor list; review vendor DPAs and third-country transfers; define retention rules; screen for a DPIA; advise on works-council and BFSG questions; act as external DPO if appointed; review data-related stories when flagged.
- **First 90 days:** role analysis memo (by 22 Jan); full document set for beta (by 12 Feb); vendor DPA review; launch sign-off (by 23 Apr).
- **Required skills:** German data-protection law (GDPR, BDSG, TDDDG, DDG), SaaS contracts, AVVs.
- **Nice to have:** logistics/telematics clients, startup-friendly fixed fees, certified DPO (e.g. TÜV/IHK).
- **KPIs:** documents delivered on date; 0 legal blockers at go/no-go; turnaround on data-related questions ≤ 5 workdays.
- **Reports to:** Founder. **Time:** fixed-fee package + retainer. **Priority:** #2, engage by 8 Jan.

**3. Driver / Logistics Domain Advisor**
- **Mission:** Keep the product true to how German parcel drivers actually work.
- **Responsibilities:** introduce 10+ drivers for interviews and the pilot; explain the carrier/subcontractor landscape and rules on private apps; review routing and import behaviour against real tours; join sprint reviews monthly; help define the paying segment.
- **First 90 days:** 10 interview introductions (by 15 Jan); 5 pilot drivers (by 18 Jan); a segment recommendation (by 29 Jan); 10 beta recruits (by 26 Feb).
- **Required skills:** ≥ 2 years as a parcel driver, subcontractor owner or dispatcher in Germany; a network of drivers.
- **Nice to have:** multiple carriers (DHL, Hermes, DPD, GLS, Amazon DSP); German and another driver-community language (e.g. Turkish, Polish, Arabic, Romanian).
- **KPIs:** introductions delivered; number of beta drivers sourced; founder rates the input as useful at retro.
- **Reports to:** Founder. **Time:** advisor, 6–8 h/month. **Priority:** #3, January.

**4. Field-Test Drivers (pool of 5–10)**
- **Mission:** Use the app on real tours and report honestly.
- **Responsibilities:** run the scripted device tests; use the app on real routes during the pilot/beta; send feedback (form + 15-min call every 2 weeks); donate redacted lists or handwritten samples for OCR tests (with written consent).
- **First 90 days:** pilot (2 weeks) plus beta (4–6 weeks) with feedback each sprint.
- **Required skills:** active delivery driver with a smartphone (mixed Android/iPhone, at least 1 low-end Android).
- **Nice to have:** different carriers, cities and rural routes.
- **KPIs:** sessions completed; feedback submitted per sprint; days used per week.
- **Reports to:** Founder (later the growth/CS hire). **Time:** paid per session or stipend. **Priority:** #4, from 18 Jan.

**5. Growth & Customer Success Generalist (part-time)**
- **Mission:** Bring in the right drivers, get them to their first successful route and keep them.
- **Responsibilities:** recruit beta drivers in communities; run beta onboarding and support (email, in-app feedback); keep the FAQ/help centre; write landing page and email copy (DE); run pricing and willingness-to-pay interviews; report weekly on activation and retention; prepare launch channels.
- **First 90 days:** 30 beta sign-ups; support SLA < 24 h met; weekly beta report; German help centre (20 articles); launch channel plan with 3 tested channels and cost per sign-up.
- **Required skills:** German native, community/social marketing, customer support, simple analytics, writing.
- **Nice to have:** logistics or gig-worker audiences, B2B outreach, a second driver-community language.
- **KPIs:** beta sign-ups; activation (first route within 48 h) ≥ 70%; week-4 retention; support response time; cost per acquired driver at launch.
- **Reports to:** Founder. **Time:** part-time 20 h/week. **Priority:** #5, start Feb 2027.

**Later (conditional, defined briefly)**
- **B2B Sales Lead (subcontractors/fleets):** close pilots with 3–5 courier companies. Needs logistics sales experience and German. KPIs: qualified pilots and paid seats. Hire only after the founder picks the B2B segment and the beta validates it. Commission-heavy freelance first.
- **Native Mobile Engineer:** build React Native/Kotlin/Swift wrappers only if PWA limits block growth. Freelance, scoped per project.

---

## 6. Roadmap (sprints to closed beta and public launch)

| Sprint | Dates | Sprint goal | Key backlog items (IDs from section 7) | Founder dependencies |
|---|---|---|---|---|
| **Sprint 0** (1 wk) | 14–18 Dec 2026 | **The team can work safely** | B01 repo + CI, B07 xlsx fix, B22 test plan v2, board setup, interview guide draft, competitor digest, engineer job post, lawyer/DPO quotes | Decisions 1–6 (roles and dates, GitHub org, hire #1, budget, counsel, legal entity) |
| Holiday buffer | 21 Dec–1 Jan | No sprint; peak delivery season, so drivers are unavailable | Agents may draft only: i18n string inventory, German copy deck, legal first drafts | — |
| **Sprint 1** | 4–15 Jan 2027 | **Learn from drivers and get ready for the pilot** | B04 interviews (≥ 8), B03 German UI, B02 staging on EU HTTPS, B06 OCR real-key test + comparison, B05 first real-device pass, B13 manual reorder, pilot privacy notice and consent | Hire #1 starts; OCR key + billing; domain; counsel engaged; advisor introductions |
| **M1 Pilot starts** | Mon 18 Jan | 5 drivers, local data, staging | — | Pilot driver consent |
| **Sprint 2** | 18–29 Jan | **Accounts and backend foundation** | B08 accounts, B09 per-user OCR auth, B11 production geocoding, B14 monitoring, B24 cost model, pilot feedback fixes | **Decision 7: target segment (29 Jan)**; decision 9: geocoding/routing provider + account model |
| **Sprint 3** | 1–12 Feb | **Data is safe and the order is right** | B10 backup/sync, B12 road-based routing, B16 delete/export, B17 consent UI, B19 analytics, B20 landing page + beta sign-up | Legal docs from counsel (12 Feb); DPAs signed |
| **Sprint 4** | 15–26 Feb | **Beta-ready** | B15 legal docs published, B21 support/feedback channel, B22 full regression on the device matrix, light security review, retention rule, beta recruiting (≥ 20) | Go/no-go for beta on Fri 26 Feb |
| **M2 Closed beta** | **Mon 1 Mar** | 20–30 drivers | — | — |
| **Sprint 5** | 1–12 Mar | **Beta learning, week 1–2** | Weekly production releases, top beta bugs, B18 onboarding, B26 end-to-end tests, pricing interviews | Decision 10: pricing hypothesis |
| **Sprint 6** | 15–26 Mar | **Beta learning, week 3–4** | Routing quality tuning, import edge cases from real lists, multi-device sync polish, mid-beta KPI review | — |
| **Sprint 7** | 30 Mar–9 Apr (Easter Mon 29 Mar off) | **Close the launch gaps** | B23 payments (if paid at launch), B22 security review / light pen-test, automated retention deletion, help centre, status page | **M3 Beta exit review (9 Apr):** pricing + launch scope decision |
| **Sprint 8** | 12–23 Apr | **Launch-ready** | Launch criteria check, final legal sign-off, load test (×10 beta volume), launch campaign assets, support rota | **Go/no-go Fri 23 Apr** |
| **Sprint 9** | 26 Apr–7 May | **Launch and hypercare** | Public launch **Tue 4 May**, daily monitoring, fast fixes, first channel experiments | — |

**Milestones:** M0 Sprint 0 done (Fri 18 Dec) → M1 Pilot (Mon 18 Jan) → M2 Closed beta (Mon 1 Mar) → M3 Beta exit review (Fri 9 Apr) → M4 Public launch (Tue 4 May 2027).
**Critical path:** hire #1 starts 4 Jan → accounts + per-user auth + production geocoding (Sprint 2) → backup + routing (Sprint 3) → legal documents + DPAs (12 Feb) → beta. A two-week delay on hire #1 or on the legal documents moves the beta date by about the same amount.

---

## 7. Initial product backlog (prioritised)

MoSCoW is relative to the **closed beta** unless the item says "launch". Size: S ≤ 2 days, M ≤ 1 week, L > 1 week (split before a sprint).

| ID | Story / epic | MoSCoW | Owner role | Size |
|---|---|---|---|---|
| B01 | As the team, we want the code in a protected Git repo with CI (typecheck, test, build, audit) so nothing is lost and every change is checked | Must | Developer (founder creates the org) | S |
| B02 | As a driver, I want to open the app over HTTPS from an EU server so GPS, offline install and share-to-app work | Must | Founding engineer | M |
| B03 | As a German driver, I want the whole app in German (English selectable) incl. not-done reasons, errors and a German sample route | Must | Developer + designer | M |
| B04 | As the PO, I want 10–12 driver interviews and a segment decision so we build for a customer who pays | Must | Founder (designer: guide; trainee: synthesis) | M |
| B05 | As the team, we want every P0 case run on 3 Android + 2 iPhone real devices so we know it works in a van | Must | Tester (scripts) + field testers | M |
| B06 | As a driver with handwritten lists, I want reliable cloud reading, so we validate Azure/Google with real keys and run the OCR comparison | Must | Developer + tester (founder: key) | M |
| B07 | As the team, we want the vulnerable `xlsx` package replaced with a patched build | Must | Developer | S |
| B08 | As a driver, I want to sign up and log in (magic link or passkey) so my data is tied to me | Must | Founding engineer | L |
| B09 | As the company, we want per-user OCR authentication and monthly quotas so the API budget can't be abused | Must | Founding engineer | M |
| B10 | As a driver, I want my route and history backed up and restored on a new phone, also after working offline | Must | Founding engineer + developer | L |
| B11 | As a driver, I want addresses found reliably via a production geocoder (server proxy, cache, EU, DPA) | Must | Founding engineer | M |
| B12 | As a driver, I want stops ordered by real road distance with my start and end point | Must | Founding engineer + developer | L |
| B13 | As a driver, I want to reorder stops, pin the first/last stop and move a stop to the end, because I know my area | Must | Designer + developer | M |
| B14 | As the team, we want error tracking, uptime alerts and budget alerts so we notice problems before drivers do | Must | Founding engineer | S |
| B15 | As a user, I want a privacy policy, Impressum, terms and AVV so I can use the app lawfully with recipient data | Must | Counsel (trainee drafts; founder signs) | M |
| B16 | As a user, I want to export and delete my account and all data (GDPR Art. 15/17/20) | Must | Founding engineer | S |
| B17 | As a driver, I want to know which services see my addresses (OCR, geocoding, maps) and to opt out of cloud OCR | Must | Designer + developer | S |
| B19 | As the PO, I want privacy-friendly product analytics for the launch KPIs (activation, corrections, time to navigate, retention) | Must | Founding engineer + developer | S |
| B20 | As a prospective driver, I want a German landing page with beta sign-up (double opt-in) | Must | Designer + developer (founder: copy) | M |
| B21 | As a beta driver, I want an in-app feedback link and a support email with an answer within 24 h | Must | Founder + trainee (FAQ) | S |
| B22 | As the team, we want an updated test plan (v2 scope), full regression before beta and a security review before launch | Must | Tester + founding engineer | M |
| B24 | As the founder, I want a cost model per active driver per month and budget alerts so pricing covers costs | Must | Founder + trainee + engineer | S |
| B18 | As a new driver, I want a 60-second first-run setup (language, maps app, permissions, OCR consent) | Should (Must for launch) | Designer + developer | M |
| B23 | As a paying driver, I want to subscribe and get VAT-correct invoices (Paddle/Stripe) | Should (Must for launch if paid) | Founding engineer + founder | L |
| B25 | As a driver, I want old finished routes' addresses deleted automatically after the agreed retention period | Should (Must for launch) | Founding engineer | S |
| B26 | As the team, we want automated end-to-end tests for import → route → tick-off → stats | Should | Tester | M |
| B27 | As an Android driver, I want to install the app from Google Play (TWA) | Could | Founding engineer | M |
| B28 | As a driver, I want delivery time windows and "not before 10:00" notes respected in the order | Could (launch+) | Developer + engineer | L |
| B29 | As a subcontractor, I want a dispatcher web view to assign lists to my drivers | Won't (now); revisit after the segment decision (decision 7) | — | L |
| B30 | As a driver, I want proof of delivery (photo/signature) | Won't (carriers' scanners do this) | — | L |

---

## 8. Top risks

| # | Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|---|
| 1 | **No clear paying segment.** Carrier drivers already get routes on scanners or aren't allowed to use private apps. | High | High | Interviews in Sprint 1; advisor input; segment decision by 29 Jan; beta screener asks about current tools and rules | Founder |
| 2 | **Code loss.** No git repo and a single local copy. | High until fixed | High | B01 in Sprint 0, day 1 | Developer + founder |
| 3 | **GDPR/role confusion.** We process recipients' addresses on behalf of carriers or subcontractors; addresses go to Nominatim, OCR and maps. | High | High | Counsel memo by 22 Jan; AVV in terms; EU processors with DPAs; data minimisation; retention; consent UI (B17) | Founder + counsel |
| 4 | **Founding engineer not found by 4 Jan** (holidays). | Medium | High (critical path) | Post this week; use 2 freelance platforms + network; accept 2 d/week to start; Sprint 1 can run without them (i18n, OCR test, staging on a simple host) | Founder (HR agent supports) |
| 5 | **Routing quality is no better than the driver's own order.** | Medium | High | Road-based routing in Sprint 3; manual reorder (B13); measure against drivers' orders in the beta | Engineer + PO |
| 6 | **Handwriting OCR misreads house numbers.** | High | Medium | OCR comparison; cloud by default if better; amber flags + "View original"; field error-rate KPI | Developer + tester |
| 7 | **Variable API costs (OCR, geocoding, routing) exceed the price.** | Medium | Medium | Cost model (B24); geocode cache; per-user quotas (B09); budget alerts; evaluate self-hosting OSM tools | Founder + engineer |
| 8 | **Unreviewed AI-generated code ships security or data bugs.** | Medium | High | Human review of all security, data and infra PRs; DoD gates; security review before launch | Founding engineer |
| 9 | **The founder lacks time as PO and decisions stall.** | Medium | High | Fixed weekly slots (planning, refinement, review); 48-h decision rule; PM escalates at stand-up | Founder + PM |
| 10 | **iOS PWA limits** (no share target, storage eviction, background behaviour) hurt iPhone drivers. | Medium | Medium | Server backup (B10) protects data; test on iPhones every sprint; native wrapper only if the beta shows the need | Engineer |
| 11 | **Beta recruiting is too slow**, since drivers are busy and hard to reach. | Medium | Medium | Advisor network; paid stipend; German community channels; growth/CS hire from Feb | Founder + growth/CS |

---

## 9. Decisions needed from the founder now

1. **Accept your roles:** you are Product Owner (≥ 50% of your time) and the accountable human for releases until the founding engineer joins. Accept the dates: pilot 18 Jan, closed beta 1 Mar, public launch 4 May 2027.
2. **Create a company-owned GitHub org and a password manager this week**, so the code can be pushed to a protected repo on Monday.
3. **Approve hire #1** (freelance founding engineer, 3 d/week, start 4 Jan) and let HR post the role this week.
4. **Set the budget envelope** for Jan–Apr (proposal: about €40–55k for people + €1–3k for infrastructure and APIs).
5. **Engage privacy/IT-law counsel + an external DPO.** Pick from 2–3 quotes by 8 Jan.
6. **Legal entity and Impressum:** which company or person is the provider and the GDPR contact?
7. **Target segment for the beta (by 29 Jan, after interviews).** Recommendation: independent drivers and small courier subcontractors (2–20 drivers). Fleets and dispatcher features come later.
8. **Cloud OCR:** approve one provider account (Azure West Europe or Google EU) with a budget alert. The OCR comparison then decides whether "Auto (cloud)" becomes the default.
9. **Geocoding/routing provider and account model (by 29 Jan):** commercial API (faster) vs self-hosted OSM tools (cheaper, more ops); email magic link vs passkey login.
10. **Business model hypothesis for the beta:** free beta, then e.g. freemium + driver Pro subscription. Pricing is tested during the beta and decided at M3 (9 Apr).
11. **Data retention rule:** e.g. addresses from finished routes deleted after 30 days, anonymous stats kept. Confirm with counsel.

---

**Next milestone: M0 "Sprint 0 done" on Fri 18 Dec 2026.** The repo and CI are live, the xlsx fix and test plan v2 are merged, the engineer role is posted, counsel quotes are requested, and decisions 1–6 are made.
