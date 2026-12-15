export interface LatLng {
  lat: number;
  lng: number;
}

export interface StartPoint {
  label: string;
  lat?: number;
  lng?: number;
}

export type ParcelStatus = 'todo' | 'delivered';
export type StopStatus = 'todo' | 'partial' | 'delivered' | 'failed';

export interface Parcel {
  id: string;
  label: string;
  status: ParcelStatus;
  deliveredAt?: number;
}

export interface Stop {
  id: string;
  order: number;
  address: string;
  lat?: number;
  lng?: number;
  note?: string;
  phone?: string;
  parcels: Parcel[];
  status: StopStatus;
  failReason?: FailReason;
  updatedAt: number;
}

export interface Route {
  id: string;
  createdAt: number;
  startPoint: StartPoint;
  stops: Stop[];
  finishedAt?: number;
}

export const FAIL_REASONS = [
  'Not home',
  'No safe place',
  'Refused',
  'Wrong address',
  'Access problem',
  'Other',
] as const;
export type FailReason = (typeof FAIL_REASONS)[number];

export type HistoryEvent =
  | {
      id: string;
      at: number;
      type: 'parcel';
      routeId: string;
      stopId: string;
      parcelId: string;
      address: string;
      status: ParcelStatus;
    }
  | {
      id: string;
      at: number;
      type: 'stop';
      routeId: string;
      stopId: string;
      address: string;
      status: StopStatus;
      reason?: FailReason;
    }
  | {
      id: string;
      at: number;
      type: 'route';
      routeId: string;
      status: 'started' | 'finished';
    };

export type Theme = 'auto' | 'day' | 'night';
export type TextSize = 'large' | 'xl';
export type MapsApp = 'ask' | 'google' | 'apple' | 'waze';
export type SortMode = 'chain' | 'radial';
/** `auto`: cloud handwriting reading when the build has an OCR server and the phone is online; `device`: always on the phone. */
export type OcrMode = 'auto' | 'device';

export interface Settings {
  theme: Theme;
  textSize: TextSize;
  mapsApp: MapsApp;
  leftHanded: boolean;
  undoSeconds: 5 | 8 | 15;
  keepAwake: boolean;
  ocrMode: OcrMode;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto',
  textSize: 'large',
  mapsApp: 'ask',
  leftHanded: false,
  undoSeconds: 8,
  keepAwake: false,
  ocrMode: 'auto',
};

/** A stop as it comes out of import parsing, before it becomes part of a route. */
export interface DraftStop {
  key: string;
  address: string;
  parcels: number;
  note?: string;
  phone?: string;
  lat?: number;
  lng?: number;
  /** OCR confidence 0–100 of the source line; absent for typed/pasted/file text and after the driver edits it. */
  confidence?: number;
  /** Lines below this confidence are flagged; depends on the OCR engine. Defaults to `LOW_CONFIDENCE`. */
  confidenceFloor?: number;
  /** The source said 0 parcels; `parcels` was set to 1 and stays flagged until the driver changes the count. */
  zeroParcels?: boolean;
  /** Kept only because it has word(s) + a house number (e.g. lowercase chat text); flagged until the driver edits it. */
  checkAddress?: boolean;
}
