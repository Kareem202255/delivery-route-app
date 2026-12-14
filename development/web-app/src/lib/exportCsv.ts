import type { HistoryEvent } from '../types';

const esc = (v: string | number | undefined) => {
  const s = v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function historyToCsv(events: HistoryEvent[]): string {
  const header = ['time', 'type', 'status', 'route_id', 'stop_id', 'parcel_id', 'address', 'reason'];
  const rows = [...events]
    .sort((a, b) => a.at - b.at)
    .map((e) => [
      new Date(e.at).toISOString(),
      e.type,
      e.status,
      e.routeId,
      e.type === 'route' ? '' : e.stopId,
      e.type === 'parcel' ? e.parcelId : '',
      e.type === 'route' ? '' : e.address,
      e.type === 'stop' ? (e.reason ?? '') : '',
    ]);
  return [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
}

export function downloadText(filename: string, text: string, mime = 'text/csv') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
