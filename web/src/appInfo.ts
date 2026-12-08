// Which build this is (G-046): set at build time by vite.config.ts, shown in the footer so a report can be matched to a
// build. Tests and tools without those values get the fallbacks.
declare const __APP_VERSION__: string | undefined;
declare const __APP_COMMIT__: string | undefined;
declare const __APP_BUILD_DATE__: string | undefined;

export interface AppInfo {
  version: string;
  commit: string;
  buildDate: string;
}

/** The values as built, with "dev" for a build that knows no commit. */
export function appInfo(raw: { version?: string; commit?: string; buildDate?: string }): AppInfo {
  return { version: raw.version?.trim() || '0.0.0', commit: raw.commit?.trim() || 'dev', buildDate: raw.buildDate?.trim() || '' };
}

/** "VCRM Sync 0.0.2 · build 16e2359 · 2026-12-08" */
export function appInfoLine(i: AppInfo): string {
  return [`VCRM Sync ${i.version}`, `build ${i.commit}`, i.buildDate].filter(Boolean).join(' · ');
}

export const APP_INFO = appInfo({
  version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : undefined,
  commit: typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : undefined,
  buildDate: typeof __APP_BUILD_DATE__ === 'string' ? __APP_BUILD_DATE__ : undefined,
});
