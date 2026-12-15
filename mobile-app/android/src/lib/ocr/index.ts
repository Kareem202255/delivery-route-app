import { requireOptionalNativeModule } from 'expo';
import { cloudConfig, cloudEnabled, cloudRecognize } from './cloud';
import { toOcrLines, type NativeLine } from './lines';
import { abortError, CLOUD_LOW_CONFIDENCE, isAbortError, MLKIT_LOW_CONFIDENCE, OcrError, type OcrLine } from './types';

export * from './types';
export { toOcrLines, type NativeLine } from './lines';

/** Native side lives in `modules/mlkit-ocr` (Android: ML Kit Text Recognition v2, Latin script, on-device). */
interface MlkitOcrModule {
  recognize(uri: string): Promise<NativeLine[]>;
}

const native = requireOptionalNativeModule<MlkitOcrModule>('MlkitOcr');

/** False in Expo Go, on iOS (no Vision module yet) and in builds without `mlkit-ocr`; photo import then explains why. */
export const ocrAvailable = () => native !== null;

/** The build points at our OCR proxy (`EXPO_PUBLIC_OCR_API_URL`). Off by default. */
export const cloudOcrConfigured = () => cloudConfig() !== null;

export const OCR_UNAVAILABLE =
  'Reading photos needs the full app build. In this test app, paste the text or import a PDF, Word, Excel or CSV file.';
export const CLOUD_UNAVAILABLE = 'Cloud reading unavailable, so this phone read the list.';

export interface ReadProgress {
  label: string;
  pct: number | null;
}

export interface ReadOptions {
  /** Driver setting `auto` and the phone is online. Only used when the build has a cloud URL. */
  allowCloud?: boolean;
}

export interface ReadResult {
  lines: OcrLine[];
  /** Confidence floor (0–100) for amber flags on these lines. */
  lowConfidence: number;
  engine: 'device' | 'cloud';
  /** Shown to the driver, e.g. when the cloud failed and the phone read the list instead. */
  notice?: string;
}

async function readOnDevice(m: MlkitOcrModule, uris: string[], onProgress: (p: ReadProgress) => void, signal: AbortSignal) {
  const lines: OcrLine[] = [];
  for (let page = 0; page < uris.length; page++) {
    if (signal.aborted) throw abortError();
    onProgress({
      label: uris.length > 1 ? `Reading page ${page + 1} of ${uris.length}…` : 'Reading text…',
      pct: Math.round((page / uris.length) * 100),
    });
    let res: NativeLine[];
    try {
      res = await m.recognize(uris[page]);
    } catch (e) {
      throw new OcrError('Text recognition failed', e);
    }
    lines.push(...toOcrLines(Array.isArray(res) ? res : [], page));
  }
  if (signal.aborted) throw abortError();
  return lines;
}

/**
 * Reads text lines from local image files (`file://` URIs), one page per image. With a cloud URL in the build and
 * `allowCloud`, our proxy is tried first; any failure other than Cancel falls back to ML Kit on the phone.
 */
export async function readImages(
  uris: string[],
  onProgress: (p: ReadProgress) => void,
  signal: AbortSignal,
  opts: ReadOptions = {},
): Promise<ReadResult> {
  if (!native) throw new OcrError(OCR_UNAVAILABLE);
  let notice: string | undefined;
  const cfg = opts.allowCloud ? cloudConfig() : null;
  if (cfg) {
    onProgress({ label: 'Connecting…', pct: null });
    if (await cloudEnabled(cfg, signal)) {
      try {
        onProgress({ label: uris.length > 1 ? `Uploading ${uris.length} pages…` : 'Uploading…', pct: null });
        const lines = await cloudRecognize(cfg, uris, signal);
        return { lines, lowConfidence: CLOUD_LOW_CONFIDENCE, engine: 'cloud' };
      } catch (e) {
        if (signal.aborted || isAbortError(e)) throw abortError();
        console.warn('Cloud OCR failed; reading on the phone instead.', e);
        notice = CLOUD_UNAVAILABLE;
      }
    }
  }
  const lines = await readOnDevice(native, uris, onProgress, signal);
  return { lines, lowConfidence: MLKIT_LOW_CONFIDENCE, engine: 'device', ...(notice ? { notice } : {}) };
}
