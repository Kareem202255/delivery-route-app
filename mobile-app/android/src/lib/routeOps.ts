import type { DraftStop, FailReason, HistoryEvent, Route, SortMode, StartPoint, Stop } from '../types';
import { sortByDistance } from './geo';
import { uid } from './id';
import { deriveStopStatus } from './progress';

export function buildRoute(drafts: DraftStop[], start: StartPoint, mode: SortMode, now = Date.now()): Route {
  const sorted = sortByDistance(drafts, start, mode);
  return {
    id: uid('r'),
    createdAt: now,
    startPoint: start,
    stops: sorted.map((d, i) => ({
      id: uid('s'),
      order: i + 1,
      address: d.address,
      lat: d.lat,
      lng: d.lng,
      note: d.note,
      phone: d.phone,
      parcels: Array.from({ length: Math.max(1, d.parcels) }, (_, p) => ({
        id: uid('p'),
        label: `Parcel ${p + 1}`,
        status: 'todo' as const,
      })),
      status: 'todo' as const,
      updatedAt: now,
    })),
  };
}

/** Diff two versions of a stop into history events. */
function diffEvents(routeId: string, before: Stop, after: Stop, now: number): HistoryEvent[] {
  const events: HistoryEvent[] = [];
  for (const p of after.parcels) {
    const old = before.parcels.find((x) => x.id === p.id);
    if (old && old.status !== p.status) {
      events.push({
        id: uid('e'), at: now, type: 'parcel', routeId, stopId: after.id, parcelId: p.id,
        address: after.address, status: p.status,
      });
    }
  }
  if (before.status !== after.status || before.failReason !== after.failReason) {
    events.push({
      id: uid('e'), at: now, type: 'stop', routeId, stopId: after.id, address: after.address,
      status: after.status, reason: after.failReason,
    });
  }
  return events;
}

export interface OpResult {
  route: Route;
  events: HistoryEvent[];
  before?: Stop;
  after?: Stop;
}

function updateStop(route: Route, stopId: string, fn: (s: Stop) => Stop, now: number): OpResult {
  const before = route.stops.find((s) => s.id === stopId);
  if (!before) return { route, events: [] };
  const draft = fn(before);
  const after: Stop = { ...draft, status: deriveStopStatus(draft), updatedAt: now };
  const events = diffEvents(route.id, before, after, now);
  if (events.length === 0) return { route, events };
  return { route: { ...route, stops: route.stops.map((s) => (s.id === stopId ? after : s)) }, events, before, after };
}

/** Tap on the stop checkbox: handled stops revert to todo; otherwise all parcels are delivered. */
export function toggleStop(route: Route, stopId: string, now = Date.now()): OpResult {
  return updateStop(
    route,
    stopId,
    (s) => {
      const handled = s.status === 'delivered' || s.status === 'failed';
      return handled ? resetStop(s) : markAllDelivered(s, now);
    },
    now,
  );
}

export function deliverStop(route: Route, stopId: string, now = Date.now()): OpResult {
  return updateStop(route, stopId, (s) => markAllDelivered(s, now), now);
}

export function toggleParcel(route: Route, stopId: string, parcelId: string, now = Date.now()): OpResult {
  return updateStop(
    route,
    stopId,
    (s) => ({
      ...s,
      failReason: undefined,
      parcels: s.parcels.map((p) =>
        p.id !== parcelId
          ? p
          : p.status === 'delivered'
            ? { ...p, status: 'todo', deliveredAt: undefined }
            : { ...p, status: 'delivered', deliveredAt: now },
      ),
    }),
    now,
  );
}

export function failStop(route: Route, stopId: string, reason: FailReason, now = Date.now()): OpResult {
  return updateStop(
    route,
    stopId,
    (s) => {
      // An all-delivered stop can't be "not done"; reopen undelivered parcels first.
      const allDone = s.parcels.every((p) => p.status === 'delivered');
      return { ...(allDone ? resetStop(s) : s), failReason: reason };
    },
    now,
  );
}

/** Undo: put a stop back exactly as a previous snapshot. */
export function restoreStop(route: Route, snapshot: Stop, now = Date.now()): OpResult {
  return updateStop(route, snapshot.id, () => ({ ...snapshot }), now);
}

export function retryFailed(route: Route, now = Date.now()): OpResult {
  let r: Route = { ...route, finishedAt: undefined };
  const events: HistoryEvent[] = [];
  for (const s of route.stops) {
    if (s.status !== 'failed') continue;
    const res = updateStop(r, s.id, (x) => ({ ...x, failReason: undefined }), now);
    r = res.route;
    events.push(...res.events);
  }
  return { route: r, events };
}

function resetStop(s: Stop): Stop {
  return {
    ...s,
    failReason: undefined,
    parcels: s.parcels.map((p) => ({ ...p, status: 'todo', deliveredAt: undefined })),
  };
}

function markAllDelivered(s: Stop, now: number): Stop {
  return {
    ...s,
    failReason: undefined,
    parcels: s.parcels.map((p) => (p.status === 'delivered' ? p : { ...p, status: 'delivered', deliveredAt: now })),
  };
}
