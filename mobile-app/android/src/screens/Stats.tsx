import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useAppState } from '../state/store';
import { computeStats, hasAnyHistory, type Period } from '../lib/stats';
import { tabular, useTheme } from '../theme';
import { Card, Segmented, T, Tile } from '../components/ui';

const PERIODS: { id: Period; label: string; prev: string }[] = [
  { id: 'today', label: 'Today', prev: 'yesterday' },
  { id: 'week', label: 'This week', prev: 'last week' },
  { id: 'month', label: 'This month', prev: 'last month' },
];

export function Stats() {
  const { history } = useAppState();
  const { s, c } = useTheme();
  const [period, setPeriod] = useState<Period>('today');
  const stats = useMemo(() => computeStats(history, period, Date.now()), [history, period]);
  const meta = PERIODS.find((p) => p.id === period)!;

  if (!hasAnyHistory(history)) {
    return (
      <ScrollView contentContainerStyle={[s.screen, s.screenCenter]}>
        <View style={s.empty}>
          <T style={s.h1} accessibilityRole="header">
            Stats
          </T>
          <T style={[s.text2, s.center]}>No deliveries yet. Your stats appear after your first route.</T>
        </View>
      </ScrollView>
    );
  }

  const max = Math.max(1, ...stats.bars.map((b) => b.value));
  const labelEvery = period === 'today' ? 3 : period === 'month' ? 5 : 1;
  const change = stats.changePct;
  const small = { fontSize: 12, color: c.text2 };

  return (
    <ScrollView contentContainerStyle={[s.screen, { paddingBottom: 96 }]}>
      <T style={s.h1} accessibilityRole="header">
        Stats
      </T>
      <Segmented value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p.id, label: p.label }))} />

      <View style={s.tiles}>
        <Tile value={stats.parcelsDelivered} label="parcels delivered" />
        <Tile value={stats.stopsCompleted} label="stops completed" />
        <Tile value={stats.successPct === null ? '—' : `${stats.successPct}%`} label="stops delivered" />
        <Tile
          tone={change !== null && change < 0 ? 'danger' : change ? 'success' : undefined}
          value={change === null ? '—' : `${change > 0 ? '▲ +' : change < 0 ? '▼ ' : ''}${change}%`}
          label={`vs ${meta.prev} (${stats.prevParcelsDelivered})`}
        />
      </View>

      <Card>
        <Text style={s.captionStrong}>PARCELS {period === 'today' ? 'PER HOUR' : 'PER DAY'}</Text>
        <View
          accessible
          accessibilityLabel={stats.bars.map((b) => `${b.label}: ${b.value}`).join(', ')}
          style={{ flexDirection: 'row', alignItems: 'stretch', gap: 2, height: 180 }}
        >
          {stats.bars.map((b, i) => (
            <View key={b.label} style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
                {b.value > 0 && <Text style={[small, tabular]}>{b.value}</Text>}
                <View
                  style={{
                    width: '100%',
                    maxWidth: 32,
                    minHeight: 2,
                    height: `${(b.value / max) * 85}%`,
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                    backgroundColor: c.primary,
                  }}
                />
              </View>
              <Text style={[small, tabular, { height: 20, textAlign: 'center', width: 40, alignSelf: 'center' }]} numberOfLines={1}>
                {i % labelEvery === 0 ? b.label : ''}
              </Text>
            </View>
          ))}
        </View>
      </Card>

      {stats.bestDay && period !== 'today' && (
        <Card style={s.rowBetween}>
          <T style={s.label}>Best day</T>
          <T tab>
            {stats.bestDay.label} · {stats.bestDay.value} parcels
          </T>
        </Card>
      )}

      <Card>
        <Text style={s.captionStrong}>NOT DONE REASONS</Text>
        {stats.reasons.length === 0 ? (
          <T style={s.text2}>No failed stops in this period.</T>
        ) : (
          <View style={{ gap: 8 }}>
            {stats.reasons.map((r) => (
              <View key={r.reason} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T style={{ width: 150 }}>{r.reason}</T>
                <View style={{ flex: 1 }}>
                  <View
                    style={{
                      height: 12,
                      borderRadius: 6,
                      minWidth: 4,
                      width: `${(r.count / stats.stopsFailed) * 100}%`,
                      backgroundColor: c.danger,
                    }}
                  />
                </View>
                <T tab>{r.count}</T>
              </View>
            ))}
          </View>
        )}
      </Card>
    </ScrollView>
  );
}
