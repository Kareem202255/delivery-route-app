import type { IncomingMessage } from 'node:http';
import type { ImageMime, InputImage } from './providers/types.ts';

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers: Record<string, string>;
  constructor(status: number, code: string, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

export const ALLOWED_TYPES: readonly ImageMime[] = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];

const MB = 1024 * 1024;
const mb = (n: number) => `${Math.round((n / MB) * 10) / 10} MB`;

const unsupported = () =>
  new HttpError(415, 'unsupported_type', 'Only JPEG, PNG, WEBP or HEIC images are accepted.');

/** Detects the real image type from magic bytes; null if it isn't one of the allowed types. */
export function sniffImage(b: Uint8Array): ImageMime | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'image/png';
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (b.length >= 12 && ascii(4, 8) === 'ftyp' && /^(heic|heix|heim|heis|hevc|hevx|mif1|msf1)$/.test(ascii(8, 12))) {
    return 'image/heic';
  }
  return null;
}

/** Declared types we accept before sniffing; empty/octet-stream is common for HEIC from phones. */
function declaredOk(type: string): boolean {
  const t = type.split(';')[0].trim().toLowerCase();
  return t === '' || t === 'application/octet-stream' || (ALLOWED_TYPES as readonly string[]).includes(t) || t === 'image/heif' || t === 'image/jpg';
}

export interface Limits {
  maxImages: number;
  maxImageBytes: number;
  maxRequestBytes: number;
}

/** Buffers the request body, rejecting with 413 as soon as it exceeds `max` bytes. */
export function readBody(req: IncomingMessage, max: number): Promise<Buffer> {
  const tooLarge = () => new HttpError(413, 'payload_too_large', `Request is larger than ${mb(max)}.`);
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > max) {
    req.resume();
    return Promise.reject(tooLarge());
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const onData = (c: Buffer) => {
      size += c.length;
      if (size > max) {
        req.off('data', onData);
        req.resume();
        reject(tooLarge());
        return;
      }
      chunks.push(c);
    };
    req.on('data', onData);
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function checkImage(bytes: Uint8Array, declared: string, index: number, limits: Limits): InputImage {
  if (!declaredOk(declared)) throw unsupported();
  if (bytes.length === 0) throw new HttpError(400, 'bad_request', `Image ${index + 1} is empty.`);
  if (bytes.length > limits.maxImageBytes) {
    throw new HttpError(413, 'image_too_large', `Image ${index + 1} is larger than ${mb(limits.maxImageBytes)}.`);
  }
  const mime = sniffImage(bytes);
  if (!mime) throw unsupported();
  return { bytes, mime };
}

function checkCount(n: number, limits: Limits) {
  if (n === 0) throw new HttpError(400, 'no_images', 'Send at least one image.');
  if (n > limits.maxImages) throw new HttpError(400, 'too_many_images', `Send at most ${limits.maxImages} images per request.`);
}

/**
 * Accepts either multipart/form-data (any file fields, typically `image`) or JSON
 * `{ "images": [{ "data": "<base64 or data: URL>", "type": "image/jpeg" }] }` (plain strings also accepted).
 */
export async function parseImages(contentType: string, body: Buffer, limits: Limits): Promise<InputImage[]> {
  const ct = contentType.toLowerCase();
  if (ct.startsWith('multipart/form-data')) {
    let form: FormData;
    try {
      form = await new Request('http://local/', { method: 'POST', headers: { 'content-type': contentType }, body }).formData();
    } catch {
      throw new HttpError(400, 'bad_request', 'Could not parse the multipart body.');
    }
    const files = [...form.values()].filter((v): v is File => typeof v !== 'string');
    checkCount(files.length, limits);
    return Promise.all(files.map(async (f, i) => checkImage(new Uint8Array(await f.arrayBuffer()), f.type, i, limits)));
  }
  if (ct.startsWith('application/json')) {
    let json: unknown;
    try {
      json = JSON.parse(body.toString('utf8'));
    } catch {
      throw new HttpError(400, 'bad_request', 'Body is not valid JSON.');
    }
    const images = (json as { images?: unknown })?.images;
    if (!Array.isArray(images)) throw new HttpError(400, 'bad_request', 'Expected { "images": [...] }.');
    checkCount(images.length, limits);
    return images.map((item, i) => {
      const raw = typeof item === 'string' ? item : (item as { data?: unknown })?.data;
      if (typeof raw !== 'string') throw new HttpError(400, 'bad_request', `Image ${i + 1} has no base64 "data".`);
      const m = raw.match(/^data:([^;,]*)(?:;[^,]*)?,/);
      const declared = m ? m[1] : typeof item === 'object' && typeof item.type === 'string' ? item.type : '';
      const b64 = m ? raw.slice(m[0].length) : raw;
      if (Math.floor((b64.length * 3) / 4) > limits.maxImageBytes + 3) {
        throw new HttpError(413, 'image_too_large', `Image ${i + 1} is larger than ${mb(limits.maxImageBytes)}.`);
      }
      if (!/^[A-Za-z0-9+/=\s_-]*$/.test(b64)) throw new HttpError(400, 'bad_request', `Image ${i + 1} is not valid base64.`);
      return checkImage(new Uint8Array(Buffer.from(b64, 'base64')), declared, i, limits);
    });
  }
  throw new HttpError(415, 'unsupported_media_type', 'Send multipart/form-data or application/json.');
}
