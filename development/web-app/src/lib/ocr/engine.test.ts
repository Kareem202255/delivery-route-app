import { describe, expect, it, vi } from 'vitest';
import { CloudOcrError, type CloudStatus } from './cloud';
import { CLOUD_UNAVAILABLE, progressLabel, readImages, type Engines, type ReadProgress } from './engine';
import { abortError, CLOUD_LOW_CONFIDENCE, DEVICE_LOW_CONFIDENCE, isAbortError, type OcrProvider, type OcrResult } from './types';

const DEVICE_RESULT: OcrResult = { text: 'device', lines: [{ text: 'Hauptstr. 5', confidence: 75, page: 0 }] };
const CLOUD_RESULT: OcrResult = { text: 'cloud', lines: [{ text: 'Gartenweg 7', confidence: 96, page: 0 }] };

function setup(opts: { status?: CloudStatus | Error; cloud?: OcrProvider['recognize'] } = {}) {
  const device = { id: 'tesseract', lowConfidence: DEVICE_LOW_CONFIDENCE, recognize: vi.fn(async () => DEVICE_RESULT) };
  const cloud = {
    id: 'cloud',
    lowConfidence: CLOUD_LOW_CONFIDENCE,
    recognize: vi.fn(opts.cloud ?? (async () => CLOUD_RESULT)),
  };
  const status = vi.fn(async () => {
    if (opts.status instanceof Error) throw opts.status;
    return opts.status ?? { enabled: true, provider: 'azure' };
  });
  const engines: Engines = {
    device: { provider: device, prepare: vi.fn(async (img) => img) },
    cloud: { provider: cloud, prepare: vi.fn(async (img) => img), status },
  };
  const progress: ReadProgress[] = [];
  return { engines, device, cloud, status, progress, onProgress: (p: ReadProgress) => progress.push(p) };
}

const images = [new Blob(['a']), new Blob(['b'])];
const signal = () => new AbortController().signal;

describe('readImages: engine selection', () => {
  it('uses the cloud when Auto, online and the server has a provider', async () => {
    const t = setup();
    const r = await readImages(images, { mode: 'auto', online: true }, t.engines, t.onProgress, signal());
    expect(r.text).toBe('cloud');
    expect(r.engine).toEqual({ kind: 'cloud', label: 'Cloud (Azure)', fellBack: false });
    expect(r.lowConfidence).toBe(CLOUD_LOW_CONFIDENCE);
    expect(t.device.recognize).not.toHaveBeenCalled();
    expect(t.engines.cloud.prepare).toHaveBeenCalledTimes(2);
  });

  it('labels Google as Cloud (Google)', async () => {
    const t = setup({ status: { enabled: true, provider: 'google' } });
    const r = await readImages(images, { mode: 'auto', online: true }, t.engines, t.onProgress, signal());
    expect(r.engine.label).toBe('Cloud (Google)');
  });

  it('uses the device when the server has no provider, without a notice', async () => {
    const t = setup({ status: { enabled: false, provider: 'none' } });
    const r = await readImages(images, { mode: 'auto', online: true }, t.engines, t.onProgress, signal());
    expect(r.engine).toEqual({ kind: 'device', label: 'This phone', fellBack: false });
    expect(r.lowConfidence).toBe(DEVICE_LOW_CONFIDENCE);
    expect(t.cloud.recognize).not.toHaveBeenCalled();
    expect(t.progress.some((p) => p.notice)).toBe(false);
  });

  it('skips the cloud entirely when offline or set to "On this phone only"', async () => {
    for (const opts of [
      { mode: 'auto', online: false },
      { mode: 'device', online: true },
    ] as const) {
      const t = setup();
      const r = await readImages(images, opts, t.engines, t.onProgress, signal());
      expect(r.engine.kind).toBe('device');
      expect(t.status).not.toHaveBeenCalled();
      expect(t.cloud.recognize).not.toHaveBeenCalled();
    }
  });
});

describe('readImages: fallback', () => {
  it.each([
    ['network error', new CloudOcrError('network', 'offline')],
    ['5xx', new CloudOcrError('http', 'down', 502)],
    ['timeout', new CloudOcrError('timeout', 'slow')],
    ['unexpected error', new Error('boom')],
  ])('falls back to the device on %s and shows the notice', async (_, err) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = setup({ cloud: async () => Promise.reject(err) });
    const r = await readImages(images, { mode: 'auto', online: true }, t.engines, t.onProgress, signal());
    expect(r.text).toBe('device');
    expect(r.engine).toEqual({ kind: 'device', label: 'This phone', fellBack: true });
    expect(r.lowConfidence).toBe(DEVICE_LOW_CONFIDENCE);
    expect(t.device.recognize).toHaveBeenCalledOnce();
    expect(t.engines.device.prepare).toHaveBeenCalledWith(images[0]);
    expect(t.progress.at(-1)?.notice).toBe(CLOUD_UNAVAILABLE);
    expect(CLOUD_UNAVAILABLE).toBe('Cloud reading unavailable — reading on this phone instead.');
  });

  it('uses the device, without a notice, if the status check fails', async () => {
    const t = setup({ status: new Error('status failed') });
    const r = await readImages(images, { mode: 'auto', online: true }, t.engines, t.onProgress, signal());
    expect(r.engine).toEqual({ kind: 'device', label: 'This phone', fellBack: false });
    expect(t.cloud.recognize).not.toHaveBeenCalled();
  });

  it('does not fall back on Cancel', async () => {
    const ctrl = new AbortController();
    const t = setup({
      cloud: async () => {
        ctrl.abort();
        throw abortError();
      },
    });
    const err = await readImages(images, { mode: 'auto', online: true }, t.engines, t.onProgress, ctrl.signal).catch((e) => e);
    expect(isAbortError(err)).toBe(true);
    expect(t.device.recognize).not.toHaveBeenCalled();
  });

  it('propagates device failures after a fallback (the import then shows the usual message)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const t = setup({ cloud: async () => Promise.reject(new CloudOcrError('network', 'x')) });
    t.device.recognize.mockRejectedValueOnce(new Error('tesseract failed'));
    await expect(readImages(images, { mode: 'auto', online: true }, t.engines, t.onProgress, signal())).rejects.toThrow('tesseract failed');
  });
});

describe('progressLabel', () => {
  it('shows Uploading… then Reading handwriting… for the cloud', () => {
    expect(progressLabel({ phase: 'uploading', progress: 0 })).toEqual({ label: 'Uploading…', pct: 0 });
    expect(progressLabel({ phase: 'uploading', progress: 0.456 })).toEqual({ label: 'Uploading… 46%', pct: 46 });
    expect(progressLabel({ phase: 'processing', progress: 0 })).toEqual({ label: 'Reading handwriting…', pct: null });
    expect(progressLabel({ phase: 'recognizing', progress: 0.5 })).toEqual({ label: 'Reading text… 50%', pct: 50 });
    expect(progressLabel({ phase: 'loading', progress: 0.2 })).toEqual({ label: 'Preparing text reader…', pct: null });
  });
});
