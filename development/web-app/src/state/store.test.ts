import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildRoute } from '../lib/routeOps';

class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

const sample = () => buildRoute([{ key: '1', address: '1 A St', parcels: 2 }], { label: 'Start' }, 'chain', 1000);

let local: MemoryStorage;

/** Simulates a page load: fresh JS module state, given tab session storage, shared localStorage. */
async function openApp(session: Storage) {
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', session);
  vi.resetModules();
  return import('./store');
}

describe('store: fresh start on every open', () => {
  beforeEach(() => {
    local = new MemoryStorage();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a fresh load has no route, history or custom settings', async () => {
    const { getState } = await openApp(new MemoryStorage());
    expect(getState().route).toBeNull();
    expect(getState().history).toEqual([]);
    expect(getState().settings.theme).toBe('auto');
  });

  it('clears legacy localStorage data from older versions on startup', async () => {
    local.setItem('dr.route.v1', JSON.stringify(sample()));
    local.setItem('dr.history.v1', JSON.stringify([{ id: 'e1', at: 1, type: 'route', routeId: 'r', status: 'started' }]));
    local.setItem('dr.settings.v1', JSON.stringify({ theme: 'night' }));
    local.setItem('dr.geocache.v1', '{}');
    local.setItem('other-site-key', 'keep');

    const { getState } = await openApp(new MemoryStorage());

    expect(getState().route).toBeNull();
    expect(getState().history).toEqual([]);
    expect(getState().settings.theme).toBe('auto');
    expect(['dr.route.v1', 'dr.history.v1', 'dr.settings.v1', 'dr.geocache.v1'].map((k) => local.getItem(k))).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(local.getItem('other-site-key')).toBe('keep');
  });

  it('a refresh in the same tab keeps the route, ticks and settings', async () => {
    const tab = new MemoryStorage();
    const first = await openApp(tab);
    const route = sample();
    first.actions.startRoute(route);
    first.actions.toggleStop(route.stops[0].id);
    first.actions.updateSettings({ theme: 'night' });

    const { getState } = await openApp(tab);
    expect(getState().route?.id).toBe(route.id);
    expect(getState().route?.stops[0].status).toBe('delivered');
    expect(getState().history.length).toBeGreaterThan(0);
    expect(getState().settings.theme).toBe('night');
    expect(local.length).toBe(0);
  });

  it('a new tab / browser restart starts from zero', async () => {
    const first = await openApp(new MemoryStorage());
    first.actions.startRoute(sample());
    first.actions.updateSettings({ theme: 'night' });

    const { getState } = await openApp(new MemoryStorage());
    expect(getState().route).toBeNull();
    expect(getState().history).toEqual([]);
    expect(getState().settings.theme).toBe('auto');
  });
});
