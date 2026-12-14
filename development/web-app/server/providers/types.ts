export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic';

export interface InputImage {
  bytes: Uint8Array;
  mime: ImageMime;
}

export interface ReadLine {
  text: string;
  /** 0–1 as reported by the provider (lowest word confidence in the line). */
  confidence: number;
}

export interface VisionProvider {
  readonly id: 'azure' | 'google';
  readonly label: string;
  supports(mime: ImageMime): boolean;
  read(image: InputImage, signal: AbortSignal): Promise<ReadLine[]>;
}

export type ProviderErrorKind = 'timeout' | 'aborted' | 'auth' | 'rate_limited' | 'rejected' | 'upstream';

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  /** HTTP status from the provider, if any. */
  readonly status?: number;
  constructor(kind: ProviderErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'ProviderError';
    this.kind = kind;
    this.status = status;
  }
}

export type FetchFn = typeof fetch;

/** Shared fetch wrapper: maps network failures, timeouts and HTTP errors to `ProviderError`. */
export async function callProvider(
  fetchFn: FetchFn,
  url: string,
  init: RequestInit,
  signal: AbortSignal,
  label: string,
): Promise<unknown> {
  let res: Response;
  try {
    res = await fetchFn(url, { ...init, signal });
  } catch (e) {
    throw fetchFailure(e, signal, label);
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch (e) {
    if (signal.aborted) throw fetchFailure(e, signal, label);
    body = undefined;
  }
  if (!res.ok) {
    const status = res.status;
    if (status === 401 || status === 403) throw new ProviderError('auth', `${label} rejected the credentials`, status);
    if (status === 429) throw new ProviderError('rate_limited', `${label} is busy (rate limit)`, status);
    if (status >= 400 && status < 500) throw new ProviderError('rejected', `${label} could not read this image`, status);
    throw new ProviderError('upstream', `${label} returned an error`, status);
  }
  return body;
}

function fetchFailure(e: unknown, signal: AbortSignal, label: string): ProviderError {
  const reason = signal.reason as { name?: string } | undefined;
  if (signal.aborted && reason?.name === 'TimeoutError') return new ProviderError('timeout', `${label} took too long`);
  if (signal.aborted) return new ProviderError('aborted', 'Request was cancelled');
  return new ProviderError('upstream', `Could not reach ${label}${e instanceof Error ? ` (${e.message})` : ''}`);
}
