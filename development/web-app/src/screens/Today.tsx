import { useMemo } from 'react';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { computeProgress, nextStops } from '../lib/progress';
import { formatKm, legDistances } from '../lib/geo';
import { buildRoute } from '../lib/routeOps';
import { sampleDrafts, SAMPLE_START } from '../lib/sample';
import { ProgressBar } from '../components/ProgressBar';
import { IconBox, IconCheck, IconChevronRight, IconNav, IconX } from '../components/Icons';
import { RouteSummary } from './Progress';

export function ProgressCard({ onClick }: { onClick?: () => void }) {
  const { route } = useAppState();
  const p = computeProgress(route);
  return (
    <button type="button" className="card card--button progress-card" onClick={onClick} aria-label="Open progress">
      <div className="progress-card__top">
        <span className="h2 tabular">
          {p.parcelsDelivered} / {p.parcelsTotal} parcels
        </span>
        <IconChevronRight />
      </div>
      <ProgressBar value={p.parcelsDelivered} max={p.parcelsTotal} label="Parcels delivered" />
      <span className="text-2 tabular">
        {p.stopsDelivered} of {p.stopsTotal} stops
        {p.stopsFailed > 0 && ` · ${p.stopsFailed} failed`}
      </span>
    </button>
  );
}

export function Today() {
  const { route } = useAppState();
  const ui = useUi();
  const legs = useMemo(() => {
    const d = legDistances(route?.stops ?? [], route?.startPoint);
    return new Map(route?.stops.map((s, i) => [s.id, d[i]]));
  }, [route]);

  if (!route) {
    return (
      <div className="screen screen--center">
        <div className="empty">
          <IconBox size={64} />
          <h1 className="h1">No route yet</h1>
          <p className="text-2">Import your delivery list. A photo of a handwritten note works too.</p>
          <button type="button" className="btn btn--primary btn--xl btn--block" onClick={ui.openImport}>
            Import delivery list
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--block"
            onClick={() => actions.startRoute(buildRoute(sampleDrafts(), SAMPLE_START, 'chain'))}
          >
            Load sample route
          </button>
        </div>
      </div>
    );
  }

  const p = computeProgress(route);

  if (route.finishedAt) {
    return (
      <div className="screen">
        <h1 className="h1">Route finished</h1>
        <RouteSummary />
        <button type="button" className="btn btn--primary btn--xl btn--block" onClick={ui.openImport}>
          Import new list
        </button>
      </div>
    );
  }

  if (p.allHandled) {
    return (
      <div className="screen">
        <ProgressCard onClick={ui.openProgress} />
        <div className="card done-card">
          <span className="done-card__icon">
            <IconCheck size={40} />
          </span>
          <h1 className="h1">All {p.parcelsTotal} parcels handled</h1>
          <p className="text-2 tabular">
            {p.parcelsDelivered} delivered{p.stopsFailed > 0 && ` · ${p.stopsFailed} stops not done`}
          </p>
          <button
            type="button"
            className="btn btn--primary btn--xl btn--block"
            onClick={() => {
              actions.finishRoute();
              ui.openProgress();
            }}
          >
            Finish route
          </button>
        </div>
      </div>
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
    <div className="screen">
      <ProgressCard onClick={ui.openProgress} />

      <section className="card next-card" aria-label="Next stop">
        <div className="next-card__head">
          <span className="caption-strong">NEXT STOP</span>
          <span className="badge tabular" aria-label={`Stop ${next.order}`}>
            {next.order}
          </span>
        </div>
        <button type="button" className="next-card__address" onClick={() => ui.openStop(next.id)}>
          {next.address}
        </button>
        <div className="chips">
          <span className="chip tabular">
            <IconBox size={20} />
            {next.status === 'partial'
              ? `${remainingParcels} of ${next.parcels.length} parcels left`
              : `${next.parcels.length} parcel${next.parcels.length === 1 ? '' : 's'}`}
          </span>
          {dist !== undefined && dist !== null && <span className="chip tabular">{formatKm(dist)}</span>}
        </div>
        {next.note && <p className="note">{next.note}</p>}
      </section>

      <button type="button" className="btn btn--primary btn--xl btn--block" onClick={() => ui.navigate(next)}>
        <IconNav /> Navigate
      </button>
      <div className="btn-row btn-row--actions">
        <button type="button" className="btn btn--success btn--lg" onClick={deliver}>
          <IconCheck /> Delivered
        </button>
        <button type="button" className="btn btn--danger-outline btn--lg" onClick={() => ui.openFail(next.id)}>
          <IconX /> Not done
        </button>
      </div>

      {then && (
        <button type="button" className="then-row" onClick={() => ui.openStop(then.id)}>
          <span className="text-2">Then:</span>
          <span className="badge badge--small tabular">{then.order}</span>
          <span className="then-row__addr">{then.address}</span>
          <IconChevronRight />
        </button>
      )}
    </div>
  );
}
