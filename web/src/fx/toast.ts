// The toast hook of the interaction layer; the region itself is ToastProvider in fx.tsx.
import { createContext, useContext } from 'react';

export const ToastContext = createContext<(text: string) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);
