import { useMemo, useState } from 'react';
import { useAppState } from '../state/store';
import { computeStats, hasAnyHistory, type Period } from '../lib/stats';

const PERIODS: { id: Period; label: string; prev: string }[] = [
  { id: 'today', label: 'Today', prev: 'yesterday' },
  { id: 'week', label: 'This week', prev: 'last week' },
  { id: 'month', label: 'This month', prev: 'last month' },
];

export function Stats() {
  const { history } = useAppState();
  const [period, setPeriod] = useState<Period>('today');
  const stats = useMemo(() => computeStats(history, period, Date.now()), [history, period]);
  const meta = PERIODS.find((p) => p.id === period)!;

  if (!hasAnyHistory(history)) {
    return (
      <div className="screen screen--center">
        <div className="empty">
          <h1 className="h1">Stats</h1>
          <p className="text-2">No deliveries yet. Your stats appear after your first route.</p>
        </div>
      </div>
    );
  }

  const max = Math.max(1, ...stats.bars.map((b) => b.value));
  const labelEvery = period === 'today' ? 3 : period === 'month' ? 5 : 1;
  const change = stats.changePct;

  return (
    <div className="screen">
      <h1 className="h1">Stats</h1>
      <div className="segmented" role="tablist">
        {PERIODS.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={period === p.id} onClick={() => setPeriod(p.id)}>
            {p.label}
          </button>
        ))}
      </div>

      <div className="tiles">
        <div className="tile">
          <span className="tile__value tabular">{stats.parcelsDelivered}</span>
          <span className="tile__label">parcels delivered</span>
        </div>
        <div className="tile">
          <span className="tile__value tabular">{stats.stopsCompleted}</span>
          <span className="tile__label">stops completed</span>
        </div>
        <div
          className="tile"
          aria-label={
            stats.successPct === null
              ? 'Stops delivered: no finished stops yet'
              : `${stats.successPct}% stops delivered: ${stats.stopsCompleted} of ${stats.stopsCompleted + stats.stopsFailed} finished stops`
          }
        >
          <span className="tile__value tabular">{stats.successPct === null ? '—' : `${stats.successPct}%`}</span>
          <span className="tile__label">stops delivered</span>
        </div>
        <div className={`tile ${change !== null && change < 0 ? 'tile--danger' : change ? 'tile--success' : ''}`}>
          <span className="tile__value tabular">
            {change === null ? '—' : `${change > 0 ? '▲ +' : change < 0 ? '▼ ' : ''}${change}%`}
          </span>
          <span className="tile__label">
            vs {meta.prev} ({stats.prevParcelsDelivered})
          </span>
        </div>
      </div>

      <section className="card" aria-label="Parcels delivered chart">
        <span className="caption-strong">
          PARCELS {period === 'today' ? 'PER HOUR' : 'PER DAY'}
        </span>
        <div className="chart" role="img" aria-label={stats.bars.map((b) => `${b.label}: ${b.value}`).join(', ')}>
          {stats.bars.map((b, i) => (
            <div key={b.label} className="chart__col">
              <div className="chart__barwrap">
                {b.value > 0 && <span className="chart__val tabular">{b.value}</span>}
                <div className="chart__bar" style={{ height: `${(b.value / max) * 100}%` }} />
              </div>
              <span className="chart__label tabular">{i % labelEvery === 0 ? b.label : ''}</span>
            </div>
          ))}
        </div>
      </section>

      {stats.bestDay && period !== 'today' && (
        <div className="card row-between">
          <span className="label">Best day</span>
          <span className="tabular">
            {stats.bestDay.label} · {stats.bestDay.value} parcels
          </span>
        </div>
      )}

      <section className="card" aria-label="Not done reasons">
        <span className="caption-strong">NOT DONE REASONS</span>
        {stats.reasons.length === 0 ? (
          <p className="text-2">No failed stops in this period.</p>
        ) : (
          <ul className="reasons">
            {stats.reasons.map((r) => (
              <li key={r.reason}>
                <span>{r.reason}</span>
                <span className="reasons__bar" style={{ width: `${(r.count / stats.stopsFailed) * 100}%` }} />
                <span className="tabular">{r.count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
