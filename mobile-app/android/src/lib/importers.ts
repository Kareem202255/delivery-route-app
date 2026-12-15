import * as XLSX from 'xlsx';
import type { DraftStop } from '../types';
import { parseCsv, parseOcrLines, parseRows, parseText } from './parse';
import { detectFileKind } from './fileKind';
import { isScannedPage, reconstructLines, tableRows } from './pdfLines';
import { PdfError, readPdf } from './pdfText';
import { readDocx } from './docx';
import { decodeUtf8 } from './utf8';
import { isAbortError, OcrError, ocrAvailable, OCR_UNAVAILABLE, readImages, type ReadOptions, type ReadProgress } from './ocr';

export const OCR_FAILED = "Couldn't read this list. Try a sharper photo in better light, or paste the text.";
export const DOC_UNSUPPORTED = "Old .doc files aren't supported. Save as .docx or PDF and try again.";
export const SCAN_UNSUPPORTED =
  'This PDF is a scan (a picture of a list). Reading scans needs the full app build. Paste the text or use a PDF with selectable text.';
/** Scanned page whose picture isn't a JPEG (e.g. fax-style black and white), so there is nothing to hand to OCR. */
export const SCAN_UNREADABLE =
  "This PDF is a scan we can't open yet. Take a photo of the printed list with Photo, or paste the text.";

/** Error whose message is safe to show to the driver as-is. */
export class ImportError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'ImportError';
  }
}

export interface ImportResult {
  drafts: DraftStop[];
  /** Extra line for the review screen, e.g. the cloud reader failed and the phone read the list. */
  notice?: string;
}

export type ImportProgress = ReadProgress;
type OnProgress = (p: ImportProgress) => void;

/** A picked file: name/MIME from the picker, bytes read by the caller (keeps this module free of native APIs). */
export interface PickedFile {
  name: string;
  mimeType?: string;
  bytes: Uint8Array;
  /** `file://` URI, needed only for photos (OCR reads from disk). */
  uri?: string;
}

/** Writes scanned-page JPEGs to disk for OCR; injected so tests don't need expo-file-system. */
export type SaveJpeg = (bytes: Uint8Array, index: number) => string;

async function recognize(uris: string[], onProgress: OnProgress, signal: AbortSignal, opts?: ReadOptions) {
  try {
    return await readImages(uris, onProgress, signal, opts);
  } catch (e) {
    if (isAbortError(e)) throw e;
    if (e instanceof OcrError && e.message === OCR_UNAVAILABLE) throw new ImportError(OCR_UNAVAILABLE, e);
    console.error(e instanceof OcrError ? (e.cause ?? e) : e);
    throw new ImportError(OCR_FAILED, e);
  }
}

export async function importImages(
  uris: string[],
  onProgress: OnProgress,
  signal: AbortSignal,
  opts?: ReadOptions,
): Promise<ImportResult> {
  const result = await recognize(uris, onProgress, signal, opts);
  const drafts = parseOcrLines(result.lines, result.lowConfidence);
  if (drafts.length === 0) throw new ImportError(OCR_FAILED);
  return result.notice ? { drafts, notice: result.notice } : { drafts };
}

export async function importPdf(
  file: PickedFile,
  onProgress: OnProgress,
  signal: AbortSignal,
  saveJpeg?: SaveJpeg,
): Promise<ImportResult> {
  onProgress({ label: 'Opening PDF…', pct: null });
  let pages: ReturnType<typeof readPdf>;
  try {
    pages = readPdf(file.bytes);
  } catch (e) {
    throw new ImportError(
      e instanceof PdfError && e.code === 'encrypted'
        ? 'This PDF is password-protected. Remove the password or export it again, then try again.'
        : `Could not open "${file.name}". The PDF may be damaged.`,
      e,
    );
  }

  type Page = { kind: 'text'; lines: string[] } | { kind: 'scan'; jpeg?: Uint8Array };
  const read: Page[] = pages.map((p) => {
    const lines = reconstructLines(p.items);
    return isScannedPage(lines) ? { kind: 'scan', jpeg: p.jpeg } : { kind: 'text', lines };
  });

  const scans = read.flatMap((p) => (p.kind === 'scan' && p.jpeg ? [p.jpeg] : []));
  let ocr: Awaited<ReturnType<typeof recognize>> | undefined;
  if (scans.length && saveJpeg) {
    try {
      ocr = await recognize(scans.map(saveJpeg), onProgress, signal);
    } catch (e) {
      if (!(e instanceof ImportError && e.message === OCR_UNAVAILABLE)) throw e;
    }
  }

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
  for (const p of read) {
    if (p.kind === 'text') {
      textRun.push(...p.lines);
    } else {
      flushText();
      if (!p.jpeg) continue;
      const idx = scanIndex++;
      if (ocr) drafts.push(...parseOcrLines(ocr.lines.filter((l) => l.page === idx), ocr.lowConfidence));
    }
  }
  flushText();

  if (drafts.length === 0 && read.some((p) => p.kind === 'scan')) {
    if (!ocr && !ocrAvailable()) throw new ImportError(SCAN_UNSUPPORTED);
    throw new ImportError(scans.length ? OCR_FAILED : SCAN_UNREADABLE);
  }
  return { drafts };
}

export async function importDocx(bytes: Uint8Array): Promise<ImportResult> {
  const { tables, text } = await readDocx(bytes);
  // Delivery lists in Word are often tables; raw text would put every cell on its own line.
  if (tables.some((t) => t.length > 1)) return { drafts: tables.flatMap((t) => parseRows(t)) };
  return { drafts: parseText(text) };
}

export function importSheet(bytes: Uint8Array): ImportResult {
  const wb = XLSX.read(bytes, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: '' });
  return { drafts: parseRows(rows) };
}

/** Imports any supported file, auto-detecting PDF, Word, Excel, CSV, text or image. */
export async function importFile(file: PickedFile, onProgress: OnProgress, signal: AbortSignal, saveJpeg?: SaveJpeg): Promise<ImportResult> {
  const kind = detectFileKind(file.name, file.mimeType ?? '', file.bytes.subarray(0, 4096));
  try {
    switch (kind) {
      case 'image':
        if (!file.uri) throw new ImportError(OCR_FAILED);
        return await importImages([file.uri], onProgress, signal);
      case 'pdf':
        return await importPdf(file, onProgress, signal, saveJpeg);
      case 'docx':
        onProgress({ label: 'Reading Word document…', pct: null });
        return await importDocx(file.bytes);
      case 'doc':
        throw new ImportError(DOC_UNSUPPORTED);
      case 'sheet':
        onProgress({ label: 'Reading spreadsheet…', pct: null });
        return importSheet(file.bytes);
      case 'csv':
        return { drafts: parseRows(parseCsv(decodeUtf8(file.bytes))) };
      case 'text':
        return { drafts: parseText(decodeUtf8(file.bytes)) };
      default:
        throw new ImportError(`"${file.name}" isn't a supported file. Use a PDF, Word (.docx), Excel, CSV or TXT file.`);
    }
  } catch (e) {
    if (e instanceof ImportError || isAbortError(e)) throw e;
    console.error(e);
    throw new ImportError(`Could not read "${file.name}". ${e instanceof Error ? e.message : ''}`.trim(), e);
  }
}
