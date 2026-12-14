import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.ts';
import { disabledReason, loadConfig, type Config } from './config.ts';
import { createProvider } from './providers/index.ts';
import { ProviderError, type VisionProvider } from './providers/types.ts';
import { sniffImage } from './validate.ts';

const TOKEN = 'test-token-123';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const HEIC = new Uint8Array([0, 0, 0, 24, ...Buffer.from('ftypheic'), 0, 0, 0, 0]);
const PDF = new Uint8Array(Buffer.from('%PDF-1.7\n%âãÏÓ\n'));

function config(over: Partial<Config> = {}): Config {
  return {
    ...loadConfig({ OCR_PROVIDER: 'azure', AZURE_VISION_ENDPOINT: 'https://x.cognitiveservices.azure.com', AZURE_VISION_KEY: 'k', OCR_ACCESS_TOKEN: TOKEN }),
    ...over,
  };
}

function fakeProvider(read?: VisionProvider['read']): VisionProvider & { read: ReturnType<typeof vi.fn> } {
  return {
    id: 'azure',
    label: 'Azure AI Vision',
    supports: (m) => m !== 'image/heic',
    read: vi.fn(read ?? (async () => [{ text: 'Hauptstr. 5, Berlin 3x', confidence: 0.93 }])),
  };
}

let server: Server | undefined;
afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())));

async function start(opts: { config?: Partial<Config>; provider?: VisionProvider | null } = {}) {
  const logs: Record<string, unknown>[] = [];
  const provider = opts.provider === undefined ? fakeProvider() : opts.provider;
  server = createServer(createApp({ config: config(opts.config), provider, log: (e) => logs.push(e) }));
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  return { base, logs, provider };
}

const form = (...images: { bytes: Uint8Array; type: string }[]) => {
  const f = new FormData();
  images.forEach((img, i) => f.append('image', new Blob([img.bytes.slice()], { type: img.type }), `p${i}.jpg`));
  return f;
};

const post = (base: string, body: RequestInit['body'], headers: Record<string, string> = { 'X-OCR-Token': TOKEN }) =>
  fetch(`${base}/api/ocr`, { method: 'POST', body, headers });

const jpeg = { bytes: JPEG, type: 'image/jpeg' };
const json = async (res: Response): Promise<any> => res.json();

describe('GET /api/ocr/status', () => {
  it('reports the configured provider', async () => {
    const { base } = await start();
    const res = await fetch(`${base}/api/ocr/status`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await json(res)).toEqual({ enabled: true, provider: 'azure' });
  });

  it('reports disabled when no provider is configured', async () => {
    const { base } = await start({ provider: null, config: { provider: 'none' } });
    expect(await json(await fetch(`${base}/api/ocr/status`))).toEqual({ enabled: false, provider: 'none' });
  });
});

describe('POST /api/ocr', () => {
  it('returns text, lines (0–1 confidence, page index) and provider for multipart uploads', async () => {
    const { base, provider } = await start();
    const res = await post(base, form(jpeg, { bytes: PNG, type: 'image/png' }));
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({
      text: 'Hauptstr. 5, Berlin 3x\nHauptstr. 5, Berlin 3x',
      lines: [
        { text: 'Hauptstr. 5, Berlin 3x', confidence: 0.93, page: 0 },
        { text: 'Hauptstr. 5, Berlin 3x', confidence: 0.93, page: 1 },
      ],
      provider: 'azure',
    });
    expect(provider!.read).toHaveBeenCalledTimes(2);
    expect((provider as ReturnType<typeof fakeProvider>).read.mock.calls[1][0].mime).toBe('image/png');
  });

  it('accepts base64 JSON (plain or data: URL)', async () => {
    const { base } = await start();
    const b64 = Buffer.from(JPEG).toString('base64');
    const res = await post(base, JSON.stringify({ images: [{ data: b64, type: 'image/jpeg' }, `data:image/jpeg;base64,${b64}`] }), {
      'X-OCR-Token': TOKEN,
      'Content-Type': 'application/json',
    });
    expect(res.status).toBe(200);
    expect((await json(res)).lines).toHaveLength(2);
  });

  it('gives a clear not_configured error when OCR_PROVIDER=none', async () => {
    const { base } = await start({ provider: null, config: { provider: 'none' } });
    const res = await post(base, form(jpeg));
    expect(res.status).toBe(503);
    expect((await json(res)).error).toMatchObject({ code: 'not_configured', message: expect.stringContaining('not configured') });
  });

  it.each([
    ['missing', {}],
    ['wrong', { 'X-OCR-Token': 'nope' }],
  ])('rejects a %s token with 401', async (_, headers) => {
    const { base, provider } = await start();
    const res = await post(base, form(jpeg), headers);
    expect(res.status).toBe(401);
    expect((await json(res)).error.code).toBe('unauthorized');
    expect(provider!.read).not.toHaveBeenCalled();
  });

  it.each([
    ['a PDF declared as JPEG', { bytes: PDF, type: 'image/jpeg' }],
    ['a declared PDF', { bytes: PDF, type: 'application/pdf' }],
    ['a GIF type', { bytes: JPEG, type: 'image/gif' }],
  ])('rejects %s with 415', async (_, img) => {
    const { base } = await start();
    const res = await post(base, form(img));
    expect(res.status).toBe(415);
    expect((await json(res)).error.code).toBe('unsupported_type');
  });

  it('rejects non-multipart/JSON bodies with 415', async () => {
    const { base } = await start();
    const res = await post(base, 'hello', { 'X-OCR-Token': TOKEN, 'Content-Type': 'text/plain' });
    expect(res.status).toBe(415);
  });

  it('accepts HEIC at the door but says when the provider cannot read it', async () => {
    const { base } = await start();
    const res = await post(base, form({ bytes: HEIC, type: 'image/heic' }));
    expect(res.status).toBe(415);
    expect((await json(res)).error.message).toContain('image/heic');
  });

  it('rejects an image over the per-image limit with 413', async () => {
    const { base } = await start({ config: { maxImageBytes: 100 } });
    const big = new Uint8Array(200);
    big.set(JPEG);
    const res = await post(base, form(jpeg, { bytes: big, type: 'image/jpeg' }));
    expect(res.status).toBe(413);
    expect((await json(res)).error).toMatchObject({ code: 'image_too_large', message: expect.stringContaining('Image 2') });

    const b64 = Buffer.from(big).toString('base64');
    const res2 = await post(base, JSON.stringify({ images: [b64] }), { 'X-OCR-Token': TOKEN, 'Content-Type': 'application/json' });
    expect(res2.status).toBe(413);
  });

  it('rejects a request over the total body limit with 413', async () => {
    const { base } = await start({ config: { maxRequestBytes: 1000 } });
    const res = await post(base, form({ bytes: new Uint8Array(5000).fill(1), type: 'image/jpeg' }));
    expect(res.status).toBe(413);
    expect((await json(res)).error.code).toBe('payload_too_large');
  });

  it('rejects more than 10 images and zero images', async () => {
    const { base } = await start();
    const res = await post(base, form(...Array.from({ length: 11 }, () => jpeg)));
    expect(res.status).toBe(400);
    expect((await json(res)).error.code).toBe('too_many_images');
    const ok = await post(base, form(...Array.from({ length: 10 }, () => jpeg)));
    expect(ok.status).toBe(200);
    const none = await post(base, new FormData());
    expect(none.status).toBe(400);
  });

  it('rate-limits per IP and sends Retry-After', async () => {
    const { base } = await start({ config: { rateLimitPerMinute: 2 } });
    expect((await post(base, form(jpeg))).status).toBe(200);
    expect((await post(base, form(jpeg))).status).toBe(200);
    const res = await post(base, form(jpeg));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await json(res)).error.code).toBe('rate_limited');
  });

  it('behind a trusted proxy, limits by the proxy-added (last) X-Forwarded-For address', async () => {
    const { base } = await start({ config: { rateLimitPerMinute: 1, trustProxy: true } });
    const h = (xff: string) => ({ 'X-OCR-Token': TOKEN, 'X-Forwarded-For': xff });
    expect((await post(base, form(jpeg), h('1.1.1.1, 203.0.113.7'))).status).toBe(200);
    expect((await post(base, form(jpeg), h('9.9.9.9, 203.0.113.7'))).status).toBe(429);
    expect((await post(base, form(jpeg), h('203.0.113.8'))).status).toBe(200);
  });

  it('blocks foreign origins, allows listed ones (CORS) and same-origin', async () => {
    const { base } = await start({ config: { allowedOrigins: ['https://app.example.com'] } });
    const evil = await post(base, form(jpeg), { 'X-OCR-Token': TOKEN, Origin: 'https://evil.example' });
    expect(evil.status).toBe(403);

    const pre = await fetch(`${base}/api/ocr`, { method: 'OPTIONS', headers: { Origin: 'https://app.example.com' } });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBe('https://app.example.com');
    expect(pre.headers.get('access-control-allow-headers')).toContain('x-ocr-token');

    const ok = await post(base, form(jpeg), { 'X-OCR-Token': TOKEN, Origin: 'https://app.example.com' });
    expect(ok.status).toBe(200);
    const same = await post(base, form(jpeg), { 'X-OCR-Token': TOKEN, Origin: base });
    expect(same.status).toBe(200);
  });

  it.each([
    [new ProviderError('timeout', 'slow'), 504, 'provider_timeout'],
    [new ProviderError('upstream', 'down', 500), 502, 'provider_error'],
    [new ProviderError('auth', 'bad key', 401), 502, 'provider_auth'],
    [new ProviderError('rate_limited', 'busy', 429), 503, 'provider_busy'],
    [new ProviderError('rejected', 'bad image', 400), 422, 'image_rejected'],
  ])('maps provider failures to clear JSON errors (%s)', async (err, status, code) => {
    const { base } = await start({ provider: fakeProvider(async () => Promise.reject(err)) });
    const res = await post(base, form(jpeg));
    expect(res.status).toBe(status);
    expect((await json(res)).error.code).toBe(code);
  });

  it('enforces the provider timeout', async () => {
    const slow = fakeProvider(
      (_img, signal) =>
        new Promise((_, reject) => signal.addEventListener('abort', () => reject(new ProviderError('timeout', 'slow')))),
    );
    const { base } = await start({ provider: slow, config: { timeoutMs: 50 } });
    const res = await post(base, form(jpeg));
    expect(res.status).toBe(504);
  });

  it('logs provider, size, duration and status, but never image data or text', async () => {
    const { base, logs } = await start();
    await post(base, form(jpeg));
    await post(base, form(jpeg), {});
    expect(logs).toHaveLength(2);
    expect(logs[0]).toMatchObject({ evt: 'ocr', provider: 'azure', images: 1, status: 200 });
    expect(logs[0].bytes).toBeGreaterThan(0);
    expect(typeof logs[0].ms).toBe('number');
    expect(logs[1]).toMatchObject({ status: 401, code: 'unauthorized' });
    const all = JSON.stringify(logs);
    expect(all).not.toContain('Hauptstr');
    expect(all).not.toContain(Buffer.from(JPEG).toString('base64'));
    expect(all).not.toContain(TOKEN);
  });

  it('answers unknown API paths and wrong methods with JSON', async () => {
    const { base } = await start();
    expect((await fetch(`${base}/api/nope`)).status).toBe(404);
    const res = await fetch(`${base}/api/ocr`);
    expect(res.status).toBe(405);
    expect((await json(res)).error.code).toBe('method_not_allowed');
  });
});

describe('sniffImage', () => {
  it('detects allowed types by magic bytes only', () => {
    expect(sniffImage(JPEG)).toBe('image/jpeg');
    expect(sniffImage(PNG)).toBe('image/png');
    expect(sniffImage(new Uint8Array([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBP')]))).toBe('image/webp');
    expect(sniffImage(HEIC)).toBe('image/heic');
    expect(sniffImage(PDF)).toBeNull();
    expect(sniffImage(new Uint8Array(Buffer.from('GIF89a......')))).toBeNull();
  });
});

describe('loadConfig', () => {
  it('defaults to provider none, port 8787, 30 req/min, 10 images of 10 MB, 20 s timeout', () => {
    const c = loadConfig({});
    expect(c).toMatchObject({ provider: 'none', port: 8787, rateLimitPerMinute: 30, maxImages: 10, maxImageBytes: 10 * 1024 * 1024, timeoutMs: 20_000 });
    expect(c.google.endpoint).toBe('https://eu-vision.googleapis.com/v1/images:annotate');
  });

  it('stays off (fail closed) without credentials or access token', () => {
    const base = { OCR_PROVIDER: 'azure', AZURE_VISION_ENDPOINT: 'https://x.cognitiveservices.azure.com', AZURE_VISION_KEY: 'k' };
    expect(disabledReason(loadConfig(base))).toBe('OCR_ACCESS_TOKEN is missing');
    expect(createProvider(loadConfig(base))).toBeNull();
    expect(disabledReason(loadConfig({ ...base, AZURE_VISION_KEY: '' }))).toBe('AZURE_VISION_KEY is missing');
    expect(disabledReason(loadConfig({ ...base, AZURE_VISION_ENDPOINT: 'http://x' }))).toMatch(/https/);
    expect(disabledReason(loadConfig({ OCR_PROVIDER: 'google', OCR_ACCESS_TOKEN: 't' }))).toBe('GOOGLE_VISION_API_KEY is missing');
    expect(createProvider(loadConfig({ ...base, OCR_ACCESS_TOKEN: 't' }))?.id).toBe('azure');
    expect(createProvider(loadConfig({ OCR_PROVIDER: 'google', GOOGLE_VISION_API_KEY: 'g', OCR_ACCESS_TOKEN: 't' }))?.id).toBe('google');
  });

  it('rejects an unknown provider and bad origins', () => {
    expect(() => loadConfig({ OCR_PROVIDER: 'aws' })).toThrow(/OCR_PROVIDER/);
    expect(() => loadConfig({ ALLOWED_ORIGINS: 'not a url' })).toThrow(/ALLOWED_ORIGINS/);
  });
});
