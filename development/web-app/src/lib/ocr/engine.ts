import type { OcrMode } from '../../types';
import type { CloudStatus } from './cloud';
import { abortError, isAbortError, type OcrImage, type OcrProgress, type OcrProvider, type OcrResult } from './types';

export const CLOUD_UNAVAILABLE = 'Cloud reading unavailable — reading on this phone instead.';
export const DEVICE_LABEL = 'This phone';

const PROVIDER_NAMES: Record<string, string> = { azure: 'Azure', google: 'Google' };
export const cloudLabel = (provider: string) => `Cloud (${PROVIDER_NAMES[provider] ?? provider})`;

export interface ReadProgress {
  label: string;
  /** 0–100, null for indeterminate steps. */
  pct: number | null;
  /** Shown alongside progress once set, e.g. the cloud fallback notice. */
  notice?: string;
}

export interface EngineInfo {
  kind: 'cloud' | 'device';
  /** For the review caption "Read with: …". */
  label: string;
  /** The cloud was tried and failed, so the device read the list. */
  fellBack: boolean;
}

export interface ReadResult extends OcrResult {
  engine: EngineInfo;
  /** Confidence floor (0–100) to flag this engine's lines with. */
  lowConfidence: number;
}

export type OcrSource = Blob | HTMLCanvasElement;

interface Engine {
  provider: OcrProvider;
  /** Per-engine image preparation (tesseract: grayscale + contrast; cloud: downscaled colour JPEG). */
  prepare: (img: OcrSource) => Promise<OcrImage>;
}
export interface Engines {
  device: Engine;
  cloud: Engine & { status: (signal: AbortSignal) => Promise<CloudStatus> };
}

export interface ReadOptions {
  mode: OcrMode;
  online: boolean;
}

export function progressLabel(p: OcrProgress): ReadProgress {
  const pct = Math.round(p.progress * 100);
  switch (p.phase) {
    case 'recognizing':
      return { label: `Reading text… ${pct}%`, pct };
    case 'uploading':
      return { label: pct > 0 ? `Uploading… ${pct}%` : 'Uploading…', pct };
    case 'processing':
      return { label: 'Reading handwriting…', pct: null };
    default:
      return { label: 'Preparing text reader…', pct: null };
  }
}

async function run(engine: Engine, images: OcrSource[], report: (p: ReadProgress) => void, signal: AbortSignal) {
  const prepared: OcrImage[] = [];
  for (let i = 0; i < images.length; i++) {
    if (signal.aborted) throw abortError();
    report({ label: images.length > 1 ? `Preparing page ${i + 1} of ${images.length}…` : 'Preparing photo…', pct: null });
    prepared.push(await engine.prepare(images[i]));
  }
  return engine.provider.recognize(prepared, (p) => report(progressLabel(p)), signal);
}

/**
 * Reads images with the cloud engine when the driver allows it (`auto`), the phone is online and the server has a
 * provider configured; otherwise on the device. If the cloud read fails for any reason other than Cancel, the
 * device reads the same images and `CLOUD_UNAVAILABLE` is attached to all further progress and to the result.
 */
export async function readImages(
  images: OcrSource[],
  opts: ReadOptions,
  engines: Engines,
  onProgress: (p: ReadProgress) => void,
  signal: AbortSignal,
): Promise<ReadResult> {
  let notice: string | undefined;
  const report = (p: ReadProgress) => onProgress(notice ? { ...p, notice } : p);

  if (opts.mode === 'auto' && opts.online) {
    report({ label: 'Connecting…', pct: null });
    const status = await engines.cloud.status(signal).catch((e: unknown) => {
      if (signal.aborted || isAbortError(e)) throw abortError();
      return { enabled: false, provider: 'none' };
    });
    if (status.enabled) {
      try {
        const r = await run(engines.cloud, images, report, signal);
        return {
          ...r,
          engine: { kind: 'cloud', label: cloudLabel(status.provider), fellBack: false },
          lowConfidence: engines.cloud.provider.lowConfidence,
        };
      } catch (e) {
        if (signal.aborted || isAbortError(e)) throw abortError();
        console.warn('Cloud OCR failed; reading on the device instead.', e);
        notice = CLOUD_UNAVAILABLE;
      }
    }
  }

  const r = await run(engines.device, images, report, signal);
  return {
    ...r,
    engine: { kind: 'device', label: DEVICE_LABEL, fellBack: notice !== undefined },
    lowConfidence: engines.device.provider.lowConfidence,
  };
}
