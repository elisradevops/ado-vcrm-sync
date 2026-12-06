import { useEffect, useState } from 'react';

export type ThemeChoice = '' | 'light' | 'dark';

/** Follows the OS unless the prototype bar picks a theme (DEC-031); returns whether dark applies. */
export function useTheme(choice: ThemeChoice): boolean {
  const query = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  const [osDark, setOsDark] = useState(query?.matches ?? false);
  useEffect(() => {
    if (!query) return;
    const on = (e: MediaQueryListEvent) => setOsDark(e.matches);
    query.addEventListener('change', on);
    return () => query.removeEventListener('change', on);
  }, [query]);
  useEffect(() => {
    if (choice) document.documentElement.setAttribute('data-theme', choice);
    else document.documentElement.removeAttribute('data-theme');
  }, [choice]);
  return choice ? choice === 'dark' : osDark;
}
