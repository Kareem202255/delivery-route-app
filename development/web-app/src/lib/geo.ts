import type { LatLng, SortMode, StartPoint } from '../types';

export function hasCoords(p: { lat?: number; lng?: number } | undefined | null): p is LatLng {
  return !!p && typeof p.lat === 'number' && typeof p.lng === 'number' && isFinite(p.lat) && isFinite(p.lng);
}

/** Great-circle distance in km. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Orders items for driving. Items with coordinates are sorted; items without coordinates
 * keep their original relative order and go to the end.
 */
export function sortByDistance<T extends { lat?: number; lng?: number }>(
  items: T[],
  start: StartPoint | undefined,
  mode: SortMode,
): T[] {
  const located = items.filter((s) => hasCoords(s));
  const unlocated = items.filter((s) => !hasCoords(s));
  if (located.length === 0) return [...items];

  if (mode === 'radial') {
    if (!hasCoords(start)) return [...items];
    const origin = { lat: start.lat, lng: start.lng };
    const sorted = located
      .map((s, i) => ({ s, i, d: haversineKm(origin, s as LatLng) }))
      .sort((a, b) => a.d - b.d || a.i - b.i)
      .map((x) => x.s);
    return [...sorted, ...unlocated];
  }

  // Nearest-neighbour chain.
  const pool = [...located];
  const out: T[] = [];
  let cur: LatLng = hasCoords(start) ? { lat: start.lat, lng: start.lng } : (pool[0] as LatLng);
  while (pool.length) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const d = haversineKm(cur, pool[i] as LatLng);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const [next] = pool.splice(best, 1);
    out.push(next);
    cur = next as LatLng;
  }
  return [...out, ...unlocated];
}

/** Distance of each stop from the previous located point (start or earlier stop). */
export function legDistances<T extends { lat?: number; lng?: number }>(stops: T[], start?: StartPoint): (number | null)[] {
  let prev: LatLng | null = hasCoords(start) ? { lat: start.lat, lng: start.lng } : null;
  return stops.map((s) => {
    if (!hasCoords(s)) return null;
    const d = prev ? haversineKm(prev, s) : null;
    prev = { lat: s.lat, lng: s.lng };
    return d;
  });
}

export function formatKm(km: number | null | undefined): string {
  if (km === null || km === undefined) return 'distance unknown';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(km < 10 ? 1 : 0)} km`;
}
