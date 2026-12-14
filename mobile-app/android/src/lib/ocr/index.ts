import { requireOptionalNativeModule } from 'expo-modules-core';
import { abortError, MLKIT_LOW_CONFIDENCE, OcrError, type OcrLine } from './types';

export * from './types';

/** Native side lives in `modules/mlkit-ocr` (Android: ML Kit Text Recognition v2, Latin script, on-device). */
interface MlkitOcrModule {
  recognize(uri: string): Promise<{ text: string; confidence: number }[]>;
}

const native = requireOptionalNativeModule<MlkitOcrModule>('MlkitOcr');

/** False in Expo Go and in builds without the `mlkit-ocr` module; photo import then shows a clear message. */
export const ocrAvailable = () => native !== null;

export const OCR_UNAVAILABLE =
  'Reading photos needs the full app build. In this test app, paste the text or import a PDF, Word, Excel or CSV file.';

export interface ReadProgress {
  label: string;
  pct: number | null;
}

/** Reads text lines from local image files (`file://` URIs), one page per image. */
export async function readImages(
  uris: string[],
  onProgress: (p: ReadProgress) => void,
  signal: AbortSignal,
): Promise<{ lines: OcrLine[]; lowConfidence: number }> {
  if (!native) throw new OcrError(OCR_UNAVAILABLE);
  const lines: OcrLine[] = [];
  for (let page = 0; page < uris.length; page++) {
    if (signal.aborted) throw abortError();
    onProgress({
      label: uris.length > 1 ? `Reading page ${page + 1} of ${uris.length}…` : 'Reading text…',
      pct: Math.round((page / uris.length) * 100),
    });
    let res: { text: string; confidence: number }[];
    try {
      res = await native.recognize(uris[page]);
    } catch (e) {
      throw new OcrError('Text recognition failed', e);
    }
    for (const l of res) lines.push({ text: l.text, confidence: Math.round(l.confidence * 100), page });
  }
  if (signal.aborted) throw abortError();
  return { lines, lowConfidence: MLKIT_LOW_CONFIDENCE };
}
