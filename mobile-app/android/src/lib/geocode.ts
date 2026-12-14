import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LatLng } from '../types';
import { abortError } from './ocr/types';

/** Swap this interface's implementation to change geocoding provider. */
export interface Geocoder {
  geocode(query: string, signal?: AbortSignal): Promise<LatLng | null>;
}

const CACHE_KEY = 'dr.geocache.v1';

let cache: Record<string, LatLng | null> | null = null;

async function readCache(): Promise<Record<string, LatLng | null>> {
  if (cache) return cache;
  try {
    cache = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? '{}');
  } catch {
    cache = {};
  }
  return cache!;
}

function writeCache(c: Record<string, LatLng | null>) {
  AsyncStorage.setItem(CACHE_KEY, JSON.stringify(c)).catch(() => undefined);
}

export function clearGeocodeCache() {
  cache = {};
  AsyncStorage.removeItem(CACHE_KEY).catch(() => undefined);
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(abortError());
    });
  });

/** OpenStreetMap Nominatim, rate limited to 1 request/second as required by its usage policy. */
export function createNominatimGeocoder(minIntervalMs = 1100): Geocoder {
  let lastCall = 0;
  let chain: Promise<unknown> = Promise.resolve();

  return {
    async geocode(query, signal) {
      const key = query.trim().toLowerCase();
      if (!key) return null;
      const c = await readCache();
      if (key in c) return c[key];

      const run = async (): Promise<LatLng | null> => {
        const wait = lastCall + minIntervalMs - Date.now();
        if (wait > 0) await sleep(wait, signal);
        lastCall = Date.now();
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`;
        // Nominatim's usage policy requires an identifying User-Agent for native apps.
        const res = await fetch(url, { signal, headers: { Accept: 'application/json', 'User-Agent': 'DeliveryRoute/1.0 (Android)' } });
        if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
        const data = (await res.json()) as { lat: string; lon: string }[];
        const hit = data[0] ? { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) } : null;
        const cur = await readCache();
        cur[key] = hit;
        writeCache(cur);
        return hit;
      };
      const p = chain.then(run, run);
      chain = p.catch(() => undefined);
      return p;
    },
  };
}

export const geocoder: Geocoder = createNominatimGeocoder();

/**
 * Geocodes many addresses sequentially. Failures resolve to null so import never blocks.
 * Stops early (remaining = null) when aborted.
 */
export async function geocodeAll(
  queries: string[],
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
  g: Geocoder = geocoder,
): Promise<(LatLng | null)[]> {
  const out: (LatLng | null)[] = queries.map(() => null);
  for (let i = 0; i < queries.length; i++) {
    if (signal?.aborted) break;
    try {
      out[i] = await g.geocode(queries[i], signal);
    } catch {
      if (signal?.aborted) break;
      out[i] = null;
    }
    onProgress(i + 1, queries.length);
  }
  return out;
}
