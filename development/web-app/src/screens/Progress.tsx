import { useMemo } from 'react';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { computeProgress, isHandled } from '../lib/progress';
import { formatKm, legDistances } from '../lib/geo';
import { ProgressBar } from '../components/ProgressBar';
import { StopRow } from './Stops';

function formatDuration(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

export function RouteSummary() {
  const { route } = useAppState();
  if (!route) return null;
  const p = computeProgress(route);
  const end = route.finishedAt ?? Date.now();
  const notDoneParcels = p.parcelsTotal - p.parcelsDelivered;
  return (
    <div className="summary">
      <div className="tiles">
        <div className="tile tile--success">
          <span className="tile__value tabular">{p.parcelsDelivered}</span>
          <span className="tile__label">parcels delivered</span>
        </div>
        <div className="tile tile--danger">
          <span className="tile__value tabular">{notDoneParcels}</span>
          <span className="tile__label">parcels not done</span>
        </div>
        <div className="tile">
          <span className="tile__value tabular">
            {p.stopsDelivered}/{p.stopsTotal}
          </span>
          <span className="tile__label">stops delivered</span>
        </div>
        <div className="tile">
          <span className="tile__value tile__value--sm tabular">{formatDuration(end - route.createdAt)}</span>
          <span className="tile__label">duration</span>
        </div>
      </div>
      {p.stopsFailed > 0 && (
        <button type="button" className="btn btn--secondary btn--block" onClick={() => actions.retryFailed()}>
          Retry {p.stopsFailed} not-done stop{p.stopsFailed === 1 ? '' : 's'}
        </button>
      )}
    </div>
  );
}

export function ProgressScreen() {
  const { route } = useAppState();
  const ui = useUi();
  const legs = useMemo(() => {
    const d = legDistances(route?.stops ?? [], route?.startPoint);
    return new Map(route?.stops.map((s, i) => [s.id, d[i]]));
  }, [route]);
  if (!route) return <p className="pad text-2">No route.</p>;

  const p = computeProgress(route);
  const remaining = route.stops.filter((s) => !isHandled(s));
  const done = route.stops.filter(isHandled);

  if (route.finishedAt) {
    return (
      <div className="screen">
        <h1 className="h1">Route summary</h1>
        <RouteSummary />
        <button type="button" className="btn btn--primary btn--xl btn--block" onClick={ui.openImport}>
          Import new list
        </button>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="display tabular">
        {p.parcelsDelivered} / {p.parcelsTotal}
        <span className="display__unit"> parcels</span>
      </div>
      <ProgressBar value={p.parcelsDelivered} max={p.parcelsTotal} label="Parcels delivered" />
      <div className="tiles">
        <div className="tile">
          <span className="tile__value tabular">
            {p.stopsDelivered}/{p.stopsTotal}
          </span>
          <span className="tile__label">stops</span>
        </div>
        <div className={`tile ${p.stopsFailed ? 'tile--danger' : ''}`}>
          <span className="tile__value tabular">{p.stopsFailed}</span>
          <span className="tile__label">failed</span>
        </div>
        <div className="tile">
          <span className="tile__value tile__value--sm tabular">{p.kmToGo === null ? '—' : formatKm(p.kmToGo)}</span>
          <span className="tile__label">{p.kmToGo === null ? 'km to go unknown' : 'to go (straight line)'}</span>
        </div>
      </div>

      <h2 className="h2">Remaining ({remaining.length})</h2>
      {remaining.length ? (
        <ul className="stop-list stop-list--card">
          {remaining.map((s) => (
            <StopRow key={s.id} stop={s} km={legs.get(s.id)} />
          ))}
        </ul>
      ) : (
        <p className="text-2">Nothing left.</p>
      )}
      <h2 className="h2">Done ({done.length})</h2>
      {done.length ? (
        <ul className="stop-list stop-list--card">
          {done.map((s) => (
            <StopRow key={s.id} stop={s} km={legs.get(s.id)} />
          ))}
        </ul>
      ) : (
        <p className="text-2">No stops done yet.</p>
      )}

      <button type="button" className="btn btn--primary btn--xl btn--block" onClick={() => actions.finishRoute()}>
        Finish route
      </button>
      {!p.allHandled && (
        <p className="text-2 caption">{p.stopsRemaining} stops are still open. They will count as not done.</p>
      )}
    </div>
  );
}
