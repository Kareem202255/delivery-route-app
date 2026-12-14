// Copies OCR / PDF runtime files from node_modules into public/ so they are served from our own origin
// (no CDN at runtime) and cached by the service worker after first use. Runs on postinstall, predev, prebuild.
import { cpSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = (...p) => join(root, 'node_modules', ...p);
const pub = (...p) => join(root, 'public', ...p);

const files = [
  [nm('tesseract.js', 'dist', 'worker.min.js'), pub('ocr', 'worker.min.js')],
  // tesseract.js picks one of these at runtime depending on WASM SIMD support (LSTM-only engine).
  ...['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'].map((f) => [
    nm('tesseract.js-core', f),
    pub('ocr', 'core', f),
  ]),
  ...['eng', 'deu'].map((l) => [
    nm('@tesseract.js-data', l, '4.0.0_best_int', `${l}.traineddata.gz`),
    pub('ocr', 'lang', `${l}.traineddata.gz`),
  ]),
];
const dirs = [
  [nm('pdfjs-dist', 'wasm'), pub('pdfjs', 'wasm')],
  [nm('pdfjs-dist', 'standard_fonts'), pub('pdfjs', 'standard_fonts')],
  [nm('pdfjs-dist', 'iccs'), pub('pdfjs', 'iccs')],
];

let copied = 0;
for (const [src, dest] of files) {
  if (!existsSync(src)) {
    console.warn(`[copy-assets] missing ${src} (run npm install)`);
    continue;
  }
  if (existsSync(dest) && statSync(dest).size === statSync(src).size) continue;
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(src, dest);
  copied++;
}
for (const [src, dest] of dirs) {
  if (!existsSync(src)) {
    console.warn(`[copy-assets] missing ${src} (run npm install)`);
    continue;
  }
  cpSync(src, dest, { recursive: true, filter: (p) => !p.endsWith('.map') });
  copied++;
}
console.log(`[copy-assets] OCR/PDF assets ready in public/ (${copied} updated)`);
