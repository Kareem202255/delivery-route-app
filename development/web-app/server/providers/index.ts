import { disabledReason, type Config } from '../config.ts';
import { createAzureProvider } from './azure.ts';
import { createGoogleProvider } from './google.ts';
import type { FetchFn, VisionProvider } from './types.ts';

/** The configured provider, or null when cloud OCR is off or incomplete (see `disabledReason`). */
export function createProvider(config: Config, fetchFn?: FetchFn): VisionProvider | null {
  if (disabledReason(config)) return null;
  if (config.provider === 'azure') return createAzureProvider({ ...config.azure, fetch: fetchFn });
  if (config.provider === 'google') return createGoogleProvider({ ...config.google, fetch: fetchFn });
  return null;
}
