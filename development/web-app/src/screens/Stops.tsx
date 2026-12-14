import { useMemo, useState } from 'react';
import type { Stop } from '../types';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { computeProgress, isHandled } from '../lib/progress';
import { formatKm, legDistances } from '../lib/geo';
import { ProgressBar } from '../components/ProgressBar';
import { ParcelCheckbox, StopCheckbox } from '../components/StopCheckbox';
import { IconChevronDown, IconX } from '../components/Icons';

export function useToggleStop() {
  const ui = useUi();
  return (stop: Stop) => {
    const res = actions.toggleStop(stop.id);
    if (res?.before && res.after?.status === 'delivered') {
      ui.offerUndo(`✓ ${stop.address} delivered`, res.before);
    }
  };
}

export function StopRow({ stop, km }: { stop: Stop; km: number | null | undefined }) {
  const ui = useUi();
  const toggle = useToggleStop();
  const [open, setOpen] = useState(false);
  const n = stop.parcels.length;
  const done = stop.parcels.filter((p) => p.status === 'delivered').length;

  return (
    <li className={`stop-row stop-row--${stop.status}`}>
      <div className="stop-row__main">
        <StopCheckbox stop={stop} onToggle={() => toggle(stop)} />
        <button type="button" className="stop-row__body" onClick={() => ui.openStop(stop.id)}>
          <span className="stop-row__title">
            <span className="badge badge--small tabular">{stop.order}</span>
            <span className="stop-row__addr">{stop.address}</span>
          </span>
          <span className="stop-row__meta tabular">
            {stop.status === 'partial' ? (
              <span className="chip chip--warning">
                {done} of {n}
              </span>
            ) : (
              <span>
                {n} parcel{n === 1 ? '' : 's'}
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span>{formatKm(km)}</span>
            {stop.status === 'failed' && (
              <span className="chip chip--danger">
                <IconX size={16} /> {stop.failReason ?? 'Not done'}
              </span>
            )}
            {stop.status === 'delivered' && <span className="chip chip--success">Delivered</span>}
          </span>
        </button>
        {n > 1 && (
          <button
            type="button"
            className={`icon-btn chevron ${open ? 'chevron--open' : ''}`}
            aria-expanded={open}
            aria-label={`${open ? 'Hide' : 'Show'} parcels for stop ${stop.order}`}
            onClick={() => setOpen((o) => !o)}
          >
            <IconChevronDown />
          </button>
        )}
      </div>
      {open && n > 1 && (
        <ul className="parcel-list">
          {stop.parcels.map((p) => (
            <li key={p.id} className="parcel-item">
              <ParcelCheckbox
                checked={p.status === 'delivered'}
                label={`${p.label} of stop ${stop.order}`}
                onToggle={() => actions.toggleParcel(stop.id, p.id)}
              />
              <span>{p.label}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function Stops() {
  const { route } = useAppState();
  const ui = useUi();
  const [tab, setTab] = useState<'remaining' | 'done'>('remaining');
  const legs = useMemo(() => {
    const d = legDistances(route?.stops ?? [], route?.startPoint);
    return new Map(route?.stops.map((s, i) => [s.id, d[i]]));
  }, [route]);

  if (!route) {
    return (
      <div className="screen screen--center">
        <div className="empty">
          <h1 className="h1">No stops</h1>
          <p className="text-2">Import a delivery list to see your stops here.</p>
          <button type="button" className="btn btn--primary btn--block" onClick={ui.openImport}>
            Import delivery list
          </button>
        </div>
      </div>
    );
  }

  const p = computeProgress(route);
  const remaining = route.stops.filter((s) => !isHandled(s));
  const done = route.stops.filter(isHandled);
  const list = tab === 'remaining' ? remaining : done;

  return (
    <div className="screen screen--flush">
      <div className="sticky-head">
        <button type="button" className="mini-progress" onClick={ui.openProgress} aria-label="Open progress">
          <span className="label tabular">
            {p.parcelsDelivered} / {p.parcelsTotal} parcels
          </span>
          <ProgressBar value={p.parcelsDelivered} max={p.parcelsTotal} label="Parcels delivered" />
        </button>
        <div className="segmented" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'remaining'} onClick={() => setTab('remaining')}>
            Remaining ({remaining.length})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'done'} onClick={() => setTab('done')}>
            Done ({done.length})
          </button>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="text-2 pad">{tab === 'remaining' ? 'Nothing left. Nice work!' : 'No stops done yet.'}</p>
      ) : (
        <ul className="stop-list">
          {list.map((s) => (
            <StopRow key={s.id} stop={s} km={legs.get(s.id)} />
          ))}
        </ul>
      )}
    </div>
  );
}
