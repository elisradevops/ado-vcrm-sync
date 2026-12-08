// Lets the header's Help button and the info marks open the guide, and remembers that the tour was seen.
import { createContext, useContext } from 'react';
import type { HelpScreen } from './topics';

export interface HelpControls {
  screen: HelpScreen;
  /** Opens the guide at a topic, or at the top (''); null closes it. */
  open: (topic: string | null) => void;
  isOpen: boolean;
}
export const HelpContext = createContext<HelpControls>({ screen: 'setup', open: () => undefined, isOpen: false });
export const useHelp = () => useContext(HelpContext);

const TOUR_KEY = 'vcrm-sync:tour-seen';
/** Whether the first-visit tour was seen (or skipped) in this browser. */
export function tourSeen(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === '1';
  } catch {
    return true; // no storage: never insist on a tour that would come back every time
  }
}
export function markTourSeen(): void {
  try {
    localStorage.setItem(TOUR_KEY, '1');
  } catch {
    // Storage is off: the tour may show again next time.
  }
}
