import type { MapsApp } from '../types';
import { hasCoords } from './geo';

export type MapsTarget = { address: string; lat?: number; lng?: number };

export function mapsUrl(app: Exclude<MapsApp, 'ask'>, t: MapsTarget): string {
  const coords = hasCoords(t) ? `${t.lat},${t.lng}` : null;
  const q = encodeURIComponent(t.address);
  switch (app) {
    case 'google':
      return `https://www.google.com/maps/dir/?api=1&destination=${coords ?? q}&travelmode=driving`;
    case 'apple':
      return `maps://?daddr=${coords ?? q}&dirflg=d`;
    case 'waze':
      return coords ? `https://waze.com/ul?ll=${coords}&navigate=yes` : `https://waze.com/ul?q=${q}&navigate=yes`;
  }
}

/** App-specific deep link that skips the browser/chooser; null when only the https link exists. */
export function nativeMapsUrl(app: Exclude<MapsApp, 'ask'>, t: MapsTarget, os: string): string | null {
  const coords = hasCoords(t) ? `${t.lat},${t.lng}` : null;
  const q = encodeURIComponent(t.address);
  switch (app) {
    case 'google':
      return os === 'android' ? `google.navigation:q=${coords ?? q}&mode=d` : null;
    case 'apple':
      return os === 'ios' ? mapsUrl('apple', t) : null;
    case 'waze':
      return coords ? `waze://?ll=${coords}&navigate=yes` : `waze://?q=${q}&navigate=yes`;
  }
}

export const MAPS_LABEL: Record<Exclude<MapsApp, 'ask'>, string> = {
  google: 'Google Maps',
  apple: 'Apple Maps',
  waze: 'Waze',
};
