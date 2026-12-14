import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { ParcelCheckbox, stopAriaLabel } from '../components/StopCheckbox';
import { IconCheck, IconCopy, IconNav, IconPhone, IconX } from '../components/Icons';
import { formatKm, legDistances } from '../lib/geo';

export function StopDetail({ stopId }: { stopId: string }) {
  const { route } = useAppState();
  const ui = useUi();
  const idx = route?.stops.findIndex((s) => s.id === stopId) ?? -1;
  const stop = idx >= 0 ? route!.stops[idx] : undefined;
  if (!route || !stop) return <p className="pad text-2">This stop no longer exists.</p>;

  const km = legDistances(route.stops, route.startPoint)[idx];
  const done = stop.parcels.filter((p) => p.status === 'delivered').length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(stop.address);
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
    <div className="screen">
      <div className="detail-head">
        <span className="badge tabular">{stop.order}</span>
        <StatusPill status={stop.status} reason={stop.failReason} done={done} total={stop.parcels.length} />
      </div>
      <h1 className="address-xl" aria-label={stopAriaLabel(stop)}>
        {stop.address}
      </h1>
      <p className="text-2 tabular">{formatKm(km)}</p>
      <div className="btn-row">
        <button type="button" className="btn btn--secondary" onClick={copy}>
          <IconCopy /> Copy address
        </button>
        {stop.phone && (
          <a className="btn btn--secondary" href={`tel:${stop.phone}`}>
            <IconPhone /> Call
          </a>
        )}
      </div>
      {stop.note && (
        <div className="card">
          <span className="caption-strong">NOTE</span>
          <p className="note">{stop.note}</p>
        </div>
      )}

      <section className="card" aria-label="Parcels">
        <span className="caption-strong tabular">
          PARCELS · {done} of {stop.parcels.length} delivered
        </span>
        <ul className="parcel-list parcel-list--flat">
          {stop.parcels.map((p) => (
            <li key={p.id} className="parcel-item">
              <ParcelCheckbox
                checked={p.status === 'delivered'}
                label={p.label}
                onToggle={() => actions.toggleParcel(stop.id, p.id)}
              />
              <span>{p.label}</span>
              {p.deliveredAt && (
                <span className="text-2 caption tabular">
                  {new Date(p.deliveredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <button type="button" className="btn btn--primary btn--xl btn--block" onClick={() => ui.navigate(stop)}>
        <IconNav /> Navigate
      </button>
      <div className="btn-row btn-row--actions">
        <button type="button" className="btn btn--success btn--lg" onClick={deliver} disabled={stop.status === 'delivered'}>
          <IconCheck /> Delivered
        </button>
        <button type="button" className="btn btn--danger-outline btn--lg" onClick={() => ui.openFail(stop.id)}>
          <IconX /> Not done
        </button>
      </div>
    </div>
  );
}

function StatusPill({ status, reason, done, total }: { status: string; reason?: string; done: number; total: number }) {
  if (status === 'delivered')
    return (
      <span className="chip chip--success">
        <IconCheck size={18} /> Delivered
      </span>
    );
  if (status === 'failed')
    return (
      <span className="chip chip--danger">
        <IconX size={18} /> Not done · {reason}
      </span>
    );
  if (status === 'partial')
    return (
      <span className="chip chip--warning tabular">
        {done} of {total} delivered
      </span>
    );
  return <span className="chip">To do</span>;
}
