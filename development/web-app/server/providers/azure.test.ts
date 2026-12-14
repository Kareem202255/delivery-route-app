import { describe, expect, it, vi } from 'vitest';
import { analyzeUrl, createAzureProvider, mapAzureResponse, type AzureAnalyzeResponse } from './azure.ts';
import { ProviderError } from './types.ts';

const poly = [
  { x: 10, y: 10 },
  { x: 200, y: 10 },
  { x: 200, y: 40 },
  { x: 10, y: 40 },
];

// Shape of Image Analysis 4.0 (api-version 2024-02-01) with features=read.
const SAMPLE: AzureAnalyzeResponse & Record<string, unknown> = {
  modelVersion: '2023-10-01',
  metadata: { width: 1512, height: 2016 },
  readResult: {
    blocks: [
      {
        lines: [
          {
            text: 'Hauptstr. 5, Berlin 3x',
            boundingPolygon: poly,
            words: [
              { text: 'Hauptstr.', boundingPolygon: poly, confidence: 0.993 },
              { text: '5,', boundingPolygon: poly, confidence: 0.981 },
              { text: 'Berlin', boundingPolygon: poly, confidence: 0.998 },
              { text: '3x', boundingPolygon: poly, confidence: 0.902 },
            ],
          } as never,
          {
            text: 'Gartenweg 7',
            boundingPolygon: poly,
            words: [
              { text: 'Gartenweg', boundingPolygon: poly, confidence: 0.97 },
              { text: '7', boundingPolygon: poly, confidence: 0.412 },
            ],
          } as never,
          { text: '   ', words: [] },
        ],
      },
      { lines: [{ text: 'Torstraße 1', words: [{ text: 'Torstraße', confidence: 0.9 }, { text: '1', confidence: 0.88 }] }] },
    ],
  },
};

describe('Azure adapter', () => {
  it('maps lines across blocks with the lowest word confidence', () => {
    expect(mapAzureResponse(SAMPLE)).toEqual([
      { text: 'Hauptstr. 5, Berlin 3x', confidence: 0.902 },
      { text: 'Gartenweg 7', confidence: 0.412 },
      { text: 'Torstraße 1', confidence: 0.88 },
    ]);
  });

  it('handles empty results', () => {
    expect(mapAzureResponse({ modelVersion: '2023-10-01', readResult: { blocks: [] } })).toEqual([]);
    expect(mapAzureResponse({})).toEqual([]);
  });

  it('builds the Image Analysis 4.0 read URL', () => {
    expect(analyzeUrl('https://x.cognitiveservices.azure.com/')).toBe(
      'https://x.cognitiveservices.azure.com/computervision/imageanalysis:analyze?api-version=2024-02-01&features=read',
    );
  });

  it('posts raw bytes with the subscription key header', async () => {
    const fetch = vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(SAMPLE), { status: 200 }));
    const p = createAzureProvider({ endpoint: 'https://x.cognitiveservices.azure.com', key: 'k123', fetch: fetch as never });
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 1]);
    const lines = await p.read({ bytes, mime: 'image/jpeg' }, new AbortController().signal);
    expect(lines).toHaveLength(3);
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/computervision/imageanalysis:analyze?api-version=2024-02-01&features=read');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'Ocp-Apim-Subscription-Key': 'k123', 'Content-Type': 'application/octet-stream' });
    expect(init.body).toBe(bytes);
  });

  it.each([
    [401, 'auth'],
    [429, 'rate_limited'],
    [400, 'rejected'],
    [500, 'upstream'],
  ])('maps HTTP %i to %s', async (status, kind) => {
    const fetch = async () => new Response(JSON.stringify({ error: { code: 'X', message: 'y' } }), { status });
    const p = createAzureProvider({ endpoint: 'https://x', key: 'k', fetch: fetch as never });
    await expect(p.read({ bytes: new Uint8Array([1]), mime: 'image/png' }, new AbortController().signal)).rejects.toMatchObject({
      kind,
      status,
    });
  });

  it('reports a timeout distinctly', async () => {
    const fetch = (_url: string, init: RequestInit) =>
      new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)));
    const p = createAzureProvider({ endpoint: 'https://x', key: 'k', fetch: fetch as never });
    const err = await p.read({ bytes: new Uint8Array([1]), mime: 'image/png' }, AbortSignal.timeout(20)).catch((e) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err.kind).toBe('timeout');
  });

  it('does not accept HEIC (Azure does not support it)', () => {
    const p = createAzureProvider({ endpoint: 'https://x', key: 'k' });
    expect(p.supports('image/heic')).toBe(false);
    expect(p.supports('image/webp')).toBe(true);
  });
});
