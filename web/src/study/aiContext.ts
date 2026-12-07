// Lets the header's account menu (rendered inside the workspace) open AI settings.
import { createContext, useContext } from 'react';

export interface AiControls {
  /** Whether the relay has AI at all; the menu item is hidden when not. */
  available: boolean;
  openSettings: () => void;
}

export const AiContext = createContext<AiControls>({ available: false, openSettings: () => undefined });
export const useAiControls = () => useContext(AiContext);
