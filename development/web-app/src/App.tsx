import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { actions, useAppState } from './state/store';
import { UiContext, type Ui } from './ui';
import { useOnline, useResolvedTheme, useWakeLock } from './hooks';
import { mapsUrl, MAPS_LABEL } from './lib/maps';
import { FAIL_REASONS, type MapsApp, type Stop } from './types';
import { Sheet } from './components/Sheet';
import { IconBack, IconList, IconOffline, IconSettings, IconStats, IconToday } from './components/Icons';
import { Today } from './screens/Today';
import { Stops } from './screens/Stops';
import { Stats } from './screens/Stats';
import { Settings } from './screens/Settings';
import { StopDetail } from './screens/StopDetail';
import { ProgressScreen } from './screens/Progress';
import { Import } from './screens/Import';
import { takeSharedItems } from './lib/share';

type Tab = 'today' | 'stops' | 'stats' | 'settings';
type Overlay = { kind: 'import'; file?: File; text?: string } | { kind: 'progress' } | { kind: 'stop'; id: string };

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

function openMaps(app: Exclude<MapsApp, 'ask'>, stop: Stop) {
  const url = mapsUrl(app, stop);
  if (url.startsWith('http')) window.open(url, '_blank', 'noopener');
  else window.location.href = url;
}

export function App() {
  const { settings, route } = useAppState();
  const online = useOnline();
  const theme = useResolvedTheme(settings.theme);
  useWakeLock(settings.keepAwake);

  const [tab, setTab] = useState<Tab>('today');
  const [stack, setStack] = useState<Overlay[]>([]);
  const [failFor, setFailFor] = useState<string | null>(null);
  const [mapsFor, setMapsFor] = useState<Stop | null>(null);
  const [snack, setSnack] = useState<Snack | null>(null);
  const snackTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.text = settings.textSize;
    root.dataset.hand = settings.leftHanded ? 'left' : 'right';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'night' ? '#0B0F14' : '#0052CC');
  }, [theme, settings.textSize, settings.leftHanded]);

  // Hardware/browser back closes overlays; history.state.depth tells how many stay open.
  const depth = useRef(0);
  useEffect(() => {
    depth.current = stack.length;
  }, [stack.length]);
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const d = typeof e.state?.depth === 'number' ? e.state.depth : 0;
      setStack((s) => s.slice(0, d));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const push = useCallback((o: Overlay) => {
    depth.current += 1;
    window.history.pushState({ depth: depth.current }, '');
    setStack((s) => [...s, o]);
  }, []);
  const pop = useCallback(() => window.history.back(), []);
  const closeAll = useCallback(() => {
    setTab('today');
    if (depth.current) window.history.go(-depth.current);
  }, []);

  const showSnack = useCallback(
    (message: string, before?: Stop) => {
      window.clearTimeout(snackTimer.current);
      setSnack({ id: Date.now(), message, before });
      snackTimer.current = window.setTimeout(() => setSnack(null), (before ? settings.undoSeconds : 3) * 1000);
    },
    [settings.undoSeconds],
  );

  const ui: Ui = useMemo(
    () => ({
      openStop: (id) => push({ kind: 'stop', id }),
      openProgress: () => push({ kind: 'progress' }),
      openImport: () => push({ kind: 'import' }),
      openFail: (id) => setFailFor(id),
      navigate: (stop) => (settings.mapsApp === 'ask' ? setMapsFor(stop) : openMaps(settings.mapsApp, stop)),
      offerUndo: (message, before) => showSnack(message, before),
      toast: (message) => showSnack(message),
    }),
    [push, settings.mapsApp, showSnack],
  );

  useEffect(() => {
    const shared = new URLSearchParams(window.location.search).get('shared');
    if (!shared) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (shared === 'error') {
      showSnack("Couldn't open the shared file.");
      return;
    }
    takeSharedItems()
      .then(({ file, text }) => {
        if (file || text) push({ kind: 'import', file, text });
      })
      .catch(() => showSnack("Couldn't open the shared file."));
  }, [push, showSnack]);

  const top = stack[stack.length - 1];
  const failStop = route?.stops.find((s) => s.id === failFor);

  return (
    <UiContext.Provider value={ui}>
      <div className="app">
        {!online && (
          <div className="offline" role="status">
            <IconOffline size={22} /> Offline. Ticks are saved on this phone.
          </div>
        )}

        {top ? (
          <div className="overlay" key={stack.length}>
            <header className="topbar">
              <button type="button" className="icon-btn" onClick={pop} aria-label="Back">
                <IconBack />
              </button>
              <span className="topbar__title">{OVERLAY_TITLE[top.kind]}</span>
            </header>
            <main className="overlay__body">
              {top.kind === 'import' && <Import onDone={closeAll} initialFile={top.file} initialText={top.text} />}
              {top.kind === 'progress' && <ProgressScreen />}
              {top.kind === 'stop' && <StopDetail stopId={top.id} />}
            </main>
          </div>
        ) : (
          <>
            <main className="main">
              {tab === 'today' && <Today />}
              {tab === 'stops' && <Stops />}
              {tab === 'stats' && <Stats />}
              {tab === 'settings' && <Settings />}
            </main>
            <nav className="tabbar" aria-label="Main">
              {TABS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className="tabbar__btn"
                  aria-current={tab === id ? 'page' : undefined}
                  onClick={() => setTab(id)}
                >
                  <Icon size={28} />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </>
        )}

        {snack && (
          <div className={`snackbar ${top ? '' : 'snackbar--tabs'}`} role="status" aria-live="polite" key={snack.id}>
            <span className="snackbar__msg">{snack.message}</span>
            {snack.before && (
              <button
                type="button"
                className="snackbar__btn"
                onClick={() => {
                  actions.restoreStop(snack.before!);
                  setSnack(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}

        {failStop && (
          <Sheet title={`Why not done? · Stop ${failStop.order}`} onClose={() => setFailFor(null)}>
            <div className="sheet__options">
              {FAIL_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="btn btn--secondary btn--block btn--left"
                  onClick={() => {
                    const res = actions.failStop(failStop.id, r);
                    setFailFor(null);
                    if (res?.before) showSnack(`✕ ${failStop.address}: ${r}`, res.before);
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          </Sheet>
        )}

        {mapsFor && (
          <Sheet title="Open in" onClose={() => setMapsFor(null)}>
            <div className="sheet__options">
              {(['google', 'apple', 'waze'] as const).map((app) => (
                <button
                  key={app}
                  type="button"
                  className="btn btn--secondary btn--block btn--left"
                  onClick={() => {
                    openMaps(app, mapsFor);
                    setMapsFor(null);
                  }}
                >
                  {MAPS_LABEL[app]}
                </button>
              ))}
            </div>
          </Sheet>
        )}
      </div>
    </UiContext.Provider>
  );
}
