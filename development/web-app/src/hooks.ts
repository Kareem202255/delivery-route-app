import { useEffect, useState } from 'react';
import type { Theme } from './types';

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/**
 * Whether the server offers cloud reading: `null` while checking or offline. Static hosting has no /api, so the
 * status call fails and this is `false`, without any error shown.
 */
export function useCloudAvailable(status: (signal: AbortSignal) => Promise<{ enabled: boolean }>): boolean | null {
  const online = useOnline();
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    if (!online) return;
    const ac = new AbortController();
    status(ac.signal).then(
      (s) => setAvailable(s.enabled),
      () => undefined,
    );
    return () => ac.abort();
  }, [online, status]);
  return online ? available : null;
}

export function useResolvedTheme(theme: Theme): 'day' | 'night' {
  const query = '(prefers-color-scheme: dark)';
  const [dark, setDark] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = () => setDark(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  if (theme === 'auto') return dark ? 'night' : 'day';
  return theme;
}

export const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

/** Keeps the screen on while enabled; re-acquires after the tab becomes visible again. */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !wakeLockSupported) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        if (document.visibilityState === 'visible' && !cancelled) lock = await navigator.wakeLock.request('screen');
      } catch {
        /* denied, e.g. low battery */
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') acquire();
    };
    acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => undefined);
    };
  }, [enabled]);
}
