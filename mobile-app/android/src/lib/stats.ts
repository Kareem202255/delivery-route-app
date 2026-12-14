import type { FailReason, HistoryEvent } from '../types';

export type Period = 'today' | 'week' | 'month';

export interface Range {
  from: number;
  to: number;
}

const DAY = 86_400_000;

function startOfDay(t: number): Date {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function periodRange(period: Period, now: number, offset = 0): Range {
  const d = startOfDay(now);
  if (period === 'today') {
    d.setDate(d.getDate() + offset);
    const end = new Date(d);
    end.setDate(end.getDate() + 1);
    return { from: d.getTime(), to: end.getTime() };
  }
  if (period === 'week') {
    const mondayOffset = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - mondayOffset + offset * 7);
    const end = new Date(d);
    end.setDate(end.getDate() + 7);
    return { from: d.getTime(), to: end.getTime() };
  }
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  const end = new Date(d);
  end.setMonth(end.getMonth() + 1);
  return { from: d.getTime(), to: end.getTime() };
}

interface Outcomes {
  /** Delivery timestamps of parcels whose latest state is delivered. */
  parcels: number[];
  stopsDone: number[];
  stopsFailed: { at: number; reason: FailReason }[];
}

/** Replays the log; for every parcel/stop only its latest state counts (undo-safe). */
export function finalOutcomes(events: HistoryEvent[]): Outcomes {
  const parcelLast = new Map<string, HistoryEvent & { type: 'parcel' }>();
  const stopLast = new Map<string, HistoryEvent & { type: 'stop' }>();
  const sorted = [...events].sort((a, b) => a.at - b.at);
  for (const e of sorted) {
    if (e.type === 'parcel') parcelLast.set(`${e.routeId}/${e.parcelId}`, e);
    else if (e.type === 'stop') stopLast.set(`${e.routeId}/${e.stopId}`, e);
  }
  const out: Outcomes = { parcels: [], stopsDone: [], stopsFailed: [] };
  for (const e of parcelLast.values()) if (e.status === 'delivered') out.parcels.push(e.at);
  for (const e of stopLast.values()) {
    if (e.status === 'delivered') out.stopsDone.push(e.at);
    else if (e.status === 'failed') out.stopsFailed.push({ at: e.at, reason: e.reason ?? 'Other' });
  }
  return out;
}

export interface Bar {
  label: string;
  value: number;
}

export interface PeriodStats {
  parcelsDelivered: number;
  stopsCompleted: number;
  stopsFailed: number;
  /** Success by stops: delivered / (delivered + failed) stops, 0–100; null when no stop was finished. */
  successPct: number | null;
  prevParcelsDelivered: number;
  /** Percent change vs previous period, null when previous was zero. */
  changePct: number | null;
  bars: Bar[];
  bestDay: { label: string; value: number } | null;
  reasons: { reason: FailReason; count: number }[];
  empty: boolean;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const inRange = (t: number, r: Range) => t >= r.from && t < r.to;

/**
 * Success % by stops (product decision): parcel counts per stop don't matter, a 5-parcel failed stop
 * weighs the same as a 1-parcel one. Partial / open stops are not counted.
 */
export function successByStops(delivered: number, failed: number): number | null {
  const attempted = delivered + failed;
  return attempted ? Math.round((delivered / attempted) * 100) : null;
}

export function computeStats(events: HistoryEvent[], period: Period, now: number): PeriodStats {
  const o = finalOutcomes(events);
  const range = periodRange(period, now);
  const prev = periodRange(period, now, -1);

  const parcels = o.parcels.filter((t) => inRange(t, range));
  const stopsCompleted = o.stopsDone.filter((t) => inRange(t, range)).length;
  const failed = o.stopsFailed.filter((f) => inRange(f.at, range));
  const prevParcels = o.parcels.filter((t) => inRange(t, prev)).length;
  const attempted = stopsCompleted + failed.length;

  let bars: Bar[];
  if (period === 'today') {
    bars = Array.from({ length: 24 }, (_, h) => ({ label: String(h), value: 0 }));
    for (const t of parcels) bars[new Date(t).getHours()].value++;
  } else if (period === 'week') {
    bars = WEEKDAYS.map((label) => ({ label, value: 0 }));
    for (const t of parcels) bars[(new Date(t).getDay() + 6) % 7].value++;
  } else {
    const days = Math.round((range.to - range.from) / DAY);
    bars = Array.from({ length: days }, (_, i) => ({ label: String(i + 1), value: 0 }));
    for (const t of parcels) bars[new Date(t).getDate() - 1].value++;
  }

  // Best day: per calendar day within the period.
  const perDay = new Map<number, number>();
  for (const t of parcels) {
    const k = startOfDay(t).getTime();
    perDay.set(k, (perDay.get(k) ?? 0) + 1);
  }
  let bestDay: PeriodStats['bestDay'] = null;
  for (const [k, v] of perDay) {
    if (!bestDay || v > bestDay.value) {
      const d = new Date(k);
      bestDay = {
        label: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
        value: v,
      };
    }
  }

  const reasonCounts = new Map<FailReason, number>();
  for (const f of failed) reasonCounts.set(f.reason, (reasonCounts.get(f.reason) ?? 0) + 1);
  const reasons = [...reasonCounts.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);

  return {
    parcelsDelivered: parcels.length,
    stopsCompleted,
    stopsFailed: failed.length,
    successPct: successByStops(stopsCompleted, failed.length),
    prevParcelsDelivered: prevParcels,
    changePct: prevParcels ? Math.round(((parcels.length - prevParcels) / prevParcels) * 100) : null,
    bars,
    bestDay,
    reasons,
    empty: parcels.length === 0 && attempted === 0,
  };
}

export function hasAnyHistory(events: HistoryEvent[]): boolean {
  return events.some((e) => e.type !== 'route');
}
