import { useEffect, useRef, useState } from 'react';
import type { DraftStop, SortMode, StartPoint } from '../types';
import { flagDraft, FLAG_TEXT, mergeDuplicates, parseText } from '../lib/parse';
import { importFile, importImages, ImportError, type ImportProgress, type ImportResult, type OcrOptions } from '../lib/importers';
import { isAbortError } from '../lib/ocr/types';
import { CLOUD_UNAVAILABLE, type EngineInfo } from '../lib/ocr/engine';
import { geocodeAll, geocoder } from '../lib/geocode';
import { hasCoords } from '../lib/geo';
import { buildRoute } from '../lib/routeOps';
import { uid } from '../lib/id';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { useOnline } from '../hooks';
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
} from '../components/Icons';

type Step = 'source' | 'photos' | 'reading' | 'review' | 'start' | 'working';

const FILE_ACCEPT = [
  '.pdf', '.docx', '.doc', '.xlsx', '.xls', '.ods', '.csv', '.txt', '.tsv',
  'application/pdf', 'text/csv', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel',
].join(',');

interface PhotoPage {
  id: string;
  blob: Blob;
  url: string;
}

export function Import({ onDone, initialFile, initialText }: { onDone: () => void; initialFile?: File; initialText?: string }) {
  const ui = useUi();
  const online = useOnline();
  const { settings } = useAppState();
  const ocrOpts: OcrOptions = { mode: settings.ocrMode, online };
  const [engine, setEngine] = useState<EngineInfo | undefined>();
  const [step, setStep] = useState<Step>('source');
  const [text, setText] = useState(initialText ?? '');
  const [drafts, setDrafts] = useState<DraftStop[]>([]);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const [pages, setPages] = useState<PhotoPage[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [viewing, setViewing] = useState(false);
  const [reading, setReading] = useState<ImportProgress>({ label: '', pct: null });
  const readAbort = useRef<AbortController | null>(null);
  const backFromReading = useRef<Step>('source');
  const objectUrls = useRef<string[]>([]);

  const objectUrl = (b: Blob) => {
    const u = URL.createObjectURL(b);
    objectUrls.current.push(u);
    return u;
  };
  useEffect(
    () => () => {
      readAbort.current?.abort();
      objectUrls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  const [startMode, setStartMode] = useState<'gps' | 'typed'>('gps');
  const [gps, setGps] = useState<{ state: 'idle' | 'busy' | 'ok' | 'error'; lat?: number; lng?: number; msg?: string }>({
    state: 'idle',
  });
  const [typedStart, setTypedStart] = useState('');
  const [sort, setSort] = useState<SortMode>('chain');
  const [useGeocoding, setUseGeocoding] = useState(true);
  const [geoProgress, setGeoProgress] = useState({ done: 0, total: 0 });
  const abortRef = useRef<AbortController | null>(null);

  const accept = (parsed: DraftStop[], sourceBlobs: Blob[] = [], readWith?: EngineInfo): boolean => {
    if (parsed.length === 0) {
      setError('No addresses found. Put one stop per line, or use a sheet with an "address" column.');
      return false;
    }
    const { stops, merged } = mergeDuplicates(parsed);
    const unclear = stops.filter((d) => flagDraft(d) === 'unclear').length;
    setDrafts(stops);
    setSources(sourceBlobs.map((b) => pages.find((p) => p.blob === b)?.url ?? objectUrl(b)));
    setEngine(readWith);
    setInfo(
      [
        readWith?.fellBack && CLOUD_UNAVAILABLE,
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

  /** Runs an import with the reading screen (progress + Cancel); returns to `back` on cancel or error. */
  const runImport = async (back: Step, job: (onProgress: (p: ImportProgress) => void, signal: AbortSignal) => Promise<ImportResult>) => {
    readAbort.current?.abort();
    const controller = new AbortController();
    readAbort.current = controller;
    backFromReading.current = back;
    setError(null);
    setReading({ label: 'Opening…', pct: null });
    setStep('reading');
    try {
      const result = await job(setReading, controller.signal);
      if (controller.signal.aborted) return;
      if (!accept(result.drafts, result.sources, result.engine)) setStep(back);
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
    setStep(backFromReading.current);
  };

  const onFile = (file?: File) => {
    if (file) void runImport('source', (onProgress, signal) => importFile(file, ocrOpts, onProgress, signal));
  };

  const initialHandled = useRef(false);
  useEffect(() => {
    if (initialFile && !initialHandled.current) {
      initialHandled.current = true;
      onFile(initialFile);
    }
  }, [initialFile]);

  const addPhotos = (files: FileList | null) => {
    const imgs = Array.from(files ?? []).filter((f) => f.type.startsWith('image/') || f.type === '');
    if (imgs.length === 0) return;
    setPages((ps) => [...ps, ...imgs.map((blob) => ({ id: uid('p'), blob, url: objectUrl(blob) }))]);
    setError(null);
    setStep('photos');
  };

  const readPhotos = () => {
    const blobs = pages.map((p) => p.blob);
    void runImport('photos', (onProgress, signal) => importImages(blobs, ocrOpts, onProgress, signal));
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

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setGps({ state: 'error', msg: 'Location is not available on this device.' });
      return;
    }
    setGps({ state: 'busy' });
    navigator.geolocation.getCurrentPosition(
      (pos) => setGps({ state: 'ok', lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => setGps({ state: 'error', msg: err.code === 1 ? 'Location permission denied.' : 'Could not get location.' }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  const toReview = () => {
    const { stops, merged } = mergeDuplicates(drafts.filter((d) => d.address.trim()));
    if (stops.length === 0) {
      setError('Add at least one address.');
      return;
    }
    setDrafts(stops);
    if (merged) setInfo(`${merged} duplicate address${merged === 1 ? '' : 'es'} merged.`);
    setError(null);
    setStep('start');
    if (gps.state === 'idle') locate();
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
      const needStart = startMode === 'typed' && typedStart.trim() && !hasCoords(startPoint);
      setGeoProgress({ done: 0, total: todo.length + (needStart ? 1 : 0) });
      if (needStart) {
        try {
          const c = await geocoder.geocode(typedStart, controller.signal);
          if (c) startPoint = { ...startPoint, ...c };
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
        const c = byKey.get(d.key);
        return c ? { ...d, ...c } : d;
      });
    }

    const route = buildRoute(located, startPoint, sort);
    actions.startRoute(route);
    const unknown = route.stops.filter((s) => !hasCoords(s)).length;
    if (unknown === route.stops.length) ui.toast('No locations found. Kept your list order.');
    else if (unknown) ui.toast(`${unknown} address${unknown === 1 ? '' : 'es'} not found: placed at the end.`);
    else if (!hasCoords(startPoint) && sort === 'radial') ui.toast('Start point unknown. Kept your list order.');
    onDone();
  };

  const photoInputs = (
    <>
      <input
        ref={cameraRef}
        type="file"
        hidden
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          addPhotos(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={galleryRef}
        type="file"
        hidden
        accept="image/*"
        multiple
        onChange={(e) => {
          addPhotos(e.target.files);
          e.target.value = '';
        }}
      />
    </>
  );

  if (step === 'source') {
    return (
      <div className="screen">
        <h1 className="h1">Import delivery list</h1>
        {error && <p className="alert alert--danger" role="alert">{error}</p>}

        <button type="button" className="source-tile" onClick={() => cameraRef.current?.click()}>
          <IconCamera size={32} />
          <span>
            <span className="label block">Take photo</span>
            <span className="text-2 caption">Printed list or handwritten note</span>
          </span>
        </button>
        <button type="button" className="source-tile" onClick={() => galleryRef.current?.click()}>
          <IconImage size={32} />
          <span>
            <span className="label block">Photo or screenshot</span>
            <span className="text-2 caption">From your gallery, several pages at once</span>
          </span>
        </button>
        <button type="button" className="source-tile" onClick={() => fileRef.current?.click()}>
          <IconFile size={32} />
          <span>
            <span className="label block">File</span>
            <span className="text-2 caption">PDF, Word, Excel, CSV or TXT</span>
          </span>
        </button>
        {photoInputs}
        <input
          ref={fileRef}
          type="file"
          hidden
          accept={FILE_ACCEPT}
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <section className="card">
          <span className="label row-icon">
            <IconPaste /> Paste text
          </span>
          <textarea
            className="input textarea"
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'One stop per line, e.g.\n14 Baker St, London 3x\nHauptstr. 5, Berlin – Pakete: 2 (back door)'}
            aria-label="Paste delivery list"
          />
          <button type="button" className="btn btn--primary btn--block" disabled={!text.trim()} onClick={() => accept(parseText(text))}>
            Read list
          </button>
        </section>

        <button
          type="button"
          className="source-tile"
          onClick={() => {
            setDrafts([{ key: uid('d'), address: '', parcels: 1 }]);
            setSources([]);
            setEngine(undefined);
            setInfo(null);
            setError(null);
            setStep('review');
          }}
        >
          <IconEdit size={32} />
          <span>
            <span className="label block">Type manually</span>
            <span className="text-2 caption">Enter stops one by one</span>
          </span>
        </button>
      </div>
    );
  }

  if (step === 'photos') {
    return (
      <div className="screen">
        <h1 className="h1">Photos of your list</h1>
        <p className="alert">Tip: Flat page, good light, whole list in frame. Neat block letters read best.</p>
        {error && <p className="alert alert--danger" role="alert">{error}</p>}
        <ul className="photo-pages">
          {pages.map((p, i) => (
            <li key={p.id} className="photo-page">
              <img src={p.url} alt={`Page ${i + 1} of your list`} />
              <span className="label tabular">Page {i + 1}</span>
              <button
                type="button"
                className="icon-btn icon-btn--danger"
                aria-label={`Remove page ${i + 1}`}
                onClick={() => {
                  const next = pages.filter((x) => x.id !== p.id);
                  setPages(next);
                  if (next.length === 0) setStep('source');
                }}
              >
                <IconTrash />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn--secondary btn--block" onClick={() => cameraRef.current?.click()}>
          <IconCamera /> Add another page
        </button>
        <button type="button" className="btn btn--ghost btn--block" onClick={() => galleryRef.current?.click()}>
          <IconImage /> Add from gallery
        </button>
        {photoInputs}
        <div className="btn-row btn-row--nav">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              setPages([]);
              setError(null);
              setStep('source');
            }}
          >
            Back
          </button>
          <button type="button" className="btn btn--primary btn--lg" disabled={pages.length === 0} onClick={readPhotos}>
            Read text
          </button>
        </div>
      </div>
    );
  }

  if (step === 'reading') {
    const preparing = reading.label.startsWith('Preparing text reader');
    return (
      <div className="screen screen--center">
        <div className="empty">
          <h1 className="h1">Reading your list</h1>
          <p className="h2 tabular" aria-live="polite">
            {reading.label}
          </p>
          <div
            className={`bar ${reading.pct === null ? 'bar--indeterminate' : ''}`}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={reading.pct ?? undefined}
            aria-label={reading.label}
          >
            <div className="bar__fill" style={reading.pct === null ? undefined : { width: `${reading.pct}%` }} />
          </div>
          {reading.notice && (
            <p className="alert" role="status">
              {reading.notice}
            </p>
          )}
          {preparing && (
            <p className="text-2 caption">The first time, the text reader downloads about 5 MB. After that it works offline.</p>
          )}
          <button type="button" className="btn btn--secondary btn--block" onClick={cancelReading}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (step === 'review') {
    const parcels = drafts.reduce((n, d) => n + d.parcels, 0);
    const flagged = drafts.filter((d) => flagDraft(d)).length;
    return (
      <div className="screen">
        <h1 className="h1">Check your stops</h1>
        <p className="text-2 tabular">
          {drafts.length} stops · {parcels} parcels{flagged > 0 && ` · ${flagged} to check`}
        </p>
        {engine && (
          <p className="text-2 caption">
            Read with: {engine.label}
            {engine.fellBack && ' (cloud unavailable)'}
          </p>
        )}
        {sources.length > 0 && (
          <button type="button" className="btn btn--secondary btn--block" onClick={() => setViewing(true)}>
            <IconImage /> View original{sources.length > 1 ? ` (${sources.length} pages)` : ''}
          </button>
        )}
        {viewing && (
          <div className="viewer" role="dialog" aria-modal="true" aria-label="Original list">
            <div className="viewer__bar">
              <span className="label">Original</span>
              <button type="button" className="btn btn--primary" onClick={() => setViewing(false)} autoFocus>
                Close
              </button>
            </div>
            <div className="viewer__pages">
              {sources.map((u, i) => (
                <img key={u} src={u} alt={`Original page ${i + 1}`} />
              ))}
            </div>
          </div>
        )}
        {info && <p className="alert">{info}</p>}
        {error && <p className="alert alert--danger" role="alert">{error}</p>}
        <ul className="review-list">
          {drafts.map((d, i) => {
            const flag = flagDraft(d);
            return (
              <li key={d.key} className={`review-item ${flag ? 'review-item--flag' : ''}`}>
                <div className="review-item__row">
                  <span className="badge badge--small tabular">{i + 1}</span>
                  <input
                    className="input"
                    value={d.address}
                    onChange={(e) => update(d.key, { address: e.target.value })}
                    aria-label={`Address of stop ${i + 1}`}
                    placeholder="Address"
                  />
                </div>
                {flag && (
                  <p className="flag-text">
                    <IconWarn size={20} /> {FLAG_TEXT[flag]}
                  </p>
                )}
                {d.note && <p className="text-2 caption">Note: {d.note}</p>}
                <div className="review-item__row review-item__controls">
                  <div className="stepper" role="group" aria-label={`Parcels for stop ${i + 1}`}>
                    <button
                      type="button"
                      className="stepper__btn"
                      aria-label="One parcel less"
                      disabled={d.parcels <= 1}
                      onClick={() => update(d.key, { parcels: Math.max(1, d.parcels - 1) })}
                    >
                      <IconMinus />
                    </button>
                    <span className="stepper__value tabular" aria-live="polite">
                      {d.parcels} <span className="caption">parcel{d.parcels === 1 ? '' : 's'}</span>
                    </span>
                    <button
                      type="button"
                      className="stepper__btn"
                      aria-label="One parcel more"
                      disabled={d.parcels >= 99}
                      onClick={() => update(d.key, { parcels: Math.min(99, d.parcels + 1) })}
                    >
                      <IconPlus />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    aria-label={`Remove stop ${i + 1}`}
                    onClick={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))}
                  >
                    <IconTrash />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className="btn btn--secondary btn--block"
          onClick={() => setDrafts((ds) => [...ds, { key: uid('d'), address: '', parcels: 1 }])}
        >
          <IconPlus /> Add stop
        </button>
        <div className="btn-row btn-row--nav">
          <button type="button" className="btn btn--ghost" onClick={() => setStep('source')}>
            Back
          </button>
          <button type="button" className="btn btn--primary btn--lg" onClick={toReview}>
            Continue
          </button>
        </div>
      </div>
    );
  }

  if (step === 'start') {
    return (
      <div className="screen">
        <h1 className="h1">Where do you start?</h1>
        <div className="radio-list" role="radiogroup" aria-label="Start point">
          <label className={`radio-card ${startMode === 'gps' ? 'is-on' : ''}`}>
            <input type="radio" name="start" checked={startMode === 'gps'} onChange={() => setStartMode('gps')} />
            <span>
              <span className="label block row-icon">
                <IconPin /> My current location
              </span>
              <span className="text-2 caption">
                {gps.state === 'busy' && 'Finding you…'}
                {gps.state === 'ok' && '✓ Location found'}
                {gps.state === 'error' && `✕ ${gps.msg}`}
                {gps.state === 'idle' && 'Uses GPS'}
              </span>
            </span>
          </label>
          {startMode === 'gps' && gps.state === 'error' && (
            <button type="button" className="btn btn--secondary btn--block" onClick={locate}>
              Try again
            </button>
          )}
          <label className={`radio-card ${startMode === 'typed' ? 'is-on' : ''}`}>
            <input type="radio" name="start" checked={startMode === 'typed'} onChange={() => setStartMode('typed')} />
            <span className="label">Type an address</span>
          </label>
          {startMode === 'typed' && (
            <input
              className="input"
              value={typedStart}
              onChange={(e) => setTypedStart(e.target.value)}
              placeholder="e.g. Depot, 1 Main St"
              aria-label="Start address"
              autoFocus
            />
          )}
        </div>

        <h2 className="h2">Sort stops</h2>
        <div className="radio-list" role="radiogroup" aria-label="Sort order">
          <label className={`radio-card ${sort === 'chain' ? 'is-on' : ''}`}>
            <input type="radio" name="sort" checked={sort === 'chain'} onChange={() => setSort('chain')} />
            <span>
              <span className="label block">Shortest chain (nearest next)</span>
              <span className="text-2 caption">Always go to the closest open stop</span>
            </span>
          </label>
          <label className={`radio-card ${sort === 'radial' ? 'is-on' : ''}`}>
            <input type="radio" name="sort" checked={sort === 'radial'} onChange={() => setSort('radial')} />
            <span>
              <span className="label block">Straight distance from start</span>
              <span className="text-2 caption">Closest to start first</span>
            </span>
          </label>
        </div>

        <label className="toggle-row card">
          <span>
            <span className="label">Find addresses on the map</span>
            <span className="text-2 caption block">
              {online ? 'Uses OpenStreetMap, about 1 second per address' : 'Offline: list order will be kept'}
            </span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={useGeocoding && online}
            disabled={!online}
            onChange={(e) => setUseGeocoding(e.target.checked)}
          />
        </label>

        <div className="btn-row btn-row--nav">
          <button type="button" className="btn btn--ghost" onClick={() => setStep('review')}>
            Back
          </button>
          <button
            type="button"
            className="btn btn--primary btn--lg"
            disabled={startMode === 'gps' && gps.state === 'busy'}
            onClick={start}
          >
            Start route
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen screen--center">
      <div className="empty">
        <h1 className="h1">Finding addresses…</h1>
        <p className="h2 tabular" aria-live="polite">
          {geoProgress.done} / {geoProgress.total}
        </p>
        <div className="bar">
          <div
            className="bar__fill"
            style={{ width: `${geoProgress.total ? (geoProgress.done / geoProgress.total) * 100 : 0}%` }}
          />
        </div>
        <button type="button" className="btn btn--secondary btn--block" onClick={() => abortRef.current?.abort()}>
          Skip (keep list order for the rest)
        </button>
      </div>
    </div>
  );
}
