import { createContext, useContext } from 'react';
import type { Stop } from './types';

export interface Ui {
  openStop(id: string): void;
  openProgress(): void;
  openImport(): void;
  openFail(stopId: string): void;
  navigate(stop: Stop): void;
  /** Show the undo snackbar for a change; `before` is restored on Undo. */
  offerUndo(message: string, before: Stop): void;
  toast(message: string): void;
}

export const UiContext = createContext<Ui | null>(null);

export function useUi(): Ui {
  const ui = useContext(UiContext);
  if (!ui) throw new Error('UiContext missing');
  return ui;
}
