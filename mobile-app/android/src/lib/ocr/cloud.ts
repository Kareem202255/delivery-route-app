import { abortError, OcrError, type OcrLine } from './types';

/**
 * Our own `/api/ocr` proxy (same server as the PWA; Azure / Google keys stay server-side). Off unless the build sets
 * `EXPO_PUBLIC_OCR_API_URL`. `EXPO_PUBLIC_*` values are readable in the APK, so the token is only an access gate for
 * our proxy, never a provider key.
 */
export interface CloudConfig {
  baseUrl: string;
  token: string;
}

export function cloudConfig(): CloudConfig | null {
  const baseUrl = (process.env.EXPO_PUBLIC_OCR_API_URL ?? '').trim().replace(/\/+$/, '');
  return baseUrl ? { baseUrl, token: (process.env.EXPO_PUBLIC_OCR_TOKEN ?? '').trim() } : null;
}

export const TOKEN_HEADER = 'X-OCR-Token';
const STATUS_TIMEOUT_MS = 4000;

/** Runs `fn` with a signal that aborts on the caller's signal or after `ms`. Hermes has no `AbortSignal.any/timeout`. */
async function withTimeout<T>(signal: AbortSignal, ms: number, fn: (s: AbortSignal) => Promise<T>): Promise<T> {
  if (signal.aborted) throw abortError();
  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  signal.addEventListener('abort', onAbort);
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fn(ctl.signal);
  } catch (e) {
    if (signal.aborted) throw abortError();
    if (ctl.signal.aborted) throw new OcrError('The reading service took too long.', e);
    throw e;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
  }
}

/** Whether the server has a cloud provider configured. Never rejects except on abort. */
export async function cloudEnabled(cfg: CloudConfig, signal: AbortSignal): Promise<boolean> {
  try {
    return await withTimeout(signal, STATUS_TIMEOUT_MS, async (s) => {
      const res = await fetch(`${cfg.baseUrl}/api/ocr/status`, { signal: s });
      const body = (await res.json().catch(() => null)) as { enabled?: unknown } | null;
      return res.ok && body?.enabled === true;
    });
  } catch {
    if (signal.aborted) throw abortError();
    return false;
  }
}

export function mapCloudLines(body: unknown, pages: number): OcrLine[] {
  const lines = (body as { lines?: unknown } | null)?.lines;
  if (!Array.isArray(lines)) throw new OcrError('The reading service sent an unexpected answer.');
  const out: OcrLine[] = [];
  for (const l of lines as { text?: unknown; confidence?: unknown; page?: unknown }[]) {
    if (typeof l?.text !== 'string' || !l.text.trim()) continue;
    const c = typeof l.confidence === 'number' && Number.isFinite(l.confidence) ? Math.min(1, Math.max(0, l.confidence)) : 0;
    const page = typeof l.page === 'number' && Number.isInteger(l.page) && l.page >= 0 && l.page < pages ? l.page : 0;
    out.push({ text: l.text.trim(), confidence: Math.round(c * 1000) / 10, page });
  }
  return out;
}

/** Uploads the images (`file://` URIs, one page each) in one request. */
export async function cloudRecognize(cfg: CloudConfig, uris: string[], signal: AbortSignal): Promise<OcrLine[]> {
  const form = new FormData();
  uris.forEach((uri, i) => {
    // React Native's FormData streams `{ uri, name, type }` parts straight from disk.
    form.append('image', { uri, name: `page-${i + 1}.jpg`, type: 'image/jpeg' } as unknown as Blob);
  });
  return withTimeout(signal, 30_000 + 10_000 * (uris.length - 1), async (s) => {
    let res: Response;
    try {
      res = await fetch(`${cfg.baseUrl}/api/ocr`, {
        method: 'POST',
        headers: cfg.token ? { [TOKEN_HEADER]: cfg.token } : {},
        body: form,
        signal: s,
      });
    } catch (e) {
      if (s.aborted) throw e;
      throw new OcrError('Could not reach the reading service.', e);
    }
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (body as { error?: { message?: string } } | null)?.error?.message;
      throw new OcrError(msg ?? `Reading service error (HTTP ${res.status}).`);
    }
    return mapCloudLines(body, uris.length);
  });
}
