import type { Stop } from '../types';
import { IconCheck, IconMinus, IconX } from './Icons';

const STATUS_TEXT: Record<Stop['status'], string> = {
  todo: 'not delivered',
  partial: 'partly delivered',
  delivered: 'delivered',
  failed: 'not done',
};

export function stopAriaLabel(stop: Stop): string {
  const n = stop.parcels.length;
  const done = stop.parcels.filter((p) => p.status === 'delivered').length;
  const status = stop.status === 'partial' ? `${done} of ${n} delivered` : STATUS_TEXT[stop.status];
  const reason = stop.status === 'failed' && stop.failReason ? `, ${stop.failReason}` : '';
  return `Stop ${stop.order}, ${stop.address}, ${n} parcel${n === 1 ? '' : 's'}, ${status}${reason}`;
}

export function StopCheckbox({ stop, onToggle }: { stop: Stop; onToggle: () => void }) {
  const handled = stop.status === 'delivered' || stop.status === 'failed';
  return (
    <button
      type="button"
      className={`check check--${stop.status}`}
      role="checkbox"
      aria-checked={stop.status === 'delivered' ? 'true' : stop.status === 'partial' ? 'mixed' : 'false'}
      aria-label={`${stopAriaLabel(stop)}. ${handled ? 'Tap to undo' : 'Tap to mark delivered'}`}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      <span className="check__box">
        {stop.status === 'delivered' && <IconCheck size={26} />}
        {stop.status === 'partial' && <IconMinus size={26} />}
        {stop.status === 'failed' && <IconX size={24} />}
      </span>
    </button>
  );
}

export function ParcelCheckbox({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`check check--small ${checked ? 'check--delivered' : 'check--todo'}`}
      role="checkbox"
      aria-checked={checked}
      aria-label={`${label}, ${checked ? 'delivered' : 'not delivered'}`}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      <span className="check__box">{checked && <IconCheck size={22} />}</span>
    </button>
  );
}
