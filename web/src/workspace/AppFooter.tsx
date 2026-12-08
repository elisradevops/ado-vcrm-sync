// The build in use, at the bottom of every page (owner, 2026-12-08, G-046): version, build and date, so a report or a
// screenshot names the build it came from. The build ID is selectable, for support.
import { APP_INFO } from '../appInfo';

export function AppFooter() {
  return (
    <footer className="appfoot" aria-label="Version">
      VCRM Sync {APP_INFO.version} · build <span className="mono">{APP_INFO.commit}</span>
      {APP_INFO.buildDate && <> · {APP_INFO.buildDate}</>}
    </footer>
  );
}
