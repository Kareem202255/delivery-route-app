import type { Route, Stop, StopStatus } from '../types';
import { hasCoords, haversineKm } from './geo';

export function deriveStopStatus(stop: Pick<Stop, 'parcels' | 'status' | 'failReason'>): StopStatus {
  const total = stop.parcels.length;
  const done = stop.parcels.filter((p) => p.status === 'delivered').length;
  if (total > 0 && done === total) return 'delivered';
  if (stop.failReason) return 'failed';
  if (done > 0) return 'partial';
  return 'todo';
}

export const isHandled = (s: Stop) => s.status === 'delivered' || s.status === 'failed';

export interface Progress {
  parcelsDelivered: number;
  parcelsTotal: number;
  parcelsHandled: number;
  stopsDelivered: number;
  stopsFailed: number;
  stopsPartial: number;
  stopsTotal: number;
  stopsRemaining: number;
  allHandled: boolean;
  /** Sum of straight-line legs over remaining located stops, null when unknown. */
  kmToGo: number | null;
}

export function computeProgress(route: Route | null): Progress {
  const stops = route?.stops ?? [];
  let parcelsDelivered = 0;
  let parcelsTotal = 0;
  let parcelsHandled = 0;
  let stopsDelivered = 0;
  let stopsFailed = 0;
  let stopsPartial = 0;
  for (const s of stops) {
    const delivered = s.parcels.filter((p) => p.status === 'delivered').length;
    parcelsDelivered += delivered;
    parcelsTotal += s.parcels.length;
    parcelsHandled += s.status === 'failed' ? s.parcels.length : delivered;
    if (s.status === 'delivered') stopsDelivered++;
    else if (s.status === 'failed') stopsFailed++;
    else if (s.status === 'partial') stopsPartial++;
  }
  const stopsRemaining = stops.length - stopsDelivered - stopsFailed;
  return {
    parcelsDelivered,
    parcelsTotal,
    parcelsHandled,
    stopsDelivered,
    stopsFailed,
    stopsPartial,
    stopsTotal: stops.length,
    stopsRemaining,
    allHandled: stops.length > 0 && stopsRemaining === 0,
    kmToGo: route ? kmToGo(route) : null,
  };
}

function kmToGo(route: Route): number | null {
  const remaining = route.stops.filter((s) => !isHandled(s));
  if (remaining.length === 0) return 0;
  if (!remaining.every(hasCoords)) return null;
  const lastDone = [...route.stops].reverse().find((s) => isHandled(s) && hasCoords(s));
  let prev: { lat?: number; lng?: number } | null = lastDone ?? (hasCoords(route.startPoint) ? route.startPoint : null);
  let km = 0;
  for (const s of remaining) {
    if (prev && hasCoords(prev) && hasCoords(s)) km += haversineKm(prev, s);
    prev = s;
  }
  return km;
}

export function nextStops(route: Route | null): Stop[] {
  return (route?.stops ?? []).filter((s) => !isHandled(s));
}
