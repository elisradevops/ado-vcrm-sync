// Light or dark from the host (DEC-074). Inside ADO the SDK injects the host's
// theme as CSS variables and fires "themeApplied"; the background variable's
// brightness decides dark or light (V-003 confirms the variable names on the
// real server). Standalone follows the OS unless the user picks (DEC-031).
import { useEffect, useState } from 'react';

export type ThemeChoice = '' | 'light' | 'dark';

const HOST_BACKGROUND_VARS = ['--background-color', '--palette-neutral-0'];

function hostIsDark(): boolean | null {
  const style = getComputedStyle(document.documentElement);
  for (const v of HOST_BACKGROUND_VARS) {
    const raw = style.getPropertyValue(v).trim();
    const m = raw.match(/^(?:rgba?\()?\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/) ?? raw.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    if (!m) continue;
    const [r, g, b] = m.slice(1, 4).map((x) => (x.length === 2 && raw.startsWith('#') ? parseInt(x, 16) : Number(x)));
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5;
  }
  return null;
}

export function useTheme(isAdo: boolean, choice: ThemeChoice): void {
  const [hostDark, setHostDark] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isAdo) return;
    const update = () => setHostDark(hostIsDark());
    update();
    window.addEventListener('themeApplied', update);
    return () => window.removeEventListener('themeApplied', update);
  }, [isAdo]);
  useEffect(() => {
    const theme = isAdo ? (hostDark === null ? '' : hostDark ? 'dark' : 'light') : choice;
    if (theme) document.documentElement.setAttribute('data-theme', theme);
    else document.documentElement.removeAttribute('data-theme');
  }, [isAdo, hostDark, choice]);
}
