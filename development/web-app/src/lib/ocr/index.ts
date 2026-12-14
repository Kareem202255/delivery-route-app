import { CloudOcrProvider } from './cloud';
import type { Engines } from './engine';
import { prepareForUpload, preprocessImage } from './preprocess';
import { tesseractProvider } from './tesseract';

export * from './types';
export { readImages, CLOUD_UNAVAILABLE, type EngineInfo, type ReadProgress, type ReadResult } from './engine';

export const cloudProvider = new CloudOcrProvider({
  baseUrl: import.meta.env.VITE_OCR_API_URL ?? '',
  token: __OCR_ACCESS_TOKEN__,
});

/** Cloud engine (Azure / Google behind our /api/ocr proxy) with tesseract.js on the device as fallback. */
export const engines: Engines = {
  device: { provider: tesseractProvider, prepare: preprocessImage },
  cloud: { provider: cloudProvider, prepare: prepareForUpload, status: (signal) => cloudProvider.status(signal) },
};
