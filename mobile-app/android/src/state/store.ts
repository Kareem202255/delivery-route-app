import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FailReason, HistoryEvent, Route, Settings, Stop } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import { uid } from '../lib/id';
import * as ops from '../lib/routeOps';
import { clearGeocodeCache } from '../lib/geocode';

const KEYS = { route: 'dr.route.v1', history: 'dr.history.v1', settings: 'dr.settings.v1' };

export interface AppState {
  route: Route | null;
  history: HistoryEvent[];
  settings: Settings;
  /** False until the saved state has been read from the phone's storage. */
  ready: boolean;
}

let state: AppState = { route: null, history: [], settings: { ...DEFAULT_SETTINGS }, ready: false };

const listeners = new Set<() => void>();

/** Writes are chained so a slow write can't land after a newer one for the same key. */
let writes: Promise<unknown> = Promise.resolve();
function save(key: string, value: unknown) {
  writes = writes
    .then(() => (value === null ? AsyncStorage.removeItem(key) : AsyncStorage.setItem(key, JSON.stringify(value))))
    .catch((e) => console.error('Could not save', key, e));
}

/** Resolves once pending writes reached storage (tests, before app goes to background). */
export const flushWrites = () => writes;

function parse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

let hydrating: Promise<void> | null = null;
export function hydrate(): Promise<void> {
  hydrating ??= AsyncStorage.multiGet([KEYS.route, KEYS.history, KEYS.settings])
    .then((pairs) => {
      const m = new Map(pairs);
      state = {
        route: parse<Route | null>(m.get(KEYS.route), null),
        history: parse<HistoryEvent[]>(m.get(KEYS.history), []),
        settings: { ...DEFAULT_SETTINGS, ...parse<Partial<Settings>>(m.get(KEYS.settings), {}) },
        ready: true,
      };
    })
    .catch((e) => {
      console.error('Could not load saved data', e);
      state = { ...state, ready: true };
    })
    .finally(() => listeners.forEach((l) => l()));
  return hydrating;
}

function set(next: Partial<Omit<AppState, 'ready'>>) {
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
    clearGeocodeCache();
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

/** Tests only: forget in-memory state so the next hydrate() reads storage again. */
export function resetForTests() {
  state = { route: null, history: [], settings: { ...DEFAULT_SETTINGS }, ready: false };
  hydrating = null;
  writes = Promise.resolve();
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, () => state);
}
