import { callProvider, ProviderError, type FetchFn, type ImageMime, type ReadLine, type VisionProvider } from './types.ts';

/**
 * Google Cloud Vision `images:annotate` with DOCUMENT_TEXT_DETECTION (dense text + handwriting).
 * Default endpoint is the EU one (eu-vision.googleapis.com), so images are processed in the EU.
 * Limits: image ≤ 20 MB, JSON request ≤ 10 MB (one image per request here); no HEIC.
 */
export const LANGUAGE_HINTS = ['de', 'en'];

type BreakType = 'UNKNOWN' | 'SPACE' | 'SURE_SPACE' | 'EOL_SURE_SPACE' | 'HYPHEN' | 'LINE_BREAK';
interface GSymbol {
  text: string;
  confidence?: number;
  property?: { detectedBreak?: { type?: BreakType; isPrefix?: boolean } };
}
interface GWord {
  confidence?: number;
  symbols?: GSymbol[];
}
interface GParagraph {
  confidence?: number;
  words?: GWord[];
}
export interface GoogleAnnotateResponse {
  responses?: {
    error?: { code?: number; message?: string };
    fullTextAnnotation?: { text?: string; pages?: { blocks?: { paragraphs?: GParagraph[] }[] }[] };
  }[];
}

/**
 * Rebuilds lines from symbol breaks (Vision has no line objects): EOL_SURE_SPACE, LINE_BREAK and HYPHEN end a
 * line, and every paragraph ends one. A line's confidence is its lowest word confidence.
 */
export function mapGoogleResponse(body: GoogleAnnotateResponse): ReadLine[] {
  const out: ReadLine[] = [];
  const annotation = body.responses?.[0]?.fullTextAnnotation;
  for (const page of annotation?.pages ?? [])
    for (const block of page.blocks ?? [])
      for (const para of block.paragraphs ?? []) {
        let text = '';
        let confs: number[] = [];
        const flush = () => {
          const t = text.replace(/\s+/g, ' ').trim();
          if (t) out.push({ text: t, confidence: confs.length ? Math.min(...confs) : (para.confidence ?? 0) });
          text = '';
          confs = [];
        };
        for (const word of para.words ?? []) {
          if (typeof word.confidence === 'number') confs.push(word.confidence);
          for (const s of word.symbols ?? []) {
            text += s.text;
            switch (s.property?.detectedBreak?.type) {
              case 'SPACE':
              case 'SURE_SPACE':
                text += ' ';
                break;
              case 'HYPHEN':
                text += '-';
                flush();
                break;
              case 'EOL_SURE_SPACE':
              case 'LINE_BREAK':
                flush();
                break;
            }
          }
        }
        flush();
      }
  return out;
}

export function annotateRequest(image: Uint8Array) {
  return {
    requests: [
      {
        image: { content: Buffer.from(image).toString('base64') },
        features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
        imageContext: { languageHints: LANGUAGE_HINTS },
      },
    ],
  };
}

const SUPPORTED: ImageMime[] = ['image/jpeg', 'image/png', 'image/webp'];

export function createGoogleProvider(opts: { apiKey: string; endpoint: string; fetch?: FetchFn }): VisionProvider {
  const fetchFn = opts.fetch ?? fetch;
  return {
    id: 'google',
    label: 'Google Cloud Vision',
    supports: (mime) => SUPPORTED.includes(mime),
    async read(image, signal) {
      const body = (await callProvider(
        fetchFn,
        opts.endpoint,
        {
          method: 'POST',
          // Key in a header rather than the query string, so it never ends up in proxy/access logs.
          headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': opts.apiKey },
          body: JSON.stringify(annotateRequest(image.bytes)),
        },
        signal,
        'Google Cloud Vision',
      )) as GoogleAnnotateResponse | undefined;
      if (!body || !Array.isArray(body.responses)) {
        throw new ProviderError('upstream', 'Google Cloud Vision returned an unexpected response');
      }
      const err = body.responses[0]?.error;
      if (err) {
        // Per-image errors come back with HTTP 200 (e.g. code 3 INVALID_ARGUMENT for a bad image).
        throw new ProviderError(err.code === 3 ? 'rejected' : 'upstream', 'Google Cloud Vision could not read this image');
      }
      return mapGoogleResponse(body);
    },
  };
}
