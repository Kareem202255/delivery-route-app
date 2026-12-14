import { describe, expect, it, vi } from 'vitest';
import { GOOGLE_EU_ENDPOINT } from '../config.ts';
import { createGoogleProvider, mapGoogleResponse, type GoogleAnnotateResponse } from './google.ts';

type Brk = 'SPACE' | 'EOL_SURE_SPACE' | 'LINE_BREAK' | 'HYPHEN' | 'NONE';
/** Builds a Vision word: symbols per character, the last one carrying `brk`. */
const word = (text: string, confidence: number, brk: Brk = 'SPACE') => ({
  confidence,
  symbols: [...text].map((c, i, all) => ({
    text: c,
    confidence,
    ...(i === all.length - 1 && brk !== 'NONE' ? { property: { detectedBreak: { type: brk } } } : {}),
  })),
});

const SAMPLE: GoogleAnnotateResponse = {
  responses: [
    {
      fullTextAnnotation: {
        text: 'Hauptstr. 5, Berlin 3x\nGartenweg +\n',
        pages: [
          {
            blocks: [
              {
                paragraphs: [
                  {
                    confidence: 0.9,
                    words: [
                      word('Hauptstr', 0.97, 'NONE'),
                      word('.', 0.99),
                      word('5', 0.95, 'NONE'),
                      word(',', 0.99),
                      word('Berlin', 0.98),
                      word('3x', 0.88, 'EOL_SURE_SPACE'),
                      word('Gartenweg', 0.96),
                      word('+', 0.61, 'LINE_BREAK'),
                    ],
                  },
                ],
              },
              {
                paragraphs: [{ words: [word('Müller', 0.9, 'HYPHEN'), word('straße', 0.8), word('12', 0.7, 'NONE')] }],
              },
            ],
          },
        ],
      },
    },
  ],
};

describe('Google adapter', () => {
  it('rebuilds lines from detected breaks with the lowest word confidence', () => {
    expect(mapGoogleResponse(SAMPLE)).toEqual([
      { text: 'Hauptstr. 5, Berlin 3x', confidence: 0.88 },
      { text: 'Gartenweg +', confidence: 0.61 },
      { text: 'Müller-', confidence: 0.9 },
      { text: 'straße 12', confidence: 0.7 },
    ]);
  });

  it('handles no text', () => {
    expect(mapGoogleResponse({ responses: [{}] })).toEqual([]);
    expect(mapGoogleResponse({})).toEqual([]);
  });

  it('calls the EU endpoint with DOCUMENT_TEXT_DETECTION and de/en hints, key in a header', async () => {
    const fetch = vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(SAMPLE), { status: 200 }));
    const p = createGoogleProvider({ apiKey: 'gk', endpoint: GOOGLE_EU_ENDPOINT, fetch: fetch as never });
    const lines = await p.read({ bytes: new Uint8Array([0xff, 0xd8, 0xff]), mime: 'image/jpeg' }, new AbortController().signal);
    expect(lines).toHaveLength(4);
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://eu-vision.googleapis.com/v1/images:annotate');
    expect(url).not.toContain('gk');
    expect(init.headers).toMatchObject({ 'X-Goog-Api-Key': 'gk' });
    const body = JSON.parse(String(init.body));
    expect(body.requests[0]).toEqual({
      image: { content: Buffer.from([0xff, 0xd8, 0xff]).toString('base64') },
      features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
      imageContext: { languageHints: ['de', 'en'] },
    });
  });

  it('turns a per-image error (HTTP 200) into a ProviderError', async () => {
    const fetch = async () =>
      new Response(JSON.stringify({ responses: [{ error: { code: 3, message: 'Bad image data.' } }] }), { status: 200 });
    const p = createGoogleProvider({ apiKey: 'gk', endpoint: GOOGLE_EU_ENDPOINT, fetch: fetch as never });
    await expect(p.read({ bytes: new Uint8Array([1]), mime: 'image/png' }, new AbortController().signal)).rejects.toMatchObject({
      kind: 'rejected',
    });
  });

  it('maps a 403 (API disabled / bad key) to auth', async () => {
    const fetch = async () => new Response(JSON.stringify({ error: { code: 403 } }), { status: 403 });
    const p = createGoogleProvider({ apiKey: 'gk', endpoint: GOOGLE_EU_ENDPOINT, fetch: fetch as never });
    await expect(p.read({ bytes: new Uint8Array([1]), mime: 'image/png' }, new AbortController().signal)).rejects.toMatchObject({
      kind: 'auth',
    });
  });
});
