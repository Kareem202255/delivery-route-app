import { createContext, useContext } from 'react';
import type { Stop } from './types';

export interface Ui {
  openStop: (id: string) => void;
  openProgress: () => void;
  openImport: () => void;
  openFail: (id: string) => void;
  navigate: (stop: Stop) => void;
  offerUndo: (message: string, before: Stop) => void;
  toast: (message: string) => void;
}

const noop = () => undefined;
export const UiContext = createContext<Ui>({
  openStop: noop,
  openProgress: noop,
  openImport: noop,
  openFail: noop,
  navigate: noop,
  offerUndo: noop,
  toast: noop,
});

export const useUi = () => useContext(UiContext);
