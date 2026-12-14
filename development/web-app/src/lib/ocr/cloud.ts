import {
  abortError,
  CLOUD_LOW_CONFIDENCE,
  OcrError,
  type OcrImage,
  type OcrLine,
  type OcrProgress,
  type OcrProvider,
  type OcrResult,
} from './types';

export interface HttpRequest {
  method: 'GET' | 'POST';
  url: string;
  headers: Record<string, string>;
  body?: FormData;
  timeoutMs: number;
  signal: AbortSignal;
  onUploadProgress?: (fraction: number) => void;
  /** Request body fully sent; the server is now working on it. */
  onUploaded?: () => void;
}
export interface HttpResponse {
  status: number;
  body: unknown;
}
/** Must reject with an AbortError on abort and with `CloudOcrError` on network failure or timeout. */
export type Transport = (req: HttpRequest) => Promise<HttpResponse>;

export type CloudFailure = 'network' | 'timeout' | 'http' | 'bad-response';

export class CloudOcrError extends OcrError {
  constructor(
    readonly kind: CloudFailure,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'CloudOcrError';
  }
}

export interface CloudStatus {
  enabled: boolean;
  /** `azure`, `google` or `none`. */
  provider: string;
}

export const TOKEN_HEADER = 'X-OCR-Token';

/** XMLHttpRequest rather than fetch: fetch can't report upload progress, which drives "Uploading…" vs "Reading…". */
export const xhrTransport: Transport = (r) =>
  new Promise((resolve, reject) => {
    if (r.signal.aborted) return reject(abortError());
    const xhr = new XMLHttpRequest();
    xhr.open(r.method, r.url);
    xhr.timeout = r.timeoutMs;
    for (const [k, v] of Object.entries(r.headers)) xhr.setRequestHeader(k, v);
    if (r.body) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) r.onUploadProgress?.(e.loaded / e.total);
      };
      xhr.upload.onload = () => r.onUploaded?.();
    }
    const onAbort = () => xhr.abort();
    r.signal.addEventListener('abort', onAbort, { once: true });
    const settle = (fn: () => void) => () => {
      r.signal.removeEventListener('abort', onAbort);
      fn();
    };
    xhr.onload = settle(() => {
      let body: unknown;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = undefined;
      }
      resolve({ status: xhr.status, body });
    });
    xhr.onerror = settle(() => reject(new CloudOcrError('network', 'Could not reach the reading service.')));
    xhr.ontimeout = settle(() => reject(new CloudOcrError('timeout', 'The reading service took too long.')));
    xhr.onabort = settle(() => reject(abortError()));
    xhr.send(r.body ?? null);
  });

const toBlob = (img: OcrImage) =>
  img instanceof Blob
    ? Promise.resolve(img)
    : new Promise<Blob>((resolve, reject) =>
        img.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.85),
      );

function mapLines(body: unknown, pages: number): OcrLine[] {
  const lines = (body as { lines?: unknown })?.lines;
  if (!Array.isArray(lines)) throw new CloudOcrError('bad-response', 'The reading service sent an unexpected answer.');
  const out: OcrLine[] = [];
  for (const l of lines as { text?: unknown; confidence?: unknown; page?: unknown }[]) {
    if (typeof l?.text !== 'string' || !l.text.trim()) continue;
    const c = typeof l.confidence === 'number' && Number.isFinite(l.confidence) ? Math.min(1, Math.max(0, l.confidence)) : 0;
    const page = typeof l.page === 'number' && Number.isInteger(l.page) && l.page >= 0 && l.page < pages ? l.page : 0;
    out.push({ text: l.text.trim(), confidence: Math.round(c * 1000) / 10, page });
  }
  return out;
}

export interface CloudOptions {
  /** Origin of the OCR server; empty = same origin (Vite proxy in dev, or the server hosting dist/). */
  baseUrl?: string;
  token?: string;
  transport?: Transport;
  statusTimeoutMs?: number;
}

/** Sends images to our own `/api/ocr` proxy (Azure AI Vision / Google Cloud Vision behind it; keys stay server-side). */
export class CloudOcrProvider implements OcrProvider {
  readonly id = 'cloud';
  readonly lowConfidence = CLOUD_LOW_CONFIDENCE;
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly transport: Transport;
  private readonly statusTimeoutMs: number;

  constructor(opts: CloudOptions = {}) {
    this.baseUrl = (opts.baseUrl ?? '').replace(/\/+$/, '');
    this.token = opts.token ?? '';
    this.transport = opts.transport ?? xhrTransport;
    this.statusTimeoutMs = opts.statusTimeoutMs ?? 4000;
  }

  /** Whether the server has a cloud provider configured. Never rejects except on abort. */
  async status(signal: AbortSignal): Promise<CloudStatus> {
    try {
      const res = await this.transport({
        method: 'GET',
        url: `${this.baseUrl}/api/ocr/status`,
        headers: {},
        timeoutMs: this.statusTimeoutMs,
        signal,
      });
      const b = res.body as Partial<CloudStatus> | undefined;
      if (res.status === 200 && b?.enabled === true && typeof b.provider === 'string') return { enabled: true, provider: b.provider };
    } catch {
      if (signal.aborted) throw abortError();
    }
    return { enabled: false, provider: 'none' };
  }

  async recognize(images: OcrImage[], onProgress: (p: OcrProgress) => void, signal: AbortSignal): Promise<OcrResult> {
    if (signal.aborted) throw abortError();
    const form = new FormData();
    const blobs = await Promise.all(images.map(toBlob));
    if (signal.aborted) throw abortError();
    blobs.forEach((b, i) => form.append('image', b, `page-${i + 1}.jpg`));
    onProgress({ phase: 'uploading', progress: 0 });
    const res = await this.transport({
      method: 'POST',
      url: `${this.baseUrl}/api/ocr`,
      headers: this.token ? { [TOKEN_HEADER]: this.token } : {},
      body: form,
      timeoutMs: 30_000 + 10_000 * (images.length - 1),
      signal,
      onUploadProgress: (f) => onProgress({ phase: 'uploading', progress: f }),
      onUploaded: () => onProgress({ phase: 'processing', progress: 0 }),
    });
    if (signal.aborted) throw abortError();
    if (res.status < 200 || res.status >= 300) {
      const msg = (res.body as { error?: { message?: string } })?.error?.message;
      throw new CloudOcrError('http', msg ?? `Reading service error (HTTP ${res.status}).`, res.status);
    }
    const lines = mapLines(res.body, images.length);
    const text = (res.body as { text?: unknown }).text;
    return { text: typeof text === 'string' ? text : lines.map((l) => l.text).join('\n'), lines };
  }
}
