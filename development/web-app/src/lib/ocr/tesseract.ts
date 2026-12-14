import type { Block } from 'tesseract.js';
import { abortError, DEVICE_LOW_CONFIDENCE, OcrError, type OcrImage, type OcrLine, type OcrProvider } from './types';

// Served from public/ocr (copied from node_modules by scripts/copy-assets.mjs), so no CDN is involved.
// The service worker caches these on first use; tesseract.js additionally caches the language data in IndexedDB.
const asset = (path: string) => new URL(`${import.meta.env.BASE_URL}ocr/${path}`, window.location.href).href;

const LANGS = ['eng', 'deu'];

function linesOf(blocks: Block[] | null, page: number): OcrLine[] {
  const out: OcrLine[] = [];
  for (const b of blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines) {
        const text = l.text.trim();
        if (text) out.push({ text, confidence: l.confidence, page });
      }
  return out;
}

export const tesseractProvider: OcrProvider = {
  id: 'tesseract',
  lowConfidence: DEVICE_LOW_CONFIDENCE,
  async recognize(images, onProgress, signal) {
    if (signal.aborted) throw abortError();
    let current = 0;
    let lastStatus = '';
    const mod = await import('tesseract.js');
    const Tesseract = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod;
    let worker: Awaited<ReturnType<typeof Tesseract.createWorker>> | undefined;
    let rejectAbort: (e: unknown) => void = () => {};
    const aborted = new Promise<never>((_, reject) => (rejectAbort = reject));
    const onAbort = () => {
      void worker?.terminate();
      rejectAbort(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });

    const run = async () => {
      try {
        worker = await Tesseract.createWorker(LANGS, Tesseract.OEM.LSTM_ONLY, {
          workerPath: asset('worker.min.js'),
          corePath: asset('core/'),
          langPath: asset('lang'),
          // Load the worker from its real URL (not a blob) so the service worker can serve it offline.
          workerBlobURL: false,
          // Failures already reject the pending promise; without a handler tesseract.js also throws uncaught.
          errorHandler: () => {},
          logger: (m) => {
            lastStatus = m.status;
            if (m.status === 'recognizing text') {
              onProgress({ phase: 'recognizing', progress: (current + m.progress) / images.length });
            } else {
              onProgress({ phase: 'loading', progress: m.progress });
            }
          },
        });
      } catch (e) {
        if (signal.aborted) throw abortError();
        throw new OcrError(`Could not start the text reader (${lastStatus || 'loading'}).`, e);
      }
      try {
        const lines: OcrLine[] = [];
        const texts: string[] = [];
        for (current = 0; current < images.length; current++) {
          if (signal.aborted) throw abortError();
          const img: OcrImage = images[current];
          const { data } = await worker.recognize(img, {}, { text: true, blocks: true });
          texts.push(data.text);
          lines.push(...linesOf(data.blocks, current));
        }
        onProgress({ phase: 'recognizing', progress: 1 });
        return { text: texts.join('\n'), lines };
      } catch (e) {
        if (signal.aborted) throw abortError();
        throw new OcrError('Text recognition failed.', e);
      } finally {
        void worker.terminate();
      }
    };

    try {
      return await Promise.race([run(), aborted]);
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  },
};
