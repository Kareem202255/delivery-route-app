import { useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import type { Theme } from './types';

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(
    () =>
      NetInfo.addEventListener((s) => {
        setOnline(s.isConnected !== false && s.isInternetReachable !== false);
      }),
    [],
  );
  return online;
}

export function useResolvedTheme(theme: Theme): 'day' | 'night' {
  const scheme = useColorScheme();
  if (theme === 'auto') return scheme === 'dark' ? 'night' : 'day';
  return theme;
}

const KEEP_AWAKE_TAG = 'delivery-route';

/** Keeps the screen on while enabled (released automatically when the app goes to the background). */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, [enabled]);
}
