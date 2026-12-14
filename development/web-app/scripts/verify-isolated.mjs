// Runs test-data/verify.mjs without touching a dev server that is already running on :5173: a patched copy in the
// temp folder always starts its own Vite on :5190 (and stops it after). Results still go to test-data/.
// Usage (from delivery-app/):  node scripts/verify-isolated.mjs [fileFilter]
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dataDir = join(import.meta.dirname, '..', 'test-data');
let src = readFileSync(join(dataDir, 'verify.mjs'), 'utf8');
const patches = [
  [/const HERE = .*;/, `const HERE = ${JSON.stringify(dataDir)};`],
  [/from '\.\/cdp\.mjs'/, `from ${JSON.stringify(pathToFileURL(join(dataDir, 'cdp.mjs')).href)}`],
  [/^\s*for \(const base of \['http:\/\/localhost:5173'.*$/m, ''],
];
for (const [re, to] of patches) {
  if (!re.test(src)) throw new Error(`verify.mjs changed, cannot patch ${re}`);
  src = src.replace(re, to);
}
const tmp = join(tmpdir(), `verify-isolated-${process.pid}.mjs`);
writeFileSync(tmp, src);
try {
  await import(pathToFileURL(tmp).href);
} finally {
  rmSync(tmp, { force: true });
}
