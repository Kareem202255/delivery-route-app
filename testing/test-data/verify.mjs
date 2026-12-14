// Runs test-data files through the app's own import code (src/lib/importers.ts + parse.ts) inside headless Chrome,
// served by Vite, and compares with ground_truth.csv. OCR uses the on-device engine (tesseract), offline mode.
// Usage (from delivery-app/):  node test-data/verify.mjs [fileFilter]
// Uses a running dev server on :5173 if there is one; otherwise starts a temporary Vite on :5190 and stops it after.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, navigate, evaluate } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '..');
const filter = process.argv[2];

const CASES = [
  { id: '01 paste', files: ['01_simple_paste.txt'], mode: 'paste' },
  { id: '02 paste', files: ['02_whatsapp_dispatch.txt'], mode: 'paste' },
  { id: '03 csv ,', files: ['03_manifest.csv'] },
  { id: '03 csv ;', files: ['03_manifest_semicolon.csv'] },
  { id: '04 xlsx', files: ['04_tour.xlsx'] },
  { id: '05a docx', files: ['05a_paragraphs.docx'] },
  { id: '05b docx', files: ['05b_table.docx'] },
  { id: '06 pdf', files: ['06_route_text.pdf'] },
  { id: '07 scan pdf', files: ['07_scanned.pdf'] },
  { id: '08 photo', files: ['08_printed_photo.jpg'], mode: 'photos' },
  { id: '09 hand neat', files: ['09_handwritten_neat.jpg'], mode: 'photos' },
  { id: '10 hand messy', files: ['10_handwritten_messy.jpg'], mode: 'photos' },
  { id: '11 blurry', files: ['11_blurry_lowlight.jpg'], mode: 'photos' },
  { id: '12 2 pages', files: ['12_multipage_p1.jpg', '12_multipage_p2.jpg'], mode: 'photos' },
  { id: '13 edge', files: ['13_edge_cases.txt'], mode: 'paste' },
  { id: '14 200 csv', files: ['14_large_200_stops.csv'] },
  { id: '15 empty', files: ['15_empty.txt'] },
  { id: '16 .doc', files: ['16_old_word.doc'] },
].filter((c) => !filter || c.id.includes(filter) || c.files.some((f) => f.includes(filter)));

const MIME = {
  txt: 'text/plain', csv: 'text/csv', pdf: 'application/pdf', jpg: 'image/jpeg', doc: 'application/msword',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function readGroundTruth() {
  const text = readFileSync(join(HERE, 'ground_truth.csv'), 'utf8').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

async function reachable(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
}

async function ensureServer() {
  for (const base of ['http://localhost:5173', 'http://127.0.0.1:5173']) if (await reachable(`${base}/src/lib/parse.ts`)) return { base };
  const base = 'http://127.0.0.1:5190';
  const proc = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5190', '--strictPort', '--host', '127.0.0.1'], {
    cwd: APP,
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    if (await reachable(`${base}/src/lib/parse.ts`)) return { base, stop: () => proc.kill() };
    await new Promise((r) => setTimeout(r, 300));
  }
  proc.kill();
  throw new Error('Vite did not start');
}

// Runs in the page.
async function runCase(payload) {
  const [imp, parse] = window.__mods;
  const files = payload.files.map(
    (f) => new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.type }),
  );
  const opts = { mode: 'device', online: false };
  const signal = new AbortController().signal;
  const t0 = performance.now();
  let res;
  try {
    if (payload.mode === 'paste') res = { drafts: parse.parseText(await files[0].text()) };
    else if (payload.mode === 'photos') res = await imp.importImages(files, opts, () => {}, signal);
    else res = await imp.importFile(files[0], opts, () => {}, signal);
  } catch (e) {
    return { error: e.message, ms: Math.round(performance.now() - t0) };
  }
  const ms = Math.round(performance.now() - t0);
  const { stops, merged } = parse.mergeDuplicates(res.drafts);
  return {
    ms,
    raw: res.drafts.length,
    merged,
    engine: res.engine?.label,
    stops: stops.map((d) => ({
      address: d.address,
      parcels: d.parcels,
      note: d.note,
      confidence: d.confidence,
      flag: parse.flagDraft(d),
      norm: parse.normalizeAddress(d.address),
    })),
    gtKeys: payload.gt.map((g) => parse.normalizeAddress(`${g.street} ${g.house_no}`)),
  };
}

function lev(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}
/** Smallest edit distance between `key` and any same-length window of `text`. */
function windowDist(key, text) {
  let best = Infinity;
  for (let len = Math.max(1, key.length - 2); len <= key.length + 2; len++)
    for (let i = 0; i + len <= Math.max(text.length, len); i++) best = Math.min(best, lev(key, text.slice(i, i + len)));
  return best;
}

function compare(result, gt) {
  const real = gt.filter((g) => Number(g.parcels) > 0 && g.street && !g.street.startsWith('('));
  const keys = result.gtKeys;
  const used = new Set();
  const rows = gt.map((g, i) => {
    const key = keys[i];
    if (!key || g.street.startsWith('(')) return { g, match: 'n/a' };
    let best = null;
    result.stops.forEach((s, si) => {
      const exact = ` ${s.norm} `.includes(` ${key} `);
      const d = exact ? 0 : windowDist(key, s.norm);
      if (!best || d < best.d) best = { s, si, d, exact };
    });
    // "close" = a human would recognise it (OCR spelling noise such as ß→B), but the house number must be there.
    const tol = Math.max(3, Math.round(key.length * 0.2));
    if (!best || best.d > tol) return { g, match: 'missed' };
    used.add(best.si);
    const no = key.split(' ').pop();
    const hasNo = !g.house_no || best.s.norm.split(' ').includes(no);
    const match = best.exact ? 'exact' : hasNo ? `close(${best.d})` : 'no-house-no';
    return { g, s: best.s, match, parcelsOk: best.s.parcels === Number(g.parcels) };
  });
  const expectedKeys = new Map();
  real.forEach((g) => {
    const k = keys[gt.indexOf(g)];
    expectedKeys.set(k, (expectedKeys.get(k) ?? 0) + Number(g.parcels));
  });
  return {
    rows,
    expectedStops: expectedKeys.size,
    expectedParcels: [...expectedKeys.values()].reduce((a, b) => a + b, 0),
    extras: result.stops.filter((_, i) => !used.has(i)),
  };
}

const groundTruth = readGroundTruth();
const server = await ensureServer();
const browser = await launchBrowser({ port: 9334 });
const report = [];
try {
  const { cdp } = browser;
  await navigate(cdp, `${server.base}/`);
  await evaluate(cdp, `Promise.all([import('/src/lib/importers.ts'), import('/src/lib/parse.ts')]).then((m) => { window.__mods = m; return true; })`);
  for (const c of CASES) {
    const gt = groundTruth.filter((g) => c.files.includes(g.file) && g.line_no !== '' && !g.line_no.includes('-'));
    const payload = {
      mode: c.mode ?? 'file',
      files: c.files.map((f) => ({ name: f, type: MIME[f.split('.').pop()], b64: readFileSync(join(HERE, f)).toString('base64') })),
      gt,
    };
    process.stdout.write(`${c.id} … `);
    const result = await evaluate(cdp, `(${runCase.toString()})(${JSON.stringify(payload)})`);
    if (result.error) {
      console.log(`error after ${result.ms} ms: ${result.error}`);
      report.push({ case: c.id, error: result.error, ms: result.ms });
      continue;
    }
    const cmp = compare(result, gt);
    const parcels = result.stops.reduce((n, s) => n + s.parcels, 0);
    const flagged = result.stops.filter((s) => s.flag).length;
    const found = cmp.rows.filter((r) => r.match === 'exact' || r.match.startsWith('close')).length;
    const noNumber = cmp.rows.filter((r) => r.match === 'no-house-no').length;
    const exact = cmp.rows.filter((r) => r.match === 'exact').length;
    const scored = cmp.rows.filter((r) => r.match !== 'n/a').length;
    const parcelsOk = cmp.rows.filter((r) => r.parcelsOk).length;
    const summary = {
      case: c.id,
      ms: result.ms,
      engine: result.engine,
      expected: { stops: cmp.expectedStops, parcels: cmp.expectedParcels },
      actual: { rawLines: result.raw, stops: result.stops.length, parcels, flagged, merged: result.merged },
      addressesFound: `${found}/${scored} (${exact} exact)${noNumber ? `, ${noNumber} lost house no.` : ''}`,
      parcelsCorrect: `${parcelsOk}/${scored}`,
      extras: cmp.extras.map((s) => `${s.address} [${s.parcels}]${s.flag ? ` {${s.flag}}` : ''}`),
      perLine: cmp.rows.map((r) => ({
        line: r.g.line_no,
        expected: `${r.g.street} ${r.g.house_no}, ${r.g.postcode} ${r.g.city} [${r.g.parcels}] flag=${r.g.expect_flag}`,
        match: r.match,
        actual: r.s ? `${r.s.address} [${r.s.parcels}]${r.s.note ? ` note="${r.s.note}"` : ''}` : '',
        conf: r.s?.confidence,
        flag: r.s?.flag ?? null,
      })),
      stops: result.stops,
    };
    report.push(summary);
    console.log(
      `${result.ms} ms | stops ${result.stops.length} (exp ${cmp.expectedStops}) | parcels ${parcels} (exp ${cmp.expectedParcels}) | ` +
        `flagged ${flagged} | merged ${result.merged} | found ${summary.addressesFound} | parcels ok ${summary.parcelsCorrect} | extras ${cmp.extras.length}`,
    );
  }
} finally {
  await browser.close();
  server.stop?.();
}
const out = join(HERE, filter ? `verify_results.${filter.replace(/\W+/g, '_')}.json` : 'verify_results.json');
writeFileSync(out, JSON.stringify({ ranAt: new Date().toISOString(), report }, null, 2));
console.log(`\nDetails: ${out}`);
