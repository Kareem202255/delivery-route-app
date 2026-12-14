import { describe, expect, it } from 'vitest';
import type { HistoryEvent } from '../types';
import { computeStats, finalOutcomes, periodRange, successByStops } from './stats';

// Wednesday 9 Dec 2026, 14:30 local time
const NOW = new Date(2026, 11, 9, 14, 30).getTime();
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();

let n = 0;
const parcel = (t: number, parcelId: string, status: 'delivered' | 'todo' = 'delivered', routeId = 'r1'): HistoryEvent => ({
  id: `e${n++}`, at: t, type: 'parcel', routeId, stopId: 's', parcelId, address: 'x', status,
});
const stop = (t: number, stopId: string, status: 'delivered' | 'failed', reason?: 'Not home' | 'Refused'): HistoryEvent => ({
  id: `e${n++}`, at: t, type: 'stop', routeId: 'r1', stopId, address: 'x', status, reason,
});

describe('periodRange', () => {
  it('week starts on Monday', () => {
    const r = periodRange('week', NOW);
    expect(new Date(r.from).getDay()).toBe(1);
    expect(new Date(r.from).getDate()).toBe(7);
    expect(new Date(r.to).getDate()).toBe(14);
  });

  it('month covers the calendar month and previous month', () => {
    const r = periodRange('month', NOW);
    expect(new Date(r.from).getDate()).toBe(1);
    expect(new Date(r.to).getMonth()).toBe(0);
    expect(new Date(periodRange('month', NOW, -1).from).getMonth()).toBe(10);
  });
});

describe('finalOutcomes', () => {
  it('only the latest state of a parcel counts (undo-safe)', () => {
    const o = finalOutcomes([parcel(at(9, 9), 'p1'), parcel(at(9, 9, 1), 'p1', 'todo'), parcel(at(9, 10), 'p2')]);
    expect(o.parcels).toEqual([at(9, 10)]);
  });
});

describe('computeStats', () => {
  const events: HistoryEvent[] = [
    parcel(at(9, 9), 'p1'),
    parcel(at(9, 9, 20), 'p2'),
    parcel(at(9, 13), 'p3'),
    stop(at(9, 9, 20), 's1', 'delivered'),
    stop(at(9, 13), 's2', 'delivered'),
    stop(at(9, 13, 30), 's3', 'failed', 'Not home'),
    // Monday this week
    parcel(at(7, 11), 'p4', 'delivered', 'r0'),
    // Yesterday
    parcel(at(8, 10), 'p5', 'delivered', 'r0'),
    parcel(at(8, 10), 'p6', 'delivered', 'r0'),
    // Last week (Thursday 3 Dec)
    parcel(at(3, 10), 'p7', 'delivered', 'rx'),
  ];

  it('today: tiles, per-hour bars, change vs yesterday, reasons', () => {
    const s = computeStats(events, 'today', NOW);
    expect(s.parcelsDelivered).toBe(3);
    expect(s.stopsCompleted).toBe(2);
    expect(s.stopsFailed).toBe(1);
    expect(s.successPct).toBe(67);
    expect(s.prevParcelsDelivered).toBe(2);
    expect(s.changePct).toBe(50);
    expect(s.bars).toHaveLength(24);
    expect(s.bars[9].value).toBe(2);
    expect(s.bars[13].value).toBe(1);
    expect(s.reasons).toEqual([{ reason: 'Not home', count: 1 }]);
  });

  it('week: Mon–Sun bars and best day', () => {
    const s = computeStats(events, 'week', NOW);
    expect(s.bars.map((b) => b.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(s.bars.map((b) => b.value)).toEqual([1, 2, 3, 0, 0, 0, 0]);
    expect(s.parcelsDelivered).toBe(6);
    expect(s.prevParcelsDelivered).toBe(1);
    expect(s.bestDay?.value).toBe(3);
  });

  it('month: one bar per day', () => {
    const s = computeStats(events, 'month', NOW);
    expect(s.bars).toHaveLength(31);
    expect(s.bars[2].value).toBe(1);
    expect(s.parcelsDelivered).toBe(7);
    expect(s.changePct).toBeNull();
  });

  it('empty history', () => {
    const s = computeStats([], 'today', NOW);
    expect(s.empty).toBe(true);
    expect(s.successPct).toBeNull();
  });
});

describe('success % by stops', () => {
  it('delivered / (delivered + failed) stops, rounded', () => {
    expect(successByStops(8, 2)).toBe(80);
    expect(successByStops(24, 1)).toBe(96);
    expect(successByStops(0, 3)).toBe(0);
    expect(successByStops(0, 0)).toBeNull();
  });

  it('ignores parcel counts: one big failed stop weighs like one small stop', () => {
    const events: HistoryEvent[] = [
      parcel(at(9, 10), 'big1', 'todo'),
      stop(at(9, 10), 'big', 'failed', 'Not home'),
      parcel(at(9, 11), 'a1'),
      stop(at(9, 11), 'a', 'delivered'),
      parcel(at(9, 12), 'b1'),
      stop(at(9, 12), 'b', 'delivered'),
      parcel(at(9, 12, 30), 'c1'),
      stop(at(9, 12, 30), 'c', 'delivered'),
    ];
    const s = computeStats(events, 'today', NOW);
    expect(s.stopsCompleted).toBe(3);
    expect(s.stopsFailed).toBe(1);
    expect(s.successPct).toBe(75);
  });

  it('a retried stop counts once, by its latest state', () => {
    const events: HistoryEvent[] = [stop(at(9, 10), 's1', 'failed', 'Not home'), stop(at(9, 15), 's1', 'delivered')];
    expect(computeStats(events, 'today', NOW).successPct).toBe(100);
  });

  it('only counts stops finished in the period', () => {
    const events: HistoryEvent[] = [stop(at(8, 10), 'y', 'failed', 'Refused'), stop(at(9, 10), 't', 'delivered')];
    expect(computeStats(events, 'today', NOW).successPct).toBe(100);
    expect(computeStats(events, 'week', NOW).successPct).toBe(50);
  });
});
