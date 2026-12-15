import { Alert, Platform, ScrollView, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { historyToCsv } from '../lib/exportCsv';
import { cloudOcrConfigured, ocrAvailable } from '../lib/ocr';
import type { MapsApp, Settings as S, TextSize, Theme } from '../types';
import { useTheme } from '../theme';
import { Btn, Card, Chip, Segmented, T, ToggleRow } from '../components/ui';

function Choice<V extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: { value: V; label: string }[];
  onChange: (v: V) => void;
}) {
  const { s } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <T style={[s.label, { marginBottom: 8 }]}>{label}</T>
      <Segmented wrap value={value} options={options} onChange={onChange} />
    </View>
  );
}

async function exportHistory(csv: string, toast: (m: string) => void) {
  try {
    const file = new File(Paths.cache, `delivery-history-${new Date().toISOString().slice(0, 10)}.csv`);
    if (file.exists) file.delete();
    file.create();
    file.writeSync(csv);
    if (!(await Sharing.isAvailableAsync())) {
      toast('Sharing is not available on this phone');
      return;
    }
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export history', UTI: 'public.comma-separated-values-text' });
  } catch (e) {
    console.error(e);
    toast('Could not export history');
  }
}

const MAPS_OPTIONS: { value: MapsApp; label: string }[] = [
  { value: 'ask', label: 'Ask each time' },
  { value: 'google', label: 'Google Maps' },
  ...(Platform.OS === 'ios' ? [{ value: 'apple' as const, label: 'Apple Maps' }] : []),
  { value: 'waze', label: 'Waze' },
];

export function Settings() {
  const { settings, history, route } = useAppState();
  const ui = useUi();
  const { s } = useTheme();
  const set = (patch: Partial<S>) => actions.updateSettings(patch);
  const version = Constants.expoConfig?.version ?? '1';

  return (
    <ScrollView contentContainerStyle={[s.screen, { paddingBottom: 96 }]}>
      <T style={s.h1} accessibilityRole="header">
        Settings
      </T>
      <View style={s.chips}>
        <Chip tone="warning">Test version — data stays on this phone only</Chip>
      </View>
      <Choice<Theme>
        label="Theme"
        value={settings.theme}
        onChange={(theme) => set({ theme })}
        options={[
          { value: 'auto', label: 'Auto' },
          { value: 'day', label: 'Day' },
          { value: 'night', label: 'Night' },
        ]}
      />
      <Choice<TextSize>
        label="Text size"
        value={settings.textSize}
        onChange={(textSize) => set({ textSize })}
        options={[
          { value: 'large', label: 'Large' },
          { value: 'xl', label: 'Extra large' },
        ]}
      />
      <Choice<MapsApp> label="Maps app" value={settings.mapsApp} onChange={(mapsApp) => set({ mapsApp })} options={MAPS_OPTIONS} />
      <Choice<5 | 8 | 15>
        label="Undo time"
        value={settings.undoSeconds}
        onChange={(undoSeconds) => set({ undoSeconds })}
        options={[
          { value: 5, label: '5 s' },
          { value: 8, label: '8 s' },
          { value: 15, label: '15 s' },
        ]}
      />
      {ocrAvailable() && cloudOcrConfigured() && (
        <Card style={{ gap: 0, paddingVertical: 0 }}>
          <ToggleRow
            label="Cloud reading"
            hint="Better for handwriting. Photos are uploaded to our reading service when online."
            value={settings.ocrMode === 'auto'}
            onChange={(on) => set({ ocrMode: on ? 'auto' : 'device' })}
          />
        </Card>
      )}
      <T style={[s.caption, s.text2]}>
        {!ocrAvailable()
          ? 'Reading photos needs the full app build (not available in Expo Go). Paste or files work everywhere.'
          : cloudOcrConfigured() && settings.ocrMode === 'auto'
            ? 'Photos of lists are read by our reading service when online, otherwise on this phone.'
            : 'Photos of lists are read on this phone. Nothing is uploaded.'}
      </T>
      <Card style={{ gap: 0, paddingVertical: 0 }}>
        <ToggleRow
          label="Left-handed"
          hint="Checkboxes and main buttons on the left"
          value={settings.leftHanded}
          onChange={(leftHanded) => set({ leftHanded })}
        />
        <ToggleRow
          bordered
          label="Keep screen on"
          hint="While the app is open"
          value={settings.keepAwake}
          onChange={(keepAwake) => set({ keepAwake })}
        />
      </Card>

      <T style={s.h2}>Data</T>
      <Btn title="Export history (CSV)" block disabled={history.length === 0} onPress={() => exportHistory(historyToCsv(history), ui.toast)} />
      <Btn
        title="Clear route"
        variant="dangerOutline"
        block
        disabled={!route}
        onPress={() =>
          Alert.alert('Clear route', 'Clear the current route? Your delivery history stays.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Clear route',
              style: 'destructive',
              onPress: () => {
                actions.clearRoute();
                ui.toast('Route cleared');
              },
            },
          ])
        }
      />
      <Btn
        title="Delete all data"
        variant="danger"
        block
        onPress={() =>
          Alert.alert('Delete all data', 'Delete ALL data on this phone: route, history and settings? This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete all',
              style: 'destructive',
              onPress: () => {
                actions.deleteAll();
                ui.toast('All data deleted');
              },
            },
          ])
        }
      />
      <T style={[s.caption, s.text2]}>Delivery Route v{version} · data is kept only on this phone.</T>
    </ScrollView>
  );
}
