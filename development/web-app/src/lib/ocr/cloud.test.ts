import { describe, expect, it, vi } from 'vitest';
import { CloudOcrError, CloudOcrProvider, type HttpRequest, type Transport } from './cloud';
import { abortError, CLOUD_LOW_CONFIDENCE, isAbortError, type OcrProgress } from './types';

const OK_BODY = {
  text: 'Hauptstr. 5, Berlin 3x\nGartenweg 7',
  lines: [
    { text: 'Hauptstr. 5, Berlin 3x', confidence: 0.902, page: 0 },
    { text: 'Gartenweg 7', confidence: 0.412, page: 1 },
    { text: '  ', confidence: 0.9, page: 0 },
  ],
  provider: 'azure',
};

function transport(respond: (r: HttpRequest) => Promise<{ status: number; body: unknown }>) {
  return vi.fn<Transport>(respond);
}

const pages = [new Blob(['a'], { type: 'image/jpeg' }), new Blob(['b'], { type: 'image/jpeg' })];

describe('CloudOcrProvider.recognize', () => {
  it('posts the images with the token and scales confidence 0–1 → 0–100', async () => {
    const t = transport(async (r) => {
      r.onUploadProgress?.(0.5);
      r.onUploaded?.();
      return { status: 200, body: OK_BODY };
    });
    const p = new CloudOcrProvider({ token: 'tok', transport: t });
    const progress: OcrProgress[] = [];
    const r = await p.recognize(pages, (x) => progress.push(x), new AbortController().signal);

    expect(r.lines).toEqual([
      { text: 'Hauptstr. 5, Berlin 3x', confidence: 90.2, page: 0 },
      { text: 'Gartenweg 7', confidence: 41.2, page: 1 },
    ]);
    expect(r.text).toBe(OK_BODY.text);
    expect(p.lowConfidence).toBe(CLOUD_LOW_CONFIDENCE);

    const req = t.mock.calls[0][0];
    expect(req).toMatchObject({ method: 'POST', url: '/api/ocr', headers: { 'X-OCR-Token': 'tok' } });
    expect((req.body as FormData).getAll('image')).toHaveLength(2);
    expect(progress.map((x) => x.phase)).toEqual(['uploading', 'uploading', 'processing']);
  });

  it('uses the configured base URL', async () => {
    const t = transport(async () => ({ status: 200, body: OK_BODY }));
    await new CloudOcrProvider({ baseUrl: 'https://ocr.example.com/', transport: t }).recognize(pages, () => {}, new AbortController().signal);
    expect(t.mock.calls[0][0].url).toBe('https://ocr.example.com/api/ocr');
  });

  it('throws CloudOcrError with the server message on HTTP errors', async () => {
    const t = transport(async () => ({ status: 502, body: { error: { code: 'provider_error', message: 'The reading service is unavailable.' } } }));
    const err = await new CloudOcrProvider({ transport: t }).recognize(pages, () => {}, new AbortController().signal).catch((e) => e);
    expect(err).toBeInstanceOf(CloudOcrError);
    expect(err).toMatchObject({ kind: 'http', status: 502, message: 'The reading service is unavailable.' });
  });

  it('rejects malformed responses', async () => {
    const t = transport(async () => ({ status: 200, body: { nope: true } }));
    await expect(new CloudOcrProvider({ transport: t }).recognize(pages, () => {}, new AbortController().signal)).rejects.toMatchObject({
      kind: 'bad-response',
    });
  });

  it('passes AbortSignal through and rejects with AbortError', async () => {
    const ctrl = new AbortController();
    const t = transport(
      (r) => new Promise((_, reject) => r.signal.addEventListener('abort', () => reject(abortError()))),
    );
    const pending = new CloudOcrProvider({ transport: t }).recognize(pages, () => {}, ctrl.signal);
    ctrl.abort();
    expect(isAbortError(await pending.catch((e) => e))).toBe(true);
  });

  it('allows more time for more pages', async () => {
    const t = transport(async () => ({ status: 200, body: OK_BODY }));
    const p = new CloudOcrProvider({ transport: t });
    await p.recognize([pages[0]], () => {}, new AbortController().signal);
    await p.recognize(pages, () => {}, new AbortController().signal);
    expect(t.mock.calls[0][0].timeoutMs).toBe(30_000);
    expect(t.mock.calls[1][0].timeoutMs).toBe(40_000);
  });
});

describe('CloudOcrProvider.status', () => {
  it('returns enabled + provider from /api/ocr/status', async () => {
    const t = transport(async () => ({ status: 200, body: { enabled: true, provider: 'google' } }));
    expect(await new CloudOcrProvider({ transport: t }).status(new AbortController().signal)).toEqual({ enabled: true, provider: 'google' });
    expect(t.mock.calls[0][0]).toMatchObject({ method: 'GET', url: '/api/ocr/status', timeoutMs: 4000 });
  });

  it.each([
    ['server off', async () => ({ status: 200, body: { enabled: false, provider: 'none' } })],
    ['no backend (dev proxy 500 / static host 404)', async () => ({ status: 404, body: undefined })],
    ['network error', async () => Promise.reject(new CloudOcrError('network', 'x'))],
    ['HTML instead of JSON', async () => ({ status: 200, body: undefined })],
  ])('reports disabled on %s', async (_, respond) => {
    const t = transport(respond as never);
    expect(await new CloudOcrProvider({ transport: t }).status(new AbortController().signal)).toEqual({ enabled: false, provider: 'none' });
  });
});
