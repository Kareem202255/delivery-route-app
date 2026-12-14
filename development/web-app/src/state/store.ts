import { useSyncExternalStore } from 'react';
import type { FailReason, HistoryEvent, Route, Settings, Stop } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import { uid } from '../lib/id';
import * as ops from '../lib/routeOps';

const KEYS = { route: 'dr.route.v1', history: 'dr.history.v1', settings: 'dr.settings.v1' };
const KEY_PREFIX = 'dr.';

export interface AppState {
  route: Route | null;
  history: HistoryEvent[];
  settings: Settings;
}

/**
 * Every app open starts factory-fresh (founder requirement until accounts/sync exist):
 * state lives in sessionStorage so a refresh keeps the route, but a new tab or browser restart does not.
 * Older versions kept everything in localStorage, so wipe those keys on startup.
 */
function purgeLegacyStorage() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(KEY_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    /* storage unavailable (private mode, tests) */
  }
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('Could not save', key, e);
  }
}

purgeLegacyStorage();

let state: AppState = {
  route: load<Route | null>(KEYS.route, null),
  history: load<HistoryEvent[]>(KEYS.history, []),
  settings: { ...DEFAULT_SETTINGS, ...load<Partial<Settings>>(KEYS.settings, {}) },
};

const listeners = new Set<() => void>();

function set(next: Partial<AppState>) {
  state = { ...state, ...next };
  if ('route' in next) save(KEYS.route, state.route);
  if ('history' in next) save(KEYS.history, state.history);
  if ('settings' in next) save(KEYS.settings, state.settings);
  listeners.forEach((l) => l());
}

function commit(res: ops.OpResult): ops.OpResult {
  if (res.events.length || res.route !== state.route) {
    set({ route: res.route, history: [...state.history, ...res.events] });
  }
  return res;
}

function withRoute(fn: (r: Route) => ops.OpResult): ops.OpResult | null {
  return state.route ? commit(fn(state.route)) : null;
}

function routeEvent(routeId: string, status: 'started' | 'finished'): HistoryEvent {
  return { id: uid('e'), at: Date.now(), type: 'route', routeId, status };
}

export const actions = {
  startRoute(route: Route) {
    set({ route, history: [...state.history, routeEvent(route.id, 'started')] });
  },
  toggleStop: (stopId: string) => withRoute((r) => ops.toggleStop(r, stopId)),
  deliverStop: (stopId: string) => withRoute((r) => ops.deliverStop(r, stopId)),
  toggleParcel: (stopId: string, parcelId: string) => withRoute((r) => ops.toggleParcel(r, stopId, parcelId)),
  failStop: (stopId: string, reason: FailReason) => withRoute((r) => ops.failStop(r, stopId, reason)),
  restoreStop: (snapshot: Stop) => withRoute((r) => ops.restoreStop(r, snapshot)),
  retryFailed: () => withRoute((r) => ops.retryFailed(r)),
  finishRoute() {
    const r = state.route;
    if (!r) return;
    const now = Date.now();
    set({ route: { ...r, finishedAt: now }, history: [...state.history, routeEvent(r.id, 'finished')] });
  },
  clearRoute() {
    set({ route: null });
  },
  deleteAll() {
    try {
      sessionStorage.removeItem('dr.geocache.v1');
    } catch {
      /* storage unavailable */
    }
    set({ route: null, history: [], settings: { ...DEFAULT_SETTINGS } });
  },
  updateSettings(patch: Partial<Settings>) {
    set({ settings: { ...state.settings, ...patch } });
  },
};

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const getState = (): AppState => state;

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, () => state);
}
