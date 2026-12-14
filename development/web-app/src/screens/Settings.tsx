import type { ReactNode } from 'react';
import { actions, useAppState } from '../state/store';
import { useUi } from '../ui';
import { historyToCsv, downloadText } from '../lib/exportCsv';
import { useCloudAvailable, wakeLockSupported } from '../hooks';
import { engines } from '../lib/ocr';
import type { MapsApp, OcrMode, Settings as S, TextSize, Theme } from '../types';

function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="setting">
      <legend className="label">{label}</legend>
      <div className="segmented segmented--wrap" role="radiogroup">
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({ label, hint, checked, onChange, disabled }: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`toggle-row ${disabled ? 'is-disabled' : ''}`}>
      <span>
        <span className="label">{label}</span>
        {hint && <span className="text-2 caption block">{hint}</span>}
      </span>
      <input type="checkbox" className="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Settings() {
  const { settings, history, route } = useAppState();
  const ui = useUi();
  const set = (patch: Partial<S>) => actions.updateSettings(patch);
  const cloud = useCloudAvailable(engines.cloud.status);

  return (
    <div className="screen">
      <h1 className="h1">Settings</h1>
      <p className="chips">
        <span className="chip chip--warning">Test version — data is cleared when you close the app</span>
      </p>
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
      <Choice<MapsApp>
        label="Maps app"
        value={settings.mapsApp}
        onChange={(mapsApp) => set({ mapsApp })}
        options={[
          { value: 'ask', label: 'Ask each time' },
          { value: 'google', label: 'Google Maps' },
          { value: 'apple', label: 'Apple Maps' },
          { value: 'waze', label: 'Waze' },
        ]}
      />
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
      <Choice<OcrMode>
        label="Handwriting reading"
        value={settings.ocrMode}
        onChange={(ocrMode) => set({ ocrMode })}
        options={[
          { value: 'auto', label: 'Auto (cloud when available)' },
          { value: 'device', label: 'On this phone only' },
        ]}
      />
      <p className="text-2 caption">
        {cloud === false
          ? 'Cloud reading not available on this version. Lists are read on this phone.'
          : 'Auto sends list photos to our secure reading service (EU) and deletes them after reading.'}
      </p>
      <div className="card card--list">
        <Toggle
          label="Left-handed"
          hint="Checkboxes and main buttons on the left"
          checked={settings.leftHanded}
          onChange={(leftHanded) => set({ leftHanded })}
        />
        <Toggle
          label="Keep screen on"
          hint={wakeLockSupported ? 'While the app is open' : 'Not supported on this browser'}
          checked={settings.keepAwake && wakeLockSupported}
          disabled={!wakeLockSupported}
          onChange={(keepAwake) => set({ keepAwake })}
        />
      </div>

      <h2 className="h2">Data</h2>
      <button
        type="button"
        className="btn btn--secondary btn--block"
        disabled={history.length === 0}
        onClick={() => downloadText(`delivery-history-${new Date().toISOString().slice(0, 10)}.csv`, historyToCsv(history))}
      >
        Export history (CSV)
      </button>
      <button
        type="button"
        className="btn btn--danger-outline btn--block"
        disabled={!route}
        onClick={() => {
          if (confirm('Clear the current route? Your delivery history stays.')) {
            actions.clearRoute();
            ui.toast('Route cleared');
          }
        }}
      >
        Clear route
      </button>
      <button
        type="button"
        className="btn btn--danger btn--block"
        onClick={() => {
          if (confirm('Delete ALL data on this phone: route, history and settings? This cannot be undone.')) {
            actions.deleteAll();
            ui.toast('All data deleted');
          }
        }}
      >
        Delete all data
      </button>
      <p className="text-2 caption">Delivery Route v1 · data is kept only in this tab and starts fresh on every open.</p>
    </div>
  );
}
