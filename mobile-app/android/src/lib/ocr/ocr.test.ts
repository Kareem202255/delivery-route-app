import { readFileSync } from 'fs';
import { join } from 'path';
import { flagDraft } from '../parse';
import { importFile, importImages, ImportError } from '../importers';
import { mapCloudLines } from './cloud';
import { toOcrLines, toPercent, type NativeLine } from './lines';
import { CLOUD_LOW_CONFIDENCE, CLOUD_UNAVAILABLE, MLKIT_LOW_CONFIDENCE, OCR_UNAVAILABLE, OcrError, ocrAvailable, readImages } from '.';

const mockRecognize = jest.fn<Promise<NativeLine[]>, [string]>();
/** Read when `./index` loads (before this line runs, so unset = native present); set before re-requiring for Expo Go. */
let mockExpoGo: boolean | undefined;
jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    !mockExpoGo && name === 'MlkitOcr' ? { recognize: (uri: string) => mockRecognize(uri) } : null,
}));

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
const noop = () => undefined;
const signal = () => new AbortController().signal;

beforeEach(() => {
  mockRecognize.mockReset();
  delete process.env.EXPO_PUBLIC_OCR_API_URL;
  delete process.env.EXPO_PUBLIC_OCR_TOKEN;
});

describe('toOcrLines (ML Kit → reading-order lines)', () => {
  it('joins lines from different blocks that sit on the same row, left to right, keeping the lowest confidence', () => {
    const lines = toOcrLines(
      [
        { text: '3x', confidence: 0.6, frame: box(900, 102, 960, 140) },
        { text: 'Hauptstr. 5, 10115 Berlin', confidence: 0.95, frame: box(40, 100, 600, 142) },
        { text: 'Gartenweg 7, 10117 Berlin', confidence: 0.9, frame: box(40, 170, 600, 212) },
        { text: '1x', confidence: 0.92, frame: box(900, 174, 950, 210) },
      ],
      2,
    );
    expect(lines).toEqual([
      { text: 'Hauptstr. 5, 10115 Berlin 3x', confidence: 60, page: 2 },
      { text: 'Gartenweg 7, 10117 Berlin 1x', confidence: 90, page: 2 },
    ]);
  });

  it('sorts rows top to bottom even when ML Kit returns blocks out of order', () => {
    const lines = toOcrLines(
      [
        { text: 'second', confidence: 0.9, frame: box(0, 200, 100, 240) },
        { text: 'first', confidence: 0.9, frame: box(0, 100, 100, 140) },
      ],
      0,
    );
    expect(lines.map((l) => l.text)).toEqual(['first', 'second']);
  });

  it('tolerates a slightly tilted photo but keeps tightly spaced rows apart', () => {
    const tilted = toOcrLines(
      [
        { text: 'Marienplatz 8', confidence: 0.9, frame: box(0, 100, 300, 140) },
        { text: '2x', confidence: 0.9, frame: box(800, 115, 840, 155) },
      ],
      0,
    );
    expect(tilted.map((l) => l.text)).toEqual(['Marienplatz 8 2x']);

    const tight = toOcrLines(
      [
        { text: 'Row A', confidence: 0.9, frame: box(0, 100, 300, 130) },
        { text: 'Row B', confidence: 0.9, frame: box(0, 132, 300, 162) },
      ],
      0,
    );
    expect(tight.map((l) => l.text)).toEqual(['Row A', 'Row B']);
  });

  it('keeps ML Kit order without frames, trims text and drops empty lines', () => {
    expect(
      toOcrLines(
        [
          { text: '  b line ', confidence: 0.81 },
          { text: '   ', confidence: 0.99 },
          { text: 'a line', confidence: 0.5 },
        ],
        1,
      ),
    ).toEqual([
      { text: 'b line', confidence: 81, page: 1 },
      { text: 'a line', confidence: 50, page: 1 },
    ]);
  });

  it('treats missing or broken confidence as 0 so the line gets flagged', () => {
    expect(toPercent(undefined)).toBe(0);
    expect(toPercent(Number.NaN)).toBe(0);
    expect(toPercent(-0.2)).toBe(0);
    expect(toPercent(1.7)).toBe(100);
    expect(toPercent(0.746)).toBe(75);
  });
});

describe('readImages with the native module present (dev / preview build)', () => {
  it('reports OCR as available and reads every page in order', async () => {
    expect(ocrAvailable()).toBe(true);
    mockRecognize
      .mockResolvedValueOnce([{ text: 'Page one', confidence: 0.9 }])
      .mockResolvedValueOnce([{ text: 'Page two', confidence: 0.4 }]);
    const progress: string[] = [];
    const r = await readImages(['file:///a.jpg', 'file:///b.jpg'], (p) => progress.push(p.label), signal());
    expect(mockRecognize.mock.calls.map((c) => c[0])).toEqual(['file:///a.jpg', 'file:///b.jpg']);
    expect(r).toEqual({
      engine: 'device',
      lowConfidence: MLKIT_LOW_CONFIDENCE,
      lines: [
        { text: 'Page one', confidence: 90, page: 0 },
        { text: 'Page two', confidence: 40, page: 1 },
      ],
    });
    expect(progress).toEqual(['Reading page 1 of 2…', 'Reading page 2 of 2…']);
  });

  it('wraps native failures in OcrError and stops on cancel', async () => {
    mockRecognize.mockRejectedValueOnce(new Error('ML Kit exploded'));
    await expect(readImages(['file:///a.jpg'], noop, signal())).rejects.toBeInstanceOf(OcrError);

    const ctl = new AbortController();
    mockRecognize.mockImplementationOnce(async () => {
      ctl.abort();
      return [{ text: 'x', confidence: 1 }];
    });
    await expect(readImages(['file:///a.jpg', 'file:///b.jpg'], noop, ctl.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(mockRecognize).toHaveBeenCalledTimes(2);
  });
});

describe('photo import → parse pipeline', () => {
  it('maps low-confidence ML Kit lines to amber "unclear" stops and keeps confident ones plain', async () => {
    mockRecognize.mockResolvedValueOnce([
      { text: 'Lieferliste Tour 4', confidence: 0.97, frame: box(0, 0, 500, 40) },
      { text: 'Hauptstraße 5, 10115 Berlin', confidence: 0.96, frame: box(0, 100, 600, 140) },
      { text: '2x', confidence: 0.95, frame: box(900, 100, 950, 140) },
      { text: 'Gartenweg 7, 10117 Berlin', confidence: 0.62, frame: box(0, 200, 600, 240) },
    ]);
    const { drafts } = await importImages(['file:///list.jpg'], noop, signal());
    expect(drafts.map((d) => [d.address, d.parcels, flagDraft(d)])).toEqual([
      ['Hauptstraße 5, 10115 Berlin', 2, null],
      ['Gartenweg 7, 10117 Berlin', 1, 'unclear'],
    ]);
  });

  it('uses the ML Kit floor (75), not tesseract’s 70, for amber', async () => {
    mockRecognize.mockResolvedValueOnce([{ text: 'Hauptstraße 5, 10115 Berlin', confidence: 0.72 }]);
    const { drafts } = await importImages(['file:///list.jpg'], noop, signal());
    expect(flagDraft(drafts[0])).toBe('unclear');
  });

  it('fails with the friendly "sharper photo" message when nothing readable comes back', async () => {
    mockRecognize.mockResolvedValueOnce([]);
    await expect(importImages(['file:///blank.jpg'], noop, signal())).rejects.toThrow(ImportError);
  });

  it('reads scanned PDF pages through the same OCR path', async () => {
    mockRecognize.mockResolvedValue([{ text: 'Marienplatz 8, 80331 München 2x', confidence: 0.93 }]);
    const bytes = new Uint8Array(readFileSync(join(__dirname, '..', '..', '..', 'test-data', '07_scanned.pdf')));
    const saved: number[] = [];
    const { drafts } = await importFile({ name: '07_scanned.pdf', bytes }, noop, signal(), (_b, i) => {
      saved.push(i);
      return `file:///scan-${i}.jpg`;
    });
    expect(saved.length).toBeGreaterThan(0);
    expect(drafts[0]).toMatchObject({ address: 'Marienplatz 8, 80331 München', parcels: 2 });
  });
});

describe('optional cloud path', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  const json = (status: number, body: unknown) => Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) } as Response);

  it('stays off without EXPO_PUBLIC_OCR_API_URL, even when allowed', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;
    mockRecognize.mockResolvedValueOnce([{ text: 'x', confidence: 0.9 }]);
    const r = await readImages(['file:///a.jpg'], noop, signal(), { allowCloud: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(r.engine).toBe('device');
  });

  it('uses the proxy when configured and allowed, with the cloud confidence floor and token header', async () => {
    process.env.EXPO_PUBLIC_OCR_API_URL = 'https://ocr.example.test/';
    process.env.EXPO_PUBLIC_OCR_TOKEN = 'pilot';
    const fetchMock = jest.fn((url: string, _init?: RequestInit) =>
      url.endsWith('/status') ? json(200, { enabled: true, provider: 'azure' }) : json(200, { lines: [{ text: 'Hauptstr. 5', confidence: 0.91, page: 0 }] }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    const r = await readImages(['file:///a.jpg'], noop, signal(), { allowCloud: true });
    expect(r).toEqual({ engine: 'cloud', lowConfidence: CLOUD_LOW_CONFIDENCE, lines: [{ text: 'Hauptstr. 5', confidence: 91, page: 0 }] });
    expect(fetchMock.mock.calls[1][0]).toBe('https://ocr.example.test/api/ocr');
    expect(fetchMock.mock.calls[1][1]?.headers).toEqual({ 'X-OCR-Token': 'pilot' });
    expect(mockRecognize).not.toHaveBeenCalled();
  });

  it('falls back to the phone with a notice when the cloud fails', async () => {
    process.env.EXPO_PUBLIC_OCR_API_URL = 'https://ocr.example.test';
    global.fetch = jest.fn((url: string) =>
      url.endsWith('/status') ? json(200, { enabled: true, provider: 'google' }) : json(502, { error: { message: 'down' } }),
    ) as unknown as typeof fetch;
    jest.spyOn(console, 'warn').mockImplementationOnce(noop);
    mockRecognize.mockResolvedValueOnce([{ text: 'Hauptstraße 5, 10115 Berlin', confidence: 0.9 }]);
    const r = await importImages(['file:///a.jpg'], noop, signal(), { allowCloud: true });
    expect(r.notice).toBe(CLOUD_UNAVAILABLE);
    expect(r.drafts).toHaveLength(1);
  });

  it('skips the cloud when the driver chose "on this phone" or is offline', async () => {
    process.env.EXPO_PUBLIC_OCR_API_URL = 'https://ocr.example.test';
    const fetchMock = jest.fn();
    global.fetch = fetchMock;
    mockRecognize.mockResolvedValueOnce([{ text: 'x', confidence: 0.9 }]);
    await readImages(['file:///a.jpg'], noop, signal(), { allowCloud: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('validates the proxy answer like the web app', () => {
    expect(mapCloudLines({ lines: [{ text: ' a ', confidence: 2, page: 5 }, { text: '' }, { text: 'b' }] }, 2)).toEqual([
      { text: 'a', confidence: 100, page: 0 },
      { text: 'b', confidence: 0, page: 0 },
    ]);
    expect(() => mapCloudLines({}, 1)).toThrow(OcrError);
  });
});

describe('Expo Go (no native module)', () => {
  it('keeps photo import disabled with the friendly message', async () => {
    let ocr: typeof import('.') | undefined;
    mockExpoGo = true;
    try {
      jest.isolateModules(() => {
        ocr = require('.');
      });
    } finally {
      mockExpoGo = false;
    }
    expect(ocr!.ocrAvailable()).toBe(false);
    await expect(ocr!.readImages(['file:///a.jpg'], noop, signal())).rejects.toThrow(OCR_UNAVAILABLE);
  });
});
