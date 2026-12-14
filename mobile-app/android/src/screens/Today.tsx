import { Pressable, ScrollView, Text, View } from 'react-native';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { computeProgress, nextStops } from '../lib/progress';
import { formatKm } from '../lib/geo';
import { buildRoute } from '../lib/routeOps';
import { sampleDrafts, SAMPLE_START } from '../lib/sample';
import { PAD, tabular, useTheme } from '../theme';
import { Badge, Btn, BtnRow, Card, Chip, ProgressBar, T } from '../components/ui';
import { IconBox, IconCheck, IconChevronRight, IconNav, IconX } from '../components/Icons';
import { RouteSummary } from './Progress';
import { useLegs } from './Stops';

export function ProgressCard({ onPress }: { onPress?: () => void }) {
  const { route } = useAppState();
  const { s } = useTheme();
  const p = computeProgress(route);
  return (
    <Card onPress={onPress} label="Open progress">
      <View style={s.rowBetween}>
        <T style={s.h2} tab>
          {p.parcelsDelivered} / {p.parcelsTotal} parcels
        </T>
        <IconChevronRight />
      </View>
      <ProgressBar value={p.parcelsDelivered} max={p.parcelsTotal} />
      <T style={s.text2} tab>
        {p.stopsDelivered} of {p.stopsTotal} stops
        {p.stopsFailed > 0 && ` · ${p.stopsFailed} failed`}
      </T>
    </Card>
  );
}

export function Today() {
  const { route } = useAppState();
  const ui = useUi();
  const { s, c } = useTheme();
  const legs = useLegs();

  if (!route) {
    return (
      <ScrollView contentContainerStyle={[s.screen, s.screenCenter]}>
        <View style={s.empty}>
          <IconBox size={64} color={c.text2} />
          <T style={[s.h1, s.center]} accessibilityRole="header">
            No route yet
          </T>
          <T style={[s.text2, s.center]}>Import your delivery list. A photo of a handwritten note works too.</T>
          <Btn title="Import delivery list" variant="primary" size="xl" block onPress={ui.openImport} />
          <Btn
            title="Load sample route"
            block
            onPress={() => actions.startRoute(buildRoute(sampleDrafts(), SAMPLE_START, 'chain'))}
          />
        </View>
      </ScrollView>
    );
  }

  const p = computeProgress(route);

  if (route.finishedAt) {
    return (
      <ScrollView contentContainerStyle={s.screen}>
        <T style={s.h1} accessibilityRole="header">
          Route finished
        </T>
        <RouteSummary />
        <Btn title="Import new list" variant="primary" size="xl" block onPress={ui.openImport} />
      </ScrollView>
    );
  }

  if (p.allHandled) {
    return (
      <ScrollView contentContainerStyle={s.screen}>
        <ProgressCard onPress={ui.openProgress} />
        <Card style={{ alignItems: 'center' }}>
          <View style={{ padding: 12, borderRadius: 999, borderWidth: 3, borderColor: c.success }}>
            <IconCheck size={40} color={c.success} />
          </View>
          <T style={[s.h1, s.center]}>All {p.parcelsTotal} parcels handled</T>
          <T style={[s.text2, s.center]} tab>
            {p.parcelsDelivered} delivered{p.stopsFailed > 0 && ` · ${p.stopsFailed} stops not done`}
          </T>
          <Btn
            title="Finish route"
            variant="primary"
            size="xl"
            block
            onPress={() => {
              actions.finishRoute();
              ui.openProgress();
            }}
          />
        </Card>
      </ScrollView>
    );
  }

  const [next, then] = nextStops(route);
  const remainingParcels = next.parcels.filter((x) => x.status !== 'delivered').length;
  const dist = legs.get(next.id);

  const deliver = () => {
    const res = actions.deliverStop(next.id);
    if (res?.before) ui.offerUndo(`✓ ${next.address} delivered`, res.before);
  };

  return (
    <ScrollView contentContainerStyle={[s.screen, { paddingBottom: 96 }]}>
      <ProgressCard onPress={ui.openProgress} />

      <Card>
        <View style={s.rowBetween}>
          <Text style={s.captionStrong}>NEXT STOP</Text>
          <Badge n={next.order} />
        </View>
        <Pressable accessibilityRole="button" onPress={() => ui.openStop(next.id)}>
          <Text style={s.h1}>{next.address}</Text>
        </Pressable>
        <View style={s.chips}>
          <Chip Icon={IconBox}>
            {next.status === 'partial'
              ? `${remainingParcels} of ${next.parcels.length} parcels left`
              : `${next.parcels.length} parcel${next.parcels.length === 1 ? '' : 's'}`}
          </Chip>
          {dist !== undefined && dist !== null && <Chip>{formatKm(dist)}</Chip>}
        </View>
        {next.note && <T>{next.note}</T>}
      </Card>

      <Btn title="Navigate" Icon={IconNav} variant="primary" size="xl" block onPress={() => ui.navigate(next)} />
      <BtnRow kind="actions">
        <Btn title="Delivered" Icon={IconCheck} variant="success" size="lg" onPress={deliver} />
        <Btn title="Not done" Icon={IconX} variant="dangerOutline" size="lg" onPress={() => ui.openFail(next.id)} />
      </BtnRow>

      {then && (
        <Pressable
          accessibilityRole="button"
          onPress={() => ui.openStop(then.id)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            minHeight: 56,
            paddingVertical: 8,
            paddingHorizontal: PAD,
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: 16,
          }}
        >
          <T style={s.text2}>Then:</T>
          <Badge n={then.order} small />
          <Text style={[s.text, { flex: 1, fontWeight: '600' }, tabular]} numberOfLines={1}>
            {then.address}
          </Text>
          <IconChevronRight />
        </Pressable>
      )}
    </ScrollView>
  );
}
