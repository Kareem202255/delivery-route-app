import { describe, expect, it } from 'vitest';
import { formatKm, haversineKm, legDistances, sortByDistance } from './geo';
import { mapsUrl } from './maps';

type P = { id: string | number; lat?: number; lng?: number };
const start = { label: 'S', lat: 0, lng: 0 };
// Points on the equator: 1° lng ≈ 111 km.
const A: P = { id: 'A', lat: 0, lng: 1 };
const B: P = { id: 'B', lat: 0, lng: 3 };
const C: P = { id: 'C', lat: 0, lng: -1.5 };
const U: P = { id: 'U' };

describe('haversineKm', () => {
  it('is ~111 km per degree at the equator', () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111.2, 0);
  });
});

describe('sortByDistance', () => {
  it('radial: closest to start first, unknown at end in import order', () => {
    expect(sortByDistance([U, B, C, A], start, 'radial').map((s) => s.id)).toEqual(['A', 'C', 'B', 'U']);
  });

  it('chain: nearest next from the current stop', () => {
    // From 0: A(1) -> from A: C is 2.5 away, B is 2 away -> B -> C
    expect(sortByDistance([C, B, A, U], start, 'chain').map((s) => s.id)).toEqual(['A', 'B', 'C', 'U']);
  });

  it('keeps import order when nothing has coordinates', () => {
    const items: P[] = [{ id: 1 }, { id: 2 }];
    expect(sortByDistance(items, start, 'chain')).toEqual(items);
  });

  it('radial without start coords keeps import order', () => {
    expect(sortByDistance([B, A], { label: 'x' }, 'radial').map((s) => s.id)).toEqual(['B', 'A']);
  });
});

describe('legDistances / formatKm', () => {
  it('measures from previous located point', () => {
    const d = legDistances([A, U, B], start);
    expect(d[0]).toBeCloseTo(111.2, 0);
    expect(d[1]).toBeNull();
    expect(d[2]).toBeCloseTo(222.4, 0);
  });

  it('formats', () => {
    expect(formatKm(null)).toBe('distance unknown');
    expect(formatKm(0.35)).toBe('350 m');
    expect(formatKm(2.345)).toBe('2.3 km');
  });
});

describe('mapsUrl', () => {
  it('uses coordinates when present, address otherwise', () => {
    const c = { address: '14 Baker St', lat: 51.5, lng: -0.15 };
    const a = { address: '14 Baker St' };
    expect(mapsUrl('google', c)).toBe('https://www.google.com/maps/dir/?api=1&destination=51.5,-0.15&travelmode=driving');
    expect(mapsUrl('apple', c)).toBe('maps://?daddr=51.5,-0.15&dirflg=d');
    expect(mapsUrl('waze', c)).toBe('https://waze.com/ul?ll=51.5,-0.15&navigate=yes');
    expect(mapsUrl('waze', a)).toBe('https://waze.com/ul?q=14%20Baker%20St&navigate=yes');
    expect(mapsUrl('google', a)).toContain('destination=14%20Baker%20St');
  });
});
