import type { DraftStop, StartPoint } from '../types';
import { uid } from './id';

export const SAMPLE_START: StartPoint = { label: 'Depot, 1 Marylebone Rd, London', lat: 51.5226, lng: -0.1571 };

const SAMPLE: Omit<DraftStop, 'key'>[] = [
  { address: '14 Baker St, London W1U 3BW', parcels: 3, note: 'Leave with concierge', lat: 51.5163, lng: -0.1555 },
  { address: '221 Gloucester Pl, London NW1 6BU', parcels: 1, lat: 51.5246, lng: -0.1627 },
  { address: '40 Dorset St, London W1U 7NN', parcels: 2, note: 'Ring twice', phone: '+442071234567', lat: 51.5194, lng: -0.1565 },
  { address: '8 Paddington St, London W1U 5QH', parcels: 1, lat: 51.5212, lng: -0.1531 },
  { address: '95 Crawford St, London W1H 2HR', parcels: 4, note: 'Side door, blue gate', lat: 51.5189, lng: -0.1622 },
  { address: '3 Chiltern St, London W1U 7PG', parcels: 1, lat: 51.5195, lng: -0.1531 },
  { address: '60 Marylebone High St, London W1U 5HZ', parcels: 2, phone: '+442079876543', lat: 51.5204, lng: -0.1512 },
  { address: '27 York St, London W1H 1PY', parcels: 1, lat: 51.5179, lng: -0.1609 },
  { address: '112 Seymour Pl, London W1H 1NP', parcels: 2, note: 'Flat 4, buzz 4B', lat: 51.5182, lng: -0.1640 },
  { address: '5 Blandford St, London W1U 3DB', parcels: 1, lat: 51.5172, lng: -0.1545 },
];

export function sampleDrafts(): DraftStop[] {
  return SAMPLE.map((s) => ({ key: uid('d'), ...s }));
}
