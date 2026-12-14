import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState as RNAppState, BackHandler, Linking, Platform, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { actions, flushWrites, hydrate, useAppState } from './src/state/store';
import { UiContext, type Ui } from './src/ui';
import { useOnline, useResolvedTheme, useWakeLock } from './src/hooks';
import { mapsUrl, nativeMapsUrl, MAPS_LABEL } from './src/lib/maps';
import { FAIL_REASONS, type MapsApp, type Stop } from './src/types';
import { fontSizes, makeStyles, PALETTE, TABBAR_H, ThemeContext, type Theme } from './src/theme';
import { Btn, IconBtn, Sheet } from './src/components/ui';
import { IconBack, IconList, IconOffline, IconSettings, IconStats, IconToday } from './src/components/Icons';
import { Today } from './src/screens/Today';
import { Stops } from './src/screens/Stops';
import { Stats } from './src/screens/Stats';
import { Settings } from './src/screens/Settings';
import { StopDetail } from './src/screens/StopDetail';
import { ProgressScreen } from './src/screens/Progress';
import { Import } from './src/screens/Import';

type Tab = 'today' | 'stops' | 'stats' | 'settings';
type Overlay = { kind: 'import' } | { kind: 'progress' } | { kind: 'stop'; id: string };

const TABS: { id: Tab; label: string; Icon: typeof IconToday }[] = [
  { id: 'today', label: 'Today', Icon: IconToday },
  { id: 'stops', label: 'Stops', Icon: IconList },
  { id: 'stats', label: 'Stats', Icon: IconStats },
  { id: 'settings', label: 'Settings', Icon: IconSettings },
];

const OVERLAY_TITLE: Record<Overlay['kind'], string> = { import: 'Import', progress: 'Progress', stop: 'Stop' };

interface Snack {
  id: number;
  message: string;
  before?: Stop;
}

/** Opens the maps app directly where possible, falling back to the universal https link (browser or app). */
async function openMaps(app: Exclude<MapsApp, 'ask'>, stop: Stop, toast: (m: string) => void) {
  const native = nativeMapsUrl(app, stop, Platform.OS);
  try {
    if (native) {
      try {
        await Linking.openURL(native);
        return;
      } catch {
        /* app not installed: use the web link */
      }
    }
    await Linking.openURL(mapsUrl(app, stop));
  } catch {
    toast(`Could not open ${MAPS_LABEL[app]}`);
  }
}

function Shell() {
  const { settings, route, ready } = useAppState();
  const online = useOnline();
  const resolved = useResolvedTheme(settings.theme);
  const insets = useSafeAreaInsets();
  useWakeLock(settings.keepAwake);

  const theme: Theme = useMemo(() => {
    const c = PALETTE[resolved];
    const fs = fontSizes(settings.textSize === 'xl' ? 1.2 : 1);
    return { c, fs, s: makeStyles(c, fs), night: resolved === 'night', leftHanded: settings.leftHanded };
  }, [resolved, settings.textSize, settings.leftHanded]);
  const { c, s, fs } = theme;

  const [tab, setTab] = useState<Tab>('today');
  const [stack, setStack] = useState<Overlay[]>([]);
  const [failFor, setFailFor] = useState<string | null>(null);
  const [mapsFor, setMapsFor] = useState<Stop | null>(null);
  const [snack, setSnack] = useState<Snack | null>(null);
  const snackTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    void hydrate();
    const sub = RNAppState.addEventListener('change', (st) => {
      if (st !== 'active') void flushWrites();
    });
    return () => sub.remove();
  }, []);

  const push = useCallback((o: Overlay) => setStack((st) => [...st, o]), []);
  const pop = useCallback(() => setStack((st) => st.slice(0, -1)), []);
  const closeAll = useCallback(() => {
    setTab('today');
    setStack([]);
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (failFor || mapsFor) {
        setFailFor(null);
        setMapsFor(null);
        return true;
      }
      if (stack.length) {
        pop();
        return true;
      }
      if (tab !== 'today') {
        setTab('today');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, tab, failFor, mapsFor, pop]);

  const showSnack = useCallback(
    (message: string, before?: Stop) => {
      clearTimeout(snackTimer.current);
      setSnack({ id: Date.now(), message, before });
      snackTimer.current = setTimeout(() => setSnack(null), (before ? settings.undoSeconds : 3) * 1000);
    },
    [settings.undoSeconds],
  );
  useEffect(() => () => clearTimeout(snackTimer.current), []);

  const ui: Ui = useMemo(
    () => ({
      openStop: (id) => push({ kind: 'stop', id }),
      openProgress: () => push({ kind: 'progress' }),
      openImport: () => push({ kind: 'import' }),
      openFail: (id) => setFailFor(id),
      navigate: (stop) =>
        settings.mapsApp === 'ask' ? setMapsFor(stop) : void openMaps(settings.mapsApp, stop, (m) => showSnack(m)),
      offerUndo: (message, before) => showSnack(message, before),
      toast: (message) => showSnack(message),
    }),
    [push, settings.mapsApp, showSnack],
  );

  const top = stack[stack.length - 1];
  const failStop = route?.stops.find((x) => x.id === failFor);
  const mapsApps = (['google', 'apple', 'waze'] as const).filter((a) => a !== 'apple' || Platform.OS === 'ios');

  return (
    <ThemeContext.Provider value={theme}>
      <UiContext.Provider value={ui}>
        <StatusBar style={theme.night ? 'light' : 'dark'} />
        <View style={[s.root, { paddingTop: insets.top }]}>
          {!online && (
            <View
              accessibilityRole="alert"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingVertical: 10,
                paddingHorizontal: 16,
                backgroundColor: c.warningBg,
                borderBottomWidth: 2,
                borderBottomColor: c.warning,
              }}
            >
              <IconOffline size={22} />
              <Text style={{ color: c.text, fontSize: fs.caption, fontWeight: '600' }}>Offline. Ticks are saved on this phone.</Text>
            </View>
          )}

          {!ready ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="large" color={c.primary} />
            </View>
          ) : top ? (
            <View style={{ flex: 1 }} key={stack.length}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  minHeight: 64,
                  paddingHorizontal: 8,
                  borderBottomWidth: 1,
                  borderBottomColor: c.border,
                  backgroundColor: c.bg,
                }}
              >
                <IconBtn Icon={IconBack} label="Back" onPress={pop} />
                <Text style={[s.label, { fontWeight: '700' }]} accessibilityRole="header">
                  {OVERLAY_TITLE[top.kind]}
                </Text>
              </View>
              <View style={{ flex: 1, paddingBottom: insets.bottom }}>
                {top.kind === 'import' && <Import onDone={closeAll} />}
                {top.kind === 'progress' && <ProgressScreen />}
                {top.kind === 'stop' && <StopDetail stopId={top.id} />}
              </View>
            </View>
          ) : (
            <>
              <View style={{ flex: 1 }}>
                {tab === 'today' && <Today />}
                {tab === 'stops' && <Stops />}
                {tab === 'stats' && <Stats />}
                {tab === 'settings' && <Settings />}
              </View>
              <View
                accessibilityRole="tablist"
                style={{
                  flexDirection: 'row',
                  height: TABBAR_H + insets.bottom,
                  paddingBottom: insets.bottom,
                  backgroundColor: c.bg,
                  borderTopWidth: 1,
                  borderTopColor: c.border,
                }}
              >
                {TABS.map(({ id, label, Icon }) => {
                  const on = tab === id;
                  const color = on ? c.primary : c.text2;
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={label}
                      onPress={() => setTab(id)}
                      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}
                    >
                      {on && (
                        <View style={{ position: 'absolute', top: 0, left: '25%', right: '25%', height: 3, borderRadius: 2, backgroundColor: c.primary }} />
                      )}
                      <Icon size={28} color={color} />
                      <Text style={{ color, fontSize: fs.caption, fontWeight: '600' }}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          {snack && (
            <View
              key={snack.id}
              accessibilityLiveRegion="polite"
              style={{
                position: 'absolute',
                left: 16,
                right: 16,
                bottom: (top ? 16 : TABBAR_H + 8) + insets.bottom,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                minHeight: 64,
                paddingVertical: 4,
                paddingRight: 4,
                paddingLeft: 16,
                borderRadius: 14,
                backgroundColor: c.text,
                elevation: 6,
              }}
            >
              <Text style={{ flex: 1, color: c.bg, fontSize: fs.body, fontWeight: '600' }} numberOfLines={1}>
                {snack.message}
              </Text>
              {snack.before && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    actions.restoreStop(snack.before!);
                    setSnack(null);
                  }}
                  style={{
                    minHeight: 56,
                    minWidth: 88,
                    paddingHorizontal: 16,
                    borderRadius: 10,
                    borderWidth: 2,
                    borderColor: c.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: c.bg, fontSize: fs.label, fontWeight: '800' }}>UNDO</Text>
                </Pressable>
              )}
            </View>
          )}

          {failStop && (
            <Sheet title={`Why not done? · Stop ${failStop.order}`} onClose={() => setFailFor(null)}>
              {FAIL_REASONS.map((r) => (
                <Btn
                  key={r}
                  title={r}
                  block
                  left
                  onPress={() => {
                    const res = actions.failStop(failStop.id, r);
                    setFailFor(null);
                    if (res?.before) showSnack(`✕ ${failStop.address}: ${r}`, res.before);
                  }}
                />
              ))}
            </Sheet>
          )}

          {mapsFor && (
            <Sheet title="Open in" onClose={() => setMapsFor(null)}>
              {mapsApps.map((app) => (
                <Btn
                  key={app}
                  title={MAPS_LABEL[app]}
                  block
                  left
                  onPress={() => {
                    void openMaps(app, mapsFor, (m) => showSnack(m));
                    setMapsFor(null);
                  }}
                />
              ))}
            </Sheet>
          )}
        </View>
      </UiContext.Provider>
    </ThemeContext.Provider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}
