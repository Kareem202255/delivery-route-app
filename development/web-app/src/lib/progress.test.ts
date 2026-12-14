import { describe, expect, it } from 'vitest';
import { buildRoute, deliverStop, failStop, restoreStop, retryFailed, toggleParcel, toggleStop } from './routeOps';
import { computeProgress, nextStops } from './progress';

function sample() {
  return buildRoute(
    [
      { key: '1', address: '1 A St', parcels: 1 },
      { key: '2', address: '2 B St', parcels: 3 },
      { key: '3', address: '3 C St', parcels: 2 },
    ],
    { label: 'Start' },
    'chain',
    1000,
  );
}

describe('route operations + progress', () => {
  it('builds stops in import order without coords', () => {
    const r = sample();
    expect(r.stops.map((s) => [s.order, s.address, s.parcels.length])).toEqual([
      [1, '1 A St', 1],
      [2, '2 B St', 3],
      [3, '3 C St', 2],
    ]);
    expect(computeProgress(r)).toMatchObject({ parcelsTotal: 6, parcelsDelivered: 0, stopsTotal: 3, allHandled: false });
  });

  it('derives partial / delivered from parcels and logs events', () => {
    let r = sample();
    const s2 = r.stops[1];
    const res = toggleParcel(r, s2.id, s2.parcels[0].id, 2000);
    r = res.route;
    expect(r.stops[1].status).toBe('partial');
    expect(r.stops[1].updatedAt).toBe(2000);
    expect(res.events.map((e) => [e.type, e.status])).toEqual([
      ['parcel', 'delivered'],
      ['stop', 'partial'],
    ]);
    r = deliverStop(r, s2.id, 3000).route;
    expect(r.stops[1].status).toBe('delivered');
    expect(r.stops[1].parcels[0].deliveredAt).toBe(2000);
    expect(r.stops[1].parcels[2].deliveredAt).toBe(3000);
    expect(computeProgress(r)).toMatchObject({ parcelsDelivered: 3, stopsDelivered: 1, stopsPartial: 0 });
  });

  it('counts failed stops, next stops and all-handled', () => {
    let r = sample();
    r = toggleStop(r, r.stops[0].id).route;
    r = failStop(r, r.stops[1].id, 'Not home').route;
    expect(nextStops(r).map((s) => s.order)).toEqual([3]);
    r = deliverStop(r, r.stops[2].id).route;
    const p = computeProgress(r);
    expect(p).toMatchObject({ stopsDelivered: 2, stopsFailed: 1, stopsRemaining: 0, allHandled: true, parcelsDelivered: 3 });
    expect(r.stops[1].failReason).toBe('Not home');
  });

  it('toggling a handled stop reverts it; restore undoes', () => {
    let r = sample();
    const id = r.stops[1].id;
    const first = toggleStop(r, id);
    r = first.route;
    expect(r.stops[1].status).toBe('delivered');
    r = toggleStop(r, id).route;
    expect(r.stops[1].status).toBe('todo');
    expect(r.stops[1].parcels.every((p) => p.status === 'todo')).toBe(true);

    r = toggleStop(r, id).route;
    r = restoreStop(r, first.before!).route;
    expect(r.stops[1].status).toBe('todo');
  });

  it('retryFailed reopens failed stops and clears finishedAt', () => {
    let r = sample();
    r = failStop(r, r.stops[0].id, 'Refused').route;
    r = { ...r, finishedAt: 5000 };
    r = retryFailed(r).route;
    expect(r.finishedAt).toBeUndefined();
    expect(r.stops[0].status).toBe('todo');
  });
});
