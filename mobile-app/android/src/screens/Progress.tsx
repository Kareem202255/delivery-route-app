import { ScrollView, Text, View } from 'react-native';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { computeProgress, isHandled } from '../lib/progress';
import { formatKm } from '../lib/geo';
import { tabular, useTheme } from '../theme';
import { Btn, ProgressBar, T, Tile } from '../components/ui';
import { StopList } from './Stops';

function formatDuration(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

export function RouteSummary() {
  const { route } = useAppState();
  const { s } = useTheme();
  if (!route) return null;
  const p = computeProgress(route);
  const end = route.finishedAt ?? Date.now();
  const notDoneParcels = p.parcelsTotal - p.parcelsDelivered;
  return (
    <View style={{ gap: 16 }}>
      <View style={s.tiles}>
        <Tile tone="success" value={p.parcelsDelivered} label="parcels delivered" />
        <Tile tone="danger" value={notDoneParcels} label="parcels not done" />
        <Tile value={`${p.stopsDelivered}/${p.stopsTotal}`} label="stops delivered" />
        <Tile small value={formatDuration(end - route.createdAt)} label="duration" />
      </View>
      {p.stopsFailed > 0 && (
        <Btn
          title={`Retry ${p.stopsFailed} not-done stop${p.stopsFailed === 1 ? '' : 's'}`}
          block
          onPress={() => actions.retryFailed()}
        />
      )}
    </View>
  );
}

export function ProgressScreen() {
  const { route } = useAppState();
  const ui = useUi();
  const { s } = useTheme();
  if (!route) return <T style={[s.text2, { padding: 16 }]}>No route.</T>;

  const p = computeProgress(route);
  const remaining = route.stops.filter((x) => !isHandled(x));
  const done = route.stops.filter(isHandled);

  if (route.finishedAt) {
    return (
      <ScrollView contentContainerStyle={s.screen}>
        <T style={s.h1} accessibilityRole="header">
          Route summary
        </T>
        <RouteSummary />
        <Btn title="Import new list" variant="primary" size="xl" block onPress={ui.openImport} />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={[s.screen, { paddingBottom: 96 }]}>
      <Text style={[s.display, tabular]}>
        {p.parcelsDelivered} / {p.parcelsTotal}
        <Text style={s.displayUnit}> parcels</Text>
      </Text>
      <ProgressBar value={p.parcelsDelivered} max={p.parcelsTotal} />
      <View style={s.tiles}>
        <Tile value={`${p.stopsDelivered}/${p.stopsTotal}`} label="stops" />
        <Tile tone={p.stopsFailed ? 'danger' : undefined} value={p.stopsFailed} label="failed" />
        <Tile
          small
          value={p.kmToGo === null ? '—' : formatKm(p.kmToGo)}
          label={p.kmToGo === null ? 'km to go unknown' : 'to go (straight line)'}
        />
      </View>

      <T style={s.h2}>Remaining ({remaining.length})</T>
      {remaining.length ? <StopList stops={remaining} card /> : <T style={s.text2}>Nothing left.</T>}
      <T style={s.h2}>Done ({done.length})</T>
      {done.length ? <StopList stops={done} card /> : <T style={s.text2}>No stops done yet.</T>}

      <Btn title="Finish route" variant="primary" size="xl" block onPress={() => actions.finishRoute()} />
      {!p.allHandled && (
        <T style={[s.caption, s.text2]}>{p.stopsRemaining} stops are still open. They will count as not done.</T>
      )}
    </ScrollView>
  );
}
