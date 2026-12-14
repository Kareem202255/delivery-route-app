export type ProviderId = 'azure' | 'google' | 'none';

export interface Config {
  port: number;
  host?: string;
  provider: ProviderId;
  azure: { endpoint: string; key: string };
  google: { apiKey: string; endpoint: string };
  accessToken: string;
  allowedOrigins: string[];
  rateLimitPerMinute: number;
  maxImages: number;
  maxImageBytes: number;
  maxRequestBytes: number;
  timeoutMs: number;
  /** Use the last X-Forwarded-For address (added by our reverse proxy) as client IP. Only behind one trusted proxy. */
  trustProxy: boolean;
  serveStatic: boolean;
  staticDir: string;
}

export const GOOGLE_EU_ENDPOINT = 'https://eu-vision.googleapis.com/v1/images:annotate';

const MB = 1024 * 1024;

function int(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value.trim() === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} must be a positive number (got "${value}")`);
  return n;
}

const bool = (value: string | undefined) => /^(1|true|yes|on)$/i.test(value?.trim() ?? '');

function origins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      try {
        return new URL(s).origin;
      } catch {
        throw new Error(`ALLOWED_ORIGINS contains an invalid URL: "${s}"`);
      }
    });
}

export function loadConfig(env: Record<string, string | undefined>): Config {
  const provider = (env.OCR_PROVIDER?.trim().toLowerCase() || 'none') as ProviderId;
  if (!['azure', 'google', 'none'].includes(provider)) {
    throw new Error(`OCR_PROVIDER must be azure, google or none (got "${env.OCR_PROVIDER}")`);
  }
  return {
    port: int(env.PORT, 8787, 'PORT'),
    host: env.HOST?.trim() || undefined,
    provider,
    azure: { endpoint: (env.AZURE_VISION_ENDPOINT ?? '').trim().replace(/\/+$/, ''), key: (env.AZURE_VISION_KEY ?? '').trim() },
    google: {
      apiKey: (env.GOOGLE_VISION_API_KEY ?? '').trim(),
      endpoint: (env.GOOGLE_VISION_ENDPOINT ?? '').trim() || GOOGLE_EU_ENDPOINT,
    },
    accessToken: (env.OCR_ACCESS_TOKEN ?? '').trim(),
    allowedOrigins: origins(env.ALLOWED_ORIGINS),
    rateLimitPerMinute: int(env.OCR_RATE_LIMIT_PER_MIN, 30, 'OCR_RATE_LIMIT_PER_MIN'),
    maxImages: int(env.OCR_MAX_IMAGES, 10, 'OCR_MAX_IMAGES'),
    maxImageBytes: int(env.OCR_MAX_IMAGE_MB, 10, 'OCR_MAX_IMAGE_MB') * MB,
    maxRequestBytes: int(env.OCR_MAX_REQUEST_MB, 32, 'OCR_MAX_REQUEST_MB') * MB,
    timeoutMs: int(env.OCR_TIMEOUT_MS, 20_000, 'OCR_TIMEOUT_MS'),
    trustProxy: bool(env.TRUST_PROXY),
    serveStatic: bool(env.SERVE_STATIC),
    staticDir: env.STATIC_DIR?.trim() || 'dist',
  };
}

/** Why cloud OCR is off, or null when it is ready. Safe to log (never contains secrets). */
export function disabledReason(c: Config): string | null {
  if (c.provider === 'none') return 'OCR_PROVIDER is none';
  if (c.provider === 'azure') {
    if (!c.azure.endpoint) return 'AZURE_VISION_ENDPOINT is missing';
    if (!c.azure.endpoint.startsWith('https://')) return 'AZURE_VISION_ENDPOINT must start with https://';
    if (!c.azure.key) return 'AZURE_VISION_KEY is missing';
  }
  if (c.provider === 'google') {
    if (!c.google.apiKey) return 'GOOGLE_VISION_API_KEY is missing';
    if (!c.google.endpoint.startsWith('https://')) return 'GOOGLE_VISION_ENDPOINT must start with https://';
  }
  if (!c.accessToken) return 'OCR_ACCESS_TOKEN is missing';
  return null;
}
