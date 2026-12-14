export interface OcrLine {
  text: string;
  /** 0–100 */
  confidence: number;
  /** Index into the images passed to `recognize`. */
  page: number;
}

export interface OcrResult {
  lines: OcrLine[];
}

/** Tesseract confidences below this (0–100) are flagged amber. */
export const DEVICE_LOW_CONFIDENCE = 70;
/** Cloud confidences (provider 0–1, scaled to 0–100) below this are flagged. */
export const CLOUD_LOW_CONFIDENCE = 80;
/** ML Kit line confidences (0–1, scaled to 0–100) below this are flagged. Tune with real lists. */
export const MLKIT_LOW_CONFIDENCE = 75;

export class OcrError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'OcrError';
  }
}

/** Hermes has no DOMException, so aborts are plain Errors named `AbortError` (same check as the web app). */
export const isAbortError = (e: unknown) => e instanceof Error && e.name === 'AbortError';

export const abortError = () => {
  const e = new Error('Cancelled');
  e.name = 'AbortError';
  return e;
};
