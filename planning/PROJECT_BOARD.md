# Proposed GitHub Project board

A GitHub Project can't be created without authentication (GitHub CLI or an API token). Once you're logged in, create a Project named **Delivery Route app** with the columns below. Then add each card as an issue with the matching label.

Columns / labels: **Development**, **Testing**, **Mobile**, **Updates**, **Deploy**, **Planning**.

## Development

- [ ] German UI (i18n; the app is English-only today)
- [ ] Production geocoding (replace direct-from-browser Nominatim)
- [ ] Road routing and manual stop reorder
- [ ] Accounts, sync, and per-user OCR quota (replace the shared OCR token)
- [ ] Turn on cloud handwriting OCR once an Azure (EU) or Google key exists

## Testing

- [ ] Run `OCR_COMPARISON.md` on real handwritten lists once a cloud OCR key exists
- [ ] Real-phone validation (Android and iOS browsers, installed PWA)
- [ ] Real-driver pilot feedback sessions
- [ ] Keep the automated suite green (200+ tests) in CI

## Mobile

- [ ] Finish the Expo Android port: import screen, OCR, PDF and Word import
- [ ] Offline-first storage and the camera/OCR pipeline
- [ ] Set up a CI/CD build (EAS) and an internal test track on Google Play
- [ ] iOS build for the closed beta (around March 2027)

## Deploy

- [ ] Permanent free hosting (Netlify or Cloudflare Pages) using `deploy/DEPLOY.md`
- [ ] Host the OCR proxy server with the secrets set in the hosting dashboard, not in git

## Planning

- [ ] Founder decisions in `PROJECT_PLAN.md` section 9
- [ ] Legal: Impressum, privacy policy, terms, AVV (needs counsel)
- [ ] Pricing: free trial by stops (first 10–15)

## Updates

- [ ] Keep `updates/PROJECT_STATE.md` and `CHANGELOG.md` current after each sprint
- [ ] Add `NEXT_SPRINT.md` to `planning/` when it's written
