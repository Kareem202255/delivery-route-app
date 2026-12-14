import type { DraftStop } from '../types';
import { parseCsv, parseOcrLines, parseRows, parseText } from './parse';
import { detectFileKind } from './fileKind';
import { isScannedPage, reconstructLines, tableRows, type PdfTextItem } from './pdfLines';
import type { OcrMode } from '../types';
import { abortError, engines, isAbortError, OcrError, readImages, type EngineInfo, type ReadProgress } from './ocr';

export const OCR_FAILED = "Couldn't read this list. Try a sharper photo in better light, or paste the text.";
export const DOC_UNSUPPORTED = "Old .doc files aren't supported. Save as .docx or PDF and try again.";

/** Error whose message is safe to show to the driver as-is. */
export class ImportError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'ImportError';
  }
}

export interface ImportResult {
  drafts: DraftStop[];
  /** Images the stops were read from (photos, scanned PDF pages), for "View original". */
  sources: Blob[];
  /** Which OCR engine read the images; absent when no OCR was needed. */
  engine?: EngineInfo;
}

export type ImportProgress = ReadProgress;

type OnProgress = (p: ImportProgress) => void;

/** How photos and scanned pages are read: the driver's setting plus whether the phone is online. */
export interface OcrOptions {
  mode: OcrMode;
  online: boolean;
}

async function recognize(images: (Blob | HTMLCanvasElement)[], ocrOpts: OcrOptions, onProgress: OnProgress, signal: AbortSignal) {
  try {
    return await readImages(images, ocrOpts, engines, onProgress, signal);
  } catch (e) {
    if (isAbortError(e)) throw e;
    console.error(e instanceof OcrError ? e.cause ?? e : e);
    throw new ImportError(OCR_FAILED, e);
  }
}

export async function importImages(images: Blob[], ocrOpts: OcrOptions, onProgress: OnProgress, signal: AbortSignal): Promise<ImportResult> {
  const result = await recognize(images, ocrOpts, onProgress, signal);
  const drafts = parseOcrLines(result.lines, result.lowConfidence);
  if (drafts.length === 0) throw new ImportError(OCR_FAILED);
  return { drafts, sources: images, engine: result.engine };
}

const canvasToBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.85));

async function importPdf(file: File, ocrOpts: OcrOptions, onProgress: OnProgress, signal: AbortSignal): Promise<ImportResult> {
  onProgress({ label: 'Opening PDF…', pct: null });
  const [pdfjs, { default: workerSrc }] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const base = new URL(`${import.meta.env.BASE_URL}pdfjs/`, window.location.href).href;

  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    wasmUrl: `${base}wasm/`,
    standardFontDataUrl: `${base}standard_fonts/`,
    iccUrl: `${base}iccs/`,
  });
  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch (e) {
    void task.destroy();
    const name = (e as { name?: string })?.name;
    throw new ImportError(
      name === 'PasswordException'
        ? 'This PDF is password-protected. Remove the password or export it again, then try again.'
        : `Could not open "${file.name}". The PDF may be damaged.`,
      e,
    );
  }

  type Page = { kind: 'text'; lines: string[] } | { kind: 'scan'; canvas: HTMLCanvasElement };
  const pages: Page[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      if (signal.aborted) throw abortError();
      onProgress({ label: `Reading PDF page ${n} of ${doc.numPages}…`, pct: Math.round(((n - 1) / doc.numPages) * 100) });
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const lines = reconstructLines(content.items.filter((i): i is PdfTextItem & typeof i => 'str' in i));
      if (!isScannedPage(lines)) {
        pages.push({ kind: 'text', lines });
      } else {
        const unscaled = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(4, 2000 / Math.max(unscaled.width, unscaled.height)) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport }).promise;
        pages.push({ kind: 'scan', canvas });
      }
      page.cleanup();
    }
  } finally {
    void task.destroy();
  }

  const scans = pages.flatMap((p) => (p.kind === 'scan' ? [p.canvas] : []));
  const ocrResult = scans.length ? await recognize(scans, ocrOpts, onProgress, signal) : undefined;
  const ocrLines = ocrResult?.lines ?? [];

  const drafts: DraftStop[] = [];
  let textRun: string[] = [];
  let scanIndex = 0;
  const flushText = () => {
    if (textRun.length) {
      const rows = tableRows(textRun);
      drafts.push(...(rows ? parseRows(rows) : parseText(textRun.join('\n'))));
    }
    textRun = [];
  };
  for (const p of pages) {
    if (p.kind === 'text') {
      textRun.push(...p.lines);
    } else {
      flushText();
      const idx = scanIndex++;
      drafts.push(...parseOcrLines(ocrLines.filter((l) => l.page === idx), ocrResult?.lowConfidence));
    }
  }
  flushText();

  if (drafts.length === 0 && scans.length) throw new ImportError(OCR_FAILED);
  return { drafts, sources: await Promise.all(scans.map(canvasToBlob)), engine: ocrResult?.engine };
}

function htmlTableRows(table: HTMLTableElement): string[][] {
  return Array.from(table.rows, (r) => Array.from(r.cells, (c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim()));
}

async function importDocx(file: File): Promise<ImportResult> {
  const mod = await import('mammoth');
  const mammoth = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod;
  const arrayBuffer = await file.arrayBuffer();
  // Delivery lists in Word are often tables; raw text would put every cell on its own line.
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer });
  const dom = new DOMParser().parseFromString(html, 'text/html');
  const tables = Array.from(dom.querySelectorAll('table')).filter((t) => !t.parentElement?.closest('table'));
  if (tables.some((t) => t.rows.length > 1)) {
    return { drafts: tables.flatMap((t) => parseRows(htmlTableRows(t))), sources: [] };
  }
  const { value: text } = await mammoth.extractRawText({ arrayBuffer });
  return { drafts: parseText(text), sources: [] };
}

async function importSheet(file: File): Promise<ImportResult> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: '' });
  return { drafts: parseRows(rows), sources: [] };
}

/** Imports any supported file, auto-detecting PDF, Word, Excel, CSV, text or image. */
export async function importFile(file: File, ocrOpts: OcrOptions, onProgress: OnProgress, signal: AbortSignal): Promise<ImportResult> {
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const kind = detectFileKind(file.name, file.type, head);
  try {
    switch (kind) {
      case 'image':
        return await importImages([file], ocrOpts, onProgress, signal);
      case 'pdf':
        return await importPdf(file, ocrOpts, onProgress, signal);
      case 'docx':
        onProgress({ label: 'Reading Word document…', pct: null });
        return await importDocx(file);
      case 'doc':
        throw new ImportError(DOC_UNSUPPORTED);
      case 'sheet':
        onProgress({ label: 'Reading spreadsheet…', pct: null });
        return await importSheet(file);
      case 'csv':
        return { drafts: parseRows(parseCsv(await file.text())), sources: [] };
      case 'text':
        return { drafts: parseText(await file.text()), sources: [] };
      default:
        throw new ImportError(`"${file.name}" isn't a supported file. Use a PDF, Word (.docx), Excel, CSV or TXT file, or a photo.`);
    }
  } catch (e) {
    if (e instanceof ImportError || isAbortError(e)) throw e;
    console.error(e);
    throw new ImportError(`Could not read "${file.name}". ${e instanceof Error ? e.message : ''}`.trim(), e);
  }
}
