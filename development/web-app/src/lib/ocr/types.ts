export type OcrImage = Blob | HTMLCanvasElement;

export interface OcrLine {
  text: string;
  /** 0–100 */
  confidence: number;
  /** Index into the `images` array passed to `recognize`. */
  page: number;
}

export interface OcrResult {
  text: string;
  lines: OcrLine[];
}

export interface OcrProgress {
  /**
   * `loading`: fetching/initialising the engine or language data; `recognizing`: reading the images on the device;
   * `uploading`: sending images to the cloud reader; `processing`: waiting for the cloud reader's result.
   */
  phase: 'loading' | 'recognizing' | 'uploading' | 'processing';
  /** 0–1 across all images for `recognizing`/`uploading`, 0–1 of the current step for `loading`, 0 for `processing`. */
  progress: number;
}

/** Tesseract confidences below this (0–100) are flagged amber. */
export const DEVICE_LOW_CONFIDENCE = 70;
/**
 * Cloud confidences (provider 0–1, scaled to 0–100) below this are flagged. Cloud engines report high confidence
 * for most handwriting and drop clearly on doubtful words, so the floor is higher than tesseract's. Tune with real lists.
 */
export const CLOUD_LOW_CONFIDENCE = 80;

/**
 * Swappable text recognition. The on-device implementation is tesseract.js; a cloud handwriting provider
 * (Google Vision / Azure Read) can implement the same interface. Must reject with an `AbortError`
 * DOMException when `signal` aborts, and with `OcrError` when the engine can't run.
 */
export interface OcrProvider {
  readonly id: string;
  /** Confidence floor (0–100) for amber "hard to read" flags on this provider's lines. */
  readonly lowConfidence: number;
  recognize(images: OcrImage[], onProgress: (p: OcrProgress) => void, signal: AbortSignal): Promise<OcrResult>;
}

export class OcrError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'OcrError';
  }
}

export const isAbortError = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

export const abortError = () => new DOMException('Cancelled', 'AbortError');
