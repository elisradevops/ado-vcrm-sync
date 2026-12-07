// The interaction preview switch (see fx.tsx): `?fx=1` turns it on and is remembered; `?fx=0` turns it off.
const KEY = 'vcrm-sync:fx';

function readFx(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('fx');
    if (q === '1' || q === '0') localStorage.setItem(KEY, q);
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Whether the interaction preview is on, read once per page load. */
export const FX = readFx();
