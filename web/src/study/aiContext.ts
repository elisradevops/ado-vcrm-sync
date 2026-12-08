// Lets the header (rendered inside the workspace) show the AI in use and open AI settings.
import { createContext, useContext } from 'react';

export interface AiControls {
  /** Whether the relay has AI at all; the menu item and the AI button are hidden when not. */
  available: boolean;
  /** How AI stands for this user: set up and working (with the default model), not set up, a problem, or being checked. */
  state: 'checking' | 'none' | 'ok' | 'problem';
  model?: string;
  /** AI is reading a file's layout now. */
  reading: boolean;
  openSettings: () => void;
}

export const AiContext = createContext<AiControls>({ available: false, state: 'none', reading: false, openSettings: () => undefined });
export const useAiControls = () => useContext(AiContext);
