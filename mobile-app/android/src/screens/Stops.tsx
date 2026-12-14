import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { Stop } from '../types';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { computeProgress, isHandled } from '../lib/progress';
import { formatKm, legDistances } from '../lib/geo';
import { PAD, tabular, useTheme } from '../theme';
import { Badge, Btn, Chip, ProgressBar, Segmented, T } from '../components/ui';
import { ParcelCheckbox, StopCheckbox } from '../components/StopCheckbox';
import { IconChevronDown, IconChevronUp, IconX } from '../components/Icons';

export function useToggleStop() {
  const ui = useUi();
  return (stop: Stop) => {
    const res = actions.toggleStop(stop.id);
    if (res?.before && res.after?.status === 'delivered') {
      ui.offerUndo(`✓ ${stop.address} delivered`, res.before);
    }
  };
}

export function useLegs() {
  const { route } = useAppState();
  return useMemo(() => {
    const d = legDistances(route?.stops ?? [], route?.startPoint);
    return new Map(route?.stops.map((s, i) => [s.id, d[i]]));
  }, [route]);
}

export function StopRow({ stop, km, last }: { stop: Stop; km: number | null | undefined; last?: boolean }) {
  const ui = useUi();
  const { s, c, fs, leftHanded } = useTheme();
  const toggle = useToggleStop();
  const [open, setOpen] = useState(false);
  const n = stop.parcels.length;
  const done = stop.parcels.filter((p) => p.status === 'delivered').length;
  const handled = stop.status === 'delivered' || stop.status === 'failed';

  const check = <StopCheckbox stop={stop} onToggle={() => toggle(stop)} />;
  return (
    <View style={{ borderBottomWidth: last ? 0 : 1, borderBottomColor: c.border }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 88,
          paddingLeft: leftHanded ? 4 : PAD,
          paddingRight: leftHanded ? PAD : 4,
        }}
      >
        {leftHanded && check}
        <Pressable
          accessibilityRole="button"
          onPress={() => ui.openStop(stop.id)}
          style={{ flex: 1, minWidth: 0, gap: 6, paddingVertical: 12 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <Badge n={stop.order} small />
            <Text style={[s.text, { flex: 1, fontWeight: '700' }, handled && { color: c.text2 }]}>{stop.address}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 6 }}>
            {stop.status === 'partial' ? (
              <Chip tone="warning">
                {done} of {n}
              </Chip>
            ) : (
              <Text style={[{ fontSize: fs.caption, color: c.text2 }, tabular]}>
                {n} parcel{n === 1 ? '' : 's'}
              </Text>
            )}
            <Text style={{ fontSize: fs.caption, color: c.text2 }}>·</Text>
            <Text style={[{ fontSize: fs.caption, color: c.text2 }, tabular]}>{formatKm(km)}</Text>
            {stop.status === 'failed' && (
              <Chip tone="danger" Icon={IconX}>
                {stop.failReason ?? 'Not done'}
              </Chip>
            )}
            {stop.status === 'delivered' && <Chip tone="success">Delivered</Chip>}
          </View>
        </Pressable>
        {n > 1 && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`${open ? 'Hide' : 'Show'} parcels for stop ${stop.order}`}
            onPress={() => setOpen((o) => !o)}
            style={{ minWidth: 56, minHeight: 56, alignItems: 'center', justifyContent: 'center' }}
          >
            {open ? <IconChevronUp /> : <IconChevronDown />}
          </Pressable>
        )}
        {!leftHanded && check}
      </View>
      {open && n > 1 && (
        <View style={{ paddingLeft: PAD + 40, paddingRight: PAD, paddingBottom: 8 }}>
          {stop.parcels.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 }}>
              <ParcelCheckbox
                checked={p.status === 'delivered'}
                label={`${p.label} of stop ${stop.order}`}
                onToggle={() => actions.toggleParcel(stop.id, p.id)}
              />
              <T style={{ fontWeight: '600' }}>{p.label}</T>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function StopList({ stops, card }: { stops: Stop[]; card?: boolean }) {
  const legs = useLegs();
  const { c } = useTheme();
  return (
    <View style={card ? { borderWidth: 1, borderColor: c.border, borderRadius: 16, overflow: 'hidden' } : undefined}>
      {stops.map((st, i) => (
        <StopRow key={st.id} stop={st} km={legs.get(st.id)} last={i === stops.length - 1} />
      ))}
    </View>
  );
}

export function Stops() {
  const { route } = useAppState();
  const ui = useUi();
  const { s, c } = useTheme();
  const [tab, setTab] = useState<'remaining' | 'done'>('remaining');

  if (!route) {
    return (
      <ScrollView contentContainerStyle={[s.screen, s.screenCenter]}>
        <View style={s.empty}>
          <T style={s.h1} accessibilityRole="header">
            No stops
          </T>
          <T style={[s.text2, s.center]}>Import a delivery list to see your stops here.</T>
          <Btn title="Import delivery list" variant="primary" block onPress={ui.openImport} />
        </View>
      </ScrollView>
    );
  }

  const p = computeProgress(route);
  const remaining = route.stops.filter((x) => !isHandled(x));
  const done = route.stops.filter(isHandled);
  const list = tab === 'remaining' ? remaining : done;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ gap: 12, paddingVertical: 12, paddingHorizontal: PAD, backgroundColor: c.bg, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open progress"
          onPress={ui.openProgress}
          style={{ gap: 6, minHeight: 56, justifyContent: 'center' }}
        >
          <T style={s.label} tab>
            {p.parcelsDelivered} / {p.parcelsTotal} parcels
          </T>
          <ProgressBar value={p.parcelsDelivered} max={p.parcelsTotal} />
        </Pressable>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'remaining', label: `Remaining (${remaining.length})` },
            { value: 'done', label: `Done (${done.length})` },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 96 }}>
        {list.length === 0 ? (
          <T style={[s.text2, { padding: PAD }]}>{tab === 'remaining' ? 'Nothing left. Nice work!' : 'No stops done yet.'}</T>
        ) : (
          <StopList stops={list} />
        )}
      </ScrollView>
    </View>
  );
}
