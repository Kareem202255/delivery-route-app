import { callProvider, ProviderError, type FetchFn, type ImageMime, type ReadLine, type VisionProvider } from './types.ts';

/**
 * Azure AI Vision Image Analysis 4.0, Read feature (synchronous OCR, printed + handwritten).
 * POST {endpoint}/computervision/imageanalysis:analyze?api-version=2024-02-01&features=read
 * Headers: Ocp-Apim-Subscription-Key, Content-Type: application/octet-stream (raw image bytes).
 * Limits: ≤ 20 MB, 50–16000 px per side; JPEG, PNG, GIF, BMP, WEBP, ICO, TIFF, MPO (no HEIC).
 */
export const AZURE_API_VERSION = '2024-02-01';

interface AzureWord {
  text: string;
  confidence?: number;
}
interface AzureLine {
  text: string;
  words?: AzureWord[];
}
export interface AzureAnalyzeResponse {
  modelVersion?: string;
  metadata?: { width: number; height: number };
  readResult?: { blocks?: { lines?: AzureLine[] }[] };
}

/** Lines in reading order; a line's confidence is its lowest word confidence (one bad digit should flag it). */
export function mapAzureResponse(body: AzureAnalyzeResponse): ReadLine[] {
  const out: ReadLine[] = [];
  for (const block of body.readResult?.blocks ?? [])
    for (const line of block.lines ?? []) {
      const text = line.text?.trim();
      if (!text) continue;
      const confs = (line.words ?? []).map((w) => w.confidence).filter((c): c is number => typeof c === 'number');
      out.push({ text, confidence: confs.length ? Math.min(...confs) : 0 });
    }
  return out;
}

export function analyzeUrl(endpoint: string): string {
  return `${endpoint.replace(/\/+$/, '')}/computervision/imageanalysis:analyze?api-version=${AZURE_API_VERSION}&features=read`;
}

const SUPPORTED: ImageMime[] = ['image/jpeg', 'image/png', 'image/webp'];

export function createAzureProvider(opts: { endpoint: string; key: string; fetch?: FetchFn }): VisionProvider {
  const fetchFn = opts.fetch ?? fetch;
  const url = analyzeUrl(opts.endpoint);
  return {
    id: 'azure',
    label: 'Azure AI Vision',
    supports: (mime) => SUPPORTED.includes(mime),
    async read(image, signal) {
      const body = (await callProvider(
        fetchFn,
        url,
        {
          method: 'POST',
          headers: { 'Ocp-Apim-Subscription-Key': opts.key, 'Content-Type': 'application/octet-stream' },
          body: image.bytes,
        },
        signal,
        'Azure AI Vision',
      )) as AzureAnalyzeResponse | undefined;
      if (!body || typeof body !== 'object') throw new ProviderError('upstream', 'Azure AI Vision returned an unexpected response');
      return mapAzureResponse(body);
    },
  };
}
