import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import * as Location from 'expo-location';
import { File, Paths } from 'expo-file-system';
import type { DraftStop, SortMode, StartPoint } from '../types';
import { flagDraft, FLAG_TEXT, mergeDuplicates, parseText } from '../lib/parse';
import { importFile, importImages, ImportError, type ImportProgress, type ImportResult, type SaveJpeg } from '../lib/importers';
import { isAbortError, ocrAvailable, OCR_UNAVAILABLE } from '../lib/ocr';
import { geocodeAll, geocoder } from '../lib/geocode';
import { hasCoords } from '../lib/geo';
import { buildRoute } from '../lib/routeOps';
import { uid } from '../lib/id';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { useOnline } from '../hooks';
import { PAD, R_BTN, R_CARD, tabular, useTheme } from '../theme';
import { Alert, Btn, BtnRow, Card, IconBtn, ProgressBar, T } from '../components/ui';
import type { IconProps } from '../components/Icons';
import {
  IconCamera,
  IconEdit,
  IconFile,
  IconImage,
  IconMinus,
  IconPaste,
  IconPin,
  IconPlus,
  IconTrash,
  IconWarn,
  IconX,
} from '../components/Icons';

type Step = 'source' | 'photos' | 'reading' | 'review' | 'start' | 'working';

/** Pages per import; keeps memory and OCR time sane on mid-range phones. */
const MAX_PAGES = 10;
const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.85, exif: false };

const FILE_TYPES = [
  'application/pdf',
  'text/csv',
  'text/comma-separated-values',
  'text/plain',
  'text/tab-separated-values',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/vnd.oasis.opendocument.spreadsheet',
  // Some file managers report CSV/XLSX as generic binary.
  'application/octet-stream',
];

const saveJpeg: SaveJpeg = (bytes, i) => {
  const f = new File(Paths.cache, `scan-${Date.now()}-${i}.jpg`);
  f.create({ overwrite: true });
  f.writeSync(bytes);
  return f.uri;
};

function SourceTile({
  Icon,
  title,
  hint,
  onPress,
  disabled,
}: {
  Icon: ComponentType<IconProps>;
  title: string;
  hint: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { s, c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        minHeight: 80,
        paddingVertical: 12,
        paddingHorizontal: PAD,
        borderWidth: 1,
        borderStyle: disabled ? 'dashed' : 'solid',
        borderColor: c.border,
        borderRadius: R_CARD,
        backgroundColor: disabled ? c.bg : c.surface,
        opacity: disabled ? 0.6 : pressed ? 0.85 : 1,
      })}
    >
      <Icon size={32} />
      <View style={{ flex: 1 }}>
        <Text style={s.label}>{title}</Text>
        <Text style={[s.caption, s.text2]}>{hint}</Text>
      </View>
    </Pressable>
  );
}

function RadioCard({ on, onPress, children }: { on: boolean; onPress: () => void; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 72,
        paddingVertical: 12,
        paddingHorizontal: PAD,
        borderWidth: 2,
        borderColor: on ? c.primary : c.border,
        borderRadius: R_CARD,
      }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          borderWidth: 2,
          borderColor: on ? c.primary : c.text2,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {on && <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c.primary }} />}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

function StepperBtn({ Icon, label, disabled, onPress }: { Icon: ComponentType<IconProps>; label: string; disabled: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 56,
        height: 56,
        borderRadius: R_BTN,
        borderWidth: 2,
        borderColor: c.border,
        backgroundColor: c.bg,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon />
    </Pressable>
  );
}

export function Import({ onDone }: { onDone: () => void }) {
  const ui = useUi();
  const online = useOnline();
  const { settings } = useAppState();
  const { s, c, fs } = useTheme();
  const [step, setStep] = useState<Step>('source');
  const [pages, setPages] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<DraftStop[]>([]);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState<ImportProgress>({ label: '', pct: null });
  const readAbort = useRef<AbortController | null>(null);

  const [startMode, setStartMode] = useState<'gps' | 'typed'>('gps');
  const [gps, setGps] = useState<{ state: 'idle' | 'busy' | 'ok' | 'error'; lat?: number; lng?: number; msg?: string }>({ state: 'idle' });
  const [typedStart, setTypedStart] = useState('');
  const [sort, setSort] = useState<SortMode>('chain');
  const [useGeocoding, setUseGeocoding] = useState(true);
  const [geoProgress, setGeoProgress] = useState({ done: 0, total: 0 });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      readAbort.current?.abort();
      abortRef.current?.abort();
    },
    [],
  );

  const accept = (parsed: DraftStop[], notice?: string): boolean => {
    if (parsed.length === 0) {
      setError('No addresses found. Put one stop per line, or use a sheet with an "address" column.');
      return false;
    }
    const { stops, merged } = mergeDuplicates(parsed);
    const unclear = stops.filter((d) => flagDraft(d) === 'unclear').length;
    setDrafts(stops);
    setInfo(
      [
        notice,
        merged && `${merged} duplicate address${merged === 1 ? '' : 'es'} merged (parcels added up).`,
        unclear && `${unclear} line${unclear === 1 ? ' was' : 's were'} hard to read. Check the amber ones.`,
      ]
        .filter(Boolean)
        .join(' ') || null,
    );
    setError(null);
    setStep('review');
    return true;
  };

  const runImport = async (
    job: (onProgress: (p: ImportProgress) => void, signal: AbortSignal) => Promise<ImportResult>,
    back: Step = 'source',
  ) => {
    readAbort.current?.abort();
    const controller = new AbortController();
    readAbort.current = controller;
    setError(null);
    setReading({ label: 'Opening…', pct: null });
    setStep('reading');
    try {
      const result = await job(setReading, controller.signal);
      if (controller.signal.aborted) return;
      if (!accept(result.drafts, result.notice)) setStep(back);
    } catch (e) {
      if (controller.signal.aborted || isAbortError(e)) return;
      setError(e instanceof ImportError ? e.message : `Could not read the list. ${e instanceof Error ? e.message : ''}`.trim());
      setStep(back);
    } finally {
      if (readAbort.current === controller) readAbort.current = null;
    }
  };

  const cancelReading = () => {
    readAbort.current?.abort();
    setStep(pages.length ? 'photos' : 'source');
  };

  const pickFile = async () => {
    let res: DocumentPicker.DocumentPickerResult;
    try {
      res = await DocumentPicker.getDocumentAsync({ type: FILE_TYPES, copyToCacheDirectory: true, multiple: false });
    } catch {
      setError('Could not open the file picker.');
      return;
    }
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    void runImport(async (onProgress, signal) => {
      const bytes = await new File(asset.uri).bytes();
      return importFile({ name: asset.name, mimeType: asset.mimeType, bytes, uri: asset.uri }, onProgress, signal, saveJpeg);
    });
  };

  const openPhotos = () => {
    if (!ocrAvailable()) {
      setError(OCR_UNAVAILABLE);
      return;
    }
    setPages([]);
    setError(null);
    setStep('photos');
  };

  const addPages = (res: ImagePicker.ImagePickerResult) => {
    if (res.canceled || !res.assets?.length) return;
    const uris = res.assets.map((a) => a.uri);
    setPages((p) => [...p, ...uris].slice(0, MAX_PAGES));
    setError(pages.length + uris.length > MAX_PAGES ? `Up to ${MAX_PAGES} pages at once. Import the rest afterwards.` : null);
  };

  const takePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setError('Camera permission denied. Allow it in Android settings, or choose photos from the gallery.');
        return;
      }
      addPages(await ImagePicker.launchCameraAsync(PICKER_OPTIONS));
    } catch {
      setError('Could not open the camera.');
    }
  };

  const chooseFromGallery = async () => {
    try {
      addPages(
        await ImagePicker.launchImageLibraryAsync({
          ...PICKER_OPTIONS,
          allowsMultipleSelection: true,
          selectionLimit: Math.max(1, MAX_PAGES - pages.length),
          orderedSelection: true,
        }),
      );
    } catch {
      setError('Could not open the gallery.');
    }
  };

  const readPages = () => {
    const uris = pages;
    const allowCloud = settings.ocrMode === 'auto' && online;
    void runImport((onProgress, signal) => importImages(uris, onProgress, signal, { allowCloud }), 'photos');
  };

  const pasteFromClipboard = async () => {
    try {
      const clip = await Clipboard.getStringAsync();
      if (clip.trim()) setText((t) => (t.trim() ? `${t}\n${clip}` : clip));
      else ui.toast('Clipboard is empty');
    } catch {
      ui.toast('Could not read the clipboard');
    }
  };

  const update = (key: string, patch: Partial<DraftStop>) =>
    setDrafts((ds) =>
      ds.map((d) =>
        d.key === key
          ? {
              ...d,
              ...patch,
              ...('address' in patch ? { confidence: undefined, checkAddress: undefined } : {}),
              ...('parcels' in patch ? { zeroParcels: undefined } : {}),
            }
          : d,
      ),
    );

  const locate = async () => {
    setGps({ state: 'busy' });
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setGps({ state: 'error', msg: 'Location permission denied.' });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setGps({ state: 'ok', lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch {
      setGps({ state: 'error', msg: 'Could not get location.' });
    }
  };

  const toStart = () => {
    const { stops, merged } = mergeDuplicates(drafts.filter((d) => d.address.trim()));
    if (stops.length === 0) {
      setError('Add at least one address.');
      return;
    }
    setDrafts(stops);
    if (merged) setInfo(`${merged} duplicate address${merged === 1 ? '' : 'es'} merged.`);
    setError(null);
    setStep('start');
    if (gps.state === 'idle') void locate();
  };

  const start = async () => {
    setStep('working');
    const controller = new AbortController();
    abortRef.current = controller;
    let startPoint: StartPoint =
      startMode === 'gps' && gps.state === 'ok'
        ? { label: 'My current location', lat: gps.lat, lng: gps.lng }
        : { label: typedStart.trim() || 'Start' };

    let located = drafts;
    if (useGeocoding && online) {
      const todo = drafts.filter((d) => !hasCoords(d));
      const needStart = startMode === 'typed' && !!typedStart.trim() && !hasCoords(startPoint);
      setGeoProgress({ done: 0, total: todo.length + (needStart ? 1 : 0) });
      if (needStart) {
        try {
          const co = await geocoder.geocode(typedStart, controller.signal);
          if (co) startPoint = { ...startPoint, ...co };
        } catch {
          /* fall through without start coords */
        }
        setGeoProgress((g) => ({ ...g, done: 1 }));
      }
      const offset = needStart ? 1 : 0;
      const coords = await geocodeAll(
        todo.map((d) => d.address),
        (done) => setGeoProgress((g) => ({ ...g, done: done + offset })),
        controller.signal,
      );
      const byKey = new Map(todo.map((d, i) => [d.key, coords[i]]));
      located = drafts.map((d) => {
        const co = byKey.get(d.key);
        return co ? { ...d, ...co } : d;
      });
    }

    const route = buildRoute(located, startPoint, sort);
    actions.startRoute(route);
    const unknown = route.stops.filter((x) => !hasCoords(x)).length;
    if (unknown === route.stops.length) ui.toast('No locations found. Kept your list order.');
    else if (unknown) ui.toast(`${unknown} address${unknown === 1 ? '' : 'es'} not found: placed at the end.`);
    else if (!hasCoords(startPoint) && sort === 'radial') ui.toast('Start point unknown. Kept your list order.');
    onDone();
  };

  const placeholder = c.text2;

  if (step === 'source') {
    return (
      <ScrollView contentContainerStyle={[s.screen, { paddingBottom: 48 }]} keyboardShouldPersistTaps="handled">
        <T style={s.h1} accessibilityRole="header">
          Import delivery list
        </T>
        {error && <Alert danger>{error}</Alert>}

        <SourceTile Icon={IconFile} title="File" hint="PDF, Word, Excel, CSV or TXT" onPress={pickFile} />
        <SourceTile
          Icon={IconImage}
          title="Photo or screenshot"
          hint={ocrAvailable() ? 'Camera or gallery, several pages at once' : 'Needs the full app build (coming soon)'}
          onPress={openPhotos}
          disabled={!ocrAvailable()}
        />

        <Card>
          <View style={s.row}>
            <IconPaste />
            <T style={s.label}>Paste text</T>
          </View>
          <TextInput
            style={[s.input, { minHeight: 160, textAlignVertical: 'top' }]}
            multiline
            value={text}
            onChangeText={setText}
            placeholder={'One stop per line, e.g.\n14 Baker St, London 3x\nHauptstr. 5, Berlin – Pakete: 2 (back door)'}
            placeholderTextColor={placeholder}
            accessibilityLabel="Paste delivery list"
            autoCorrect={false}
            autoCapitalize="none"
          />
          <Btn title="Paste from clipboard" Icon={IconPaste} block onPress={pasteFromClipboard} />
          <Btn title="Read list" variant="primary" block disabled={!text.trim()} onPress={() => accept(parseText(text))} />
        </Card>

        <SourceTile
          Icon={IconEdit}
          title="Type manually"
          hint="Enter stops one by one"
          onPress={() => {
            setDrafts([{ key: uid('d'), address: '', parcels: 1 }]);
            setInfo(null);
            setError(null);
            setStep('review');
          }}
        />
      </ScrollView>
    );
  }

  if (step === 'photos') {
    const full = pages.length >= MAX_PAGES;
    return (
      <ScrollView contentContainerStyle={[s.screen, { paddingBottom: 48 }]}>
        <T style={s.h1} accessibilityRole="header">
          Photos of your list
        </T>
        <T style={s.text2}>One photo per page. Lay the paper flat, in good light, and fill the frame.</T>
        {error && <Alert danger>{error}</Alert>}
        {pages.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {pages.map((uri, i) => (
              <View key={`${uri}-${i}`} style={{ alignItems: 'center' }}>
                <Image
                  source={{ uri }}
                  accessibilityLabel={`Page ${i + 1}`}
                  style={{ width: 88, height: 116, borderRadius: R_BTN, borderWidth: 1, borderColor: c.border }}
                />
                <View style={[s.row, { gap: 0 }]}>
                  <Text style={[s.caption, tabular]}>{i + 1}</Text>
                  <IconBtn Icon={IconX} label={`Remove page ${i + 1}`} onPress={() => setPages((p) => p.filter((_, j) => j !== i))} />
                </View>
              </View>
            ))}
          </View>
        )}
        <Btn title={pages.length ? 'Take another page' : 'Take photo'} Icon={IconCamera} block disabled={full} onPress={() => void takePhoto()} />
        <Btn title="Choose from gallery" Icon={IconImage} block disabled={full} onPress={() => void chooseFromGallery()} />
        <BtnRow kind="nav">
          <Btn
            title="Back"
            variant="ghost"
            onPress={() => {
              setError(null);
              setStep('source');
            }}
          />
          <Btn
            title={pages.length > 1 ? `Read ${pages.length} pages` : 'Read list'}
            variant="primary"
            size="lg"
            disabled={pages.length === 0}
            onPress={readPages}
          />
        </BtnRow>
      </ScrollView>
    );
  }

  if (step === 'reading') {
    return (
      <ScrollView contentContainerStyle={[s.screen, s.screenCenter]}>
        <View style={s.empty}>
          <T style={[s.h1, s.center]}>Reading your list</T>
          <T style={[s.h2, s.center]} tab accessibilityLiveRegion="polite">
            {reading.label}
          </T>
          {reading.pct === null ? <ActivityIndicator size="large" color={c.primary} /> : <ProgressBar value={reading.pct} max={100} color={c.primary} />}
          <Btn title="Cancel" block onPress={cancelReading} />
        </View>
      </ScrollView>
    );
  }

  if (step === 'review') {
    const parcels = drafts.reduce((n, d) => n + d.parcels, 0);
    const flagged = drafts.filter((d) => flagDraft(d)).length;
    return (
      <ScrollView contentContainerStyle={[s.screen, { paddingBottom: 48 }]} keyboardShouldPersistTaps="handled">
        <T style={s.h1} accessibilityRole="header">
          Check your stops
        </T>
        <T style={s.text2} tab>
          {drafts.length} stops · {parcels} parcels{flagged > 0 && ` · ${flagged} to check`}
        </T>
        {info && <Alert>{info}</Alert>}
        {error && <Alert danger>{error}</Alert>}
        {drafts.map((d, i) => {
          const flag = flagDraft(d);
          return (
            <View
              key={d.key}
              style={{
                gap: 8,
                padding: 12,
                borderRadius: R_CARD,
                borderWidth: flag ? 2 : 1,
                borderColor: flag ? c.warning : c.border,
                backgroundColor: flag ? c.warningBg : c.surface,
              }}
            >
              <View style={s.row}>
                <View style={[s.badge, s.badgeSmall]}>
                  <Text style={[s.badgeText, s.badgeSmallText, tabular]}>{i + 1}</Text>
                </View>
                <TextInput
                  style={[s.input, { flex: 1 }]}
                  value={d.address}
                  onChangeText={(v) => update(d.key, { address: v })}
                  accessibilityLabel={`Address of stop ${i + 1}`}
                  placeholder="Address"
                  placeholderTextColor={placeholder}
                  autoCorrect={false}
                />
              </View>
              {flag && (
                <View style={[s.row, { gap: 6 }]}>
                  <IconWarn size={20} color={c.warning} />
                  <Text style={{ flex: 1, color: c.warning, fontWeight: '600', fontSize: fs.caption }}>{FLAG_TEXT[flag]}</Text>
                </View>
              )}
              {d.note && <T style={[s.caption, s.text2]}>Note: {d.note}</T>}
              <View style={[s.row, { justifyContent: 'space-between' }]}>
                <View style={s.row} accessibilityLabel={`Parcels for stop ${i + 1}`}>
                  <StepperBtn
                    Icon={IconMinus}
                    label="One parcel less"
                    disabled={d.parcels <= 1}
                    onPress={() => update(d.key, { parcels: Math.max(1, d.parcels - 1) })}
                  />
                  <Text style={[s.text, { minWidth: 96, textAlign: 'center', fontWeight: '700' }, tabular]} accessibilityLiveRegion="polite">
                    {d.parcels} <Text style={s.caption}>parcel{d.parcels === 1 ? '' : 's'}</Text>
                  </Text>
                  <StepperBtn
                    Icon={IconPlus}
                    label="One parcel more"
                    disabled={d.parcels >= 99}
                    onPress={() => update(d.key, { parcels: Math.min(99, d.parcels + 1) })}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove stop ${i + 1}`}
                  onPress={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}
                  style={{ minWidth: 56, minHeight: 56, alignItems: 'center', justifyContent: 'center' }}
                >
                  <IconTrash color={c.danger} />
                </Pressable>
              </View>
            </View>
          );
        })}
        <Btn title="Add stop" Icon={IconPlus} block onPress={() => setDrafts((ds) => [...ds, { key: uid('d'), address: '', parcels: 1 }])} />
        <BtnRow kind="nav">
          <Btn title="Back" variant="ghost" onPress={() => setStep('source')} />
          <Btn title="Continue" variant="primary" size="lg" onPress={toStart} />
        </BtnRow>
      </ScrollView>
    );
  }

  if (step === 'start') {
    return (
      <ScrollView contentContainerStyle={[s.screen, { paddingBottom: 48 }]} keyboardShouldPersistTaps="handled">
        <T style={s.h1} accessibilityRole="header">
          Where do you start?
        </T>
        <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Start point">
          <RadioCard on={startMode === 'gps'} onPress={() => setStartMode('gps')}>
            <View style={s.row}>
              <IconPin />
              <Text style={s.label}>My current location</Text>
            </View>
            <Text style={[s.caption, s.text2]}>
              {gps.state === 'busy' && 'Finding you…'}
              {gps.state === 'ok' && '✓ Location found'}
              {gps.state === 'error' && `✕ ${gps.msg}`}
              {gps.state === 'idle' && 'Uses GPS'}
            </Text>
          </RadioCard>
          {startMode === 'gps' && gps.state === 'error' && <Btn title="Try again" block onPress={() => void locate()} />}
          <RadioCard on={startMode === 'typed'} onPress={() => setStartMode('typed')}>
            <Text style={s.label}>Type an address</Text>
          </RadioCard>
          {startMode === 'typed' && (
            <TextInput
              style={s.input}
              value={typedStart}
              onChangeText={setTypedStart}
              placeholder="e.g. Depot, 1 Main St"
              placeholderTextColor={placeholder}
              accessibilityLabel="Start address"
              autoFocus
            />
          )}
        </View>

        <T style={s.h2}>Sort stops</T>
        <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Sort order">
          <RadioCard on={sort === 'chain'} onPress={() => setSort('chain')}>
            <Text style={s.label}>Shortest chain (nearest next)</Text>
            <Text style={[s.caption, s.text2]}>Always go to the closest open stop</Text>
          </RadioCard>
          <RadioCard on={sort === 'radial'} onPress={() => setSort('radial')}>
            <Text style={s.label}>Straight distance from start</Text>
            <Text style={[s.caption, s.text2]}>Closest to start first</Text>
          </RadioCard>
        </View>

        <Card style={[s.rowBetween, { flexWrap: 'nowrap' }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Find addresses on the map</Text>
            <Text style={[s.caption, s.text2]}>
              {online ? 'Uses OpenStreetMap, about 1 second per address' : 'Offline: list order will be kept'}
            </Text>
          </View>
          <Switch
            value={useGeocoding && online}
            disabled={!online}
            onValueChange={setUseGeocoding}
            trackColor={{ false: c.track, true: c.primary }}
            thumbColor={useGeocoding && online ? c.onPrimary : c.text2}
          />
        </Card>

        <BtnRow kind="nav">
          <Btn title="Back" variant="ghost" onPress={() => setStep('review')} />
          <Btn title="Start route" variant="primary" size="lg" disabled={startMode === 'gps' && gps.state === 'busy'} onPress={() => void start()} />
        </BtnRow>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={[s.screen, s.screenCenter]}>
      <View style={s.empty}>
        <T style={[s.h1, s.center]}>Finding addresses…</T>
        <T style={[s.h2, s.center]} tab accessibilityLiveRegion="polite">
          {geoProgress.done} / {geoProgress.total}
        </T>
        <ProgressBar value={geoProgress.done} max={geoProgress.total} color={c.primary} />
        <Btn title="Skip (keep list order for the rest)" block onPress={() => abortRef.current?.abort()} />
      </View>
    </ScrollView>
  );
}
