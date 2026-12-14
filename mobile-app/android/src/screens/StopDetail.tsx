import { Linking, ScrollView, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { formatKm, legDistances } from '../lib/geo';
import { useTheme } from '../theme';
import { Badge, Btn, BtnRow, Card, Chip, T } from '../components/ui';
import { ParcelCheckbox, stopAriaLabel } from '../components/StopCheckbox';
import { IconCheck, IconCopy, IconNav, IconPhone, IconX } from '../components/Icons';

function time(at: number) {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function StopDetail({ stopId }: { stopId: string }) {
  const { route } = useAppState();
  const ui = useUi();
  const { s } = useTheme();
  const idx = route?.stops.findIndex((x) => x.id === stopId) ?? -1;
  const stop = idx >= 0 ? route!.stops[idx] : undefined;
  if (!route || !stop) return <T style={[s.text2, { padding: 16 }]}>This stop no longer exists.</T>;

  const km = legDistances(route.stops, route.startPoint)[idx];
  const done = stop.parcels.filter((p) => p.status === 'delivered').length;

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(stop.address);
      ui.toast('Address copied');
    } catch {
      ui.toast('Could not copy');
    }
  };

  const deliver = () => {
    const res = actions.deliverStop(stop.id);
    if (res?.before) ui.offerUndo(`✓ ${stop.address} delivered`, res.before);
  };

  return (
    <ScrollView contentContainerStyle={[s.screen, { paddingBottom: 96 }]}>
      <View style={[s.row, { gap: 12, flexWrap: 'wrap' }]}>
        <Badge n={stop.order} />
        <StatusPill status={stop.status} reason={stop.failReason} done={done} total={stop.parcels.length} />
      </View>
      <Text style={s.h1} accessibilityLabel={stopAriaLabel(stop)} accessibilityRole="header">
        {stop.address}
      </Text>
      <T style={s.text2} tab>
        {formatKm(km)}
      </T>
      <View style={[s.row, { flexWrap: 'wrap' }]}>
        <Btn title="Copy address" Icon={IconCopy} onPress={copy} />
        {stop.phone && <Btn title="Call" Icon={IconPhone} onPress={() => Linking.openURL(`tel:${stop.phone}`).catch(() => ui.toast('Could not start call'))} />}
      </View>
      {stop.note && (
        <Card>
          <Text style={s.captionStrong}>NOTE</Text>
          <T>{stop.note}</T>
        </Card>
      )}

      <Card>
        <Text style={s.captionStrong}>
          PARCELS · {done} of {stop.parcels.length} delivered
        </Text>
        <View>
          {stop.parcels.map((p) => (
            <View key={p.id} style={[s.row, { minHeight: 56 }]}>
              <ParcelCheckbox checked={p.status === 'delivered'} label={p.label} onToggle={() => actions.toggleParcel(stop.id, p.id)} />
              <T style={{ fontWeight: '600' }}>{p.label}</T>
              {p.deliveredAt && (
                <T style={[s.caption, s.text2]} tab>
                  {time(p.deliveredAt)}
                </T>
              )}
            </View>
          ))}
        </View>
      </Card>

      <Btn title="Navigate" Icon={IconNav} variant="primary" size="xl" block onPress={() => ui.navigate(stop)} />
      <BtnRow kind="actions">
        <Btn title="Delivered" Icon={IconCheck} variant="success" size="lg" onPress={deliver} disabled={stop.status === 'delivered'} />
        <Btn title="Not done" Icon={IconX} variant="dangerOutline" size="lg" onPress={() => ui.openFail(stop.id)} />
      </BtnRow>
    </ScrollView>
  );
}

function StatusPill({ status, reason, done, total }: { status: string; reason?: string; done: number; total: number }) {
  if (status === 'delivered')
    return (
      <Chip tone="success" Icon={IconCheck}>
        Delivered
      </Chip>
    );
  if (status === 'failed')
    return (
      <Chip tone="danger" Icon={IconX}>
        Not done · {reason}
      </Chip>
    );
  if (status === 'partial')
    return (
      <Chip tone="warning">
        {done} of {total} delivered
      </Chip>
    );
  return <Chip>To do</Chip>;
}
