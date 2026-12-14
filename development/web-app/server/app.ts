import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Config } from './config.ts';
import { ProviderError, type InputImage, type VisionProvider } from './providers/types.ts';
import { RateLimiter } from './rateLimit.ts';
import { createStaticHandler } from './static.ts';
import { HttpError, parseImages, readBody } from './validate.ts';

export const TOKEN_HEADER = 'x-ocr-token';
const PARALLEL = 3;

export interface OcrResponse {
  text: string;
  /** confidence is 0–1 as reported by the provider; page is the index of the image in the request. */
  lines: { text: string; confidence: number; page: number }[];
  provider: string;
}

/** One line per request. Never includes image data or recognised text. */
export type Logger = (entry: Record<string, string | number>) => void;
const defaultLog: Logger = (entry) => console.log(JSON.stringify({ t: new Date().toISOString(), ...entry }));

export interface AppOptions {
  config: Config;
  provider: VisionProvider | null;
  log?: Logger;
}

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  const json = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(json), ...headers });
  res.end(json);
}

const sendError = (res: ServerResponse, e: HttpError) =>
  sendJson(res, e.status, { error: { code: e.code, message: e.message } }, e.headers);

function tokenOk(given: string | string[] | undefined, expected: string): boolean {
  if (typeof given !== 'string' || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function providerHttpError(e: ProviderError): HttpError {
  switch (e.kind) {
    case 'timeout':
      return new HttpError(504, 'provider_timeout', 'The reading service took too long. Try again or read on the phone.');
    case 'auth':
      return new HttpError(502, 'provider_auth', 'The reading service is misconfigured (credentials rejected).');
    case 'rate_limited':
      return new HttpError(503, 'provider_busy', 'The reading service is busy. Try again in a moment.', { 'Retry-After': '10' });
    case 'rejected':
      return new HttpError(422, 'image_rejected', 'The reading service could not read this image.');
    default:
      return new HttpError(502, 'provider_error', 'The reading service is unavailable.');
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export function createApp({ config, provider, log = defaultLog }: AppOptions) {
  const limiter = new RateLimiter(config.rateLimitPerMinute);
  const serveStatic = config.serveStatic ? createStaticHandler(config.staticDir) : null;

  const clientIp = (req: IncomingMessage) => {
    const fwd = req.headers['x-forwarded-for'];
    // The proxy appends the address it saw; earlier entries are client-controlled and can be spoofed.
    if (config.trustProxy && typeof fwd === 'string' && fwd.trim()) return fwd.split(',').at(-1)!.trim();
    return req.socket.remoteAddress ?? 'unknown';
  };

  /** Same-origin requests (Vite proxy, or dist/ served by this server) and ALLOWED_ORIGINS pass; others get 403. */
  const originAllowed = (req: IncomingMessage, origin: string) => {
    if (config.allowedOrigins.includes(origin)) return true;
    try {
      return new URL(origin).host === req.headers.host;
    } catch {
      return false;
    }
  };

  async function ocr(req: IncomingMessage, res: ServerResponse, meta: Record<string, string | number>) {
    const wait = limiter.hit(clientIp(req));
    if (wait) throw new HttpError(429, 'rate_limited', 'Too many requests. Try again in a minute.', { 'Retry-After': String(wait) });
    if (!provider) {
      throw new HttpError(503, 'not_configured', 'Cloud handwriting reading is not configured on this server. Set OCR_PROVIDER and its credentials in .env.');
    }
    meta.provider = provider.id;
    if (!tokenOk(req.headers[TOKEN_HEADER], config.accessToken)) {
      throw new HttpError(401, 'unauthorized', `Missing or wrong ${TOKEN_HEADER} header.`);
    }
    const body = await readBody(req, config.maxRequestBytes);
    meta.bytes = body.length;
    const images: InputImage[] = await parseImages(String(req.headers['content-type'] ?? ''), body, config);
    meta.images = images.length;
    const unsupported = images.find((img) => !provider.supports(img.mime));
    if (unsupported) {
      throw new HttpError(415, 'unsupported_type', `${provider.label} can't read ${unsupported.mime}. Convert to JPEG or PNG first.`);
    }

    const gone = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) gone.abort();
    });
    let pages;
    try {
      pages = await mapLimit(images, PARALLEL, (img) =>
        provider.read(img, AbortSignal.any([AbortSignal.timeout(config.timeoutMs), gone.signal])),
      );
    } catch (e) {
      if (e instanceof ProviderError) {
        if (e.status) meta.upstreamStatus = e.status;
        if (e.kind === 'aborted') {
          meta.code = 'client_closed';
          return;
        }
        throw providerHttpError(e);
      }
      throw e;
    }
    const lines = pages.flatMap((page, i) => page.map((l) => ({ text: l.text, confidence: l.confidence, page: i })));
    const text = pages.map((page) => page.map((l) => l.text).join('\n')).join('\n');
    sendJson(res, 200, { text, lines, provider: provider.id } satisfies OcrResponse);
  }

  return async function handle(req: IncomingMessage, res: ServerResponse) {
    const started = Date.now();
    const url = new URL(req.url ?? '/', 'http://x');
    const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');
    const meta: Record<string, string | number> = {};
    try {
      if (!isApi) {
        if (serveStatic && (await serveStatic(req, res))) return;
        throw new HttpError(404, 'not_found', 'Not found.');
      }

      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const origin = req.headers.origin;
      if (origin) {
        if (!originAllowed(req, origin)) throw new HttpError(403, 'forbidden_origin', 'This origin is not allowed.');
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
      }
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': `Content-Type, ${TOKEN_HEADER}`,
          'Access-Control-Max-Age': '600',
        });
        res.end();
        return;
      }

      if (url.pathname === '/api/ocr/status') {
        if (req.method !== 'GET') throw new HttpError(405, 'method_not_allowed', 'Use GET.', { Allow: 'GET' });
        sendJson(res, 200, { enabled: provider !== null, provider: provider?.id ?? 'none' });
        return;
      }
      if (url.pathname === '/api/ocr') {
        if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Use POST.', { Allow: 'POST' });
        meta.evt = 'ocr';
        await ocr(req, res, meta);
        return;
      }
      throw new HttpError(404, 'not_found', 'Not found.');
    } catch (e) {
      const err = e instanceof HttpError ? e : new HttpError(500, 'internal', 'Something went wrong.');
      if (!(e instanceof HttpError)) log({ evt: 'error', kind: e instanceof Error ? e.name : typeof e });
      if (err.status === 413) err.headers.Connection = 'close';
      meta.code = err.code;
      if (!res.headersSent) sendError(res, err);
      else res.end();
    } finally {
      if (meta.evt) log({ ...meta, status: res.statusCode, ms: Date.now() - started });
    }
  };
}
