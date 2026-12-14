# Put the test version online (free)

The app is a static site: `npm run build` writes everything into `dist/` (about 20 MiB, 54 files, largest file
3.7 MiB). Reading photos works on the phone itself, so no server is needed. Cloud reading is off in this version;
Settings says "Cloud reading not available on this version" and imports silently read on the phone.

All three hosts below are free for this use and give you an `https://…` address automatically. HTTPS is required:
without it the phone blocks the camera, GPS and "Add to Home screen".

## Before every deploy

```powershell
cd delivery-app
npm run build             # type-checks, then writes dist/
npm run preview:prod      # optional: open http://localhost:4173 and click through, Ctrl+C to stop
```

`preview:prod` serves `dist/` exactly like the hosts do (no `/api`), so what you see there is what friends get.

Don't create a `.env` with `OCR_ACCESS_TOKEN` before building a public test version: that value is built into the app.

## Option A: Netlify Drop (easiest, no tools)

1. Run `npm run build`.
2. Open <https://app.netlify.com/drop> and sign up / log in (free account, so the site doesn't expire).
3. Drag the **`dist` folder** (not `delivery-app`) onto the page. After a few seconds you get an address like
   `https://random-name-123.netlify.app`.
4. Optional: *Site configuration → Change site name* for a nicer address.

**Update later:** build again, open the site in Netlify → *Deploys* → drag the new `dist` folder onto
"Need to update your site? Drag and drop your site output folder here".

Headers and the app-route fallback come from `dist/_headers` and `dist/_redirects` (copied from `public/`).

## Option B: Cloudflare Pages (command line)

1. Free account at <https://dash.cloudflare.com/sign-up>.
2. Once: `npx wrangler login` (opens the browser to confirm).
3. Deploy:

   ```powershell
   npm run build
   npx wrangler pages deploy dist --project-name delivery-route
   ```

   The first run asks to create the project; answer yes, production branch `main`. You get
   `https://delivery-route.pages.dev`.

**Update later:** the same two commands. Each deploy also gets its own preview address; the `.pages.dev` one always
shows the latest.

Notes: Cloudflare limits files to 25 MiB each and 20,000 files; this app is far below (largest file 3.7 MiB).
Wrangler may print "Infinite loop detected … rule ignored" for `_redirects`: harmless, Cloudflare handles app
routes by itself.

## Option C: Vercel (command line)

1. Free account at <https://vercel.com/signup>.
2. From `delivery-app/`:

   ```powershell
   npx vercel login
   npx vercel --prod
   ```

   First run: accept the defaults ("Link to existing project?" no, directory `./`). Vercel reads `vercel.json`,
   uploads the source (not `node_modules`, `dist`, `test-data` or `.env`, see `.vercelignore`), builds it and prints
   `https://<project>.vercel.app`.

**Update later:** `npx vercel --prod` again.

## Netlify with Git (optional)

If the code is on GitHub: Netlify → *Add new site → Import an existing project*. `netlify.toml` sets the build command
(`npm run build`), publish folder (`dist`) and Node 22, so every push redeploys.

## What testers should know

- Open the link on the phone in Chrome (Android) or Safari (iPhone), then *Add to Home screen*.
- Everything they enter stays on their phone (Settings shows "Test version — data stays on your phone").
- The first photo import downloads the reading engine (~8 MiB) once; after that it also works offline.
- After an update, testers get the new version the next time they open the app while online (sometimes it takes a
  second reopen, because the app is cached for offline use).
