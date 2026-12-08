import { describe, expect, it } from 'vitest';
import { APP_INFO, appInfo, appInfoLine } from './appInfo';

describe('the build shown in the footer (G-046)', () => {
  it('names the version, the build and the date', () => {
    expect(appInfoLine(appInfo({ version: '0.0.2', commit: '16e2359', buildDate: '2026-12-08' }))).toBe('VCRM Sync 0.0.2 · build 16e2359 · 2026-12-08');
  });
  it('says "dev" for a build that knows no commit, and leaves out a missing date', () => {
    expect(appInfoLine(appInfo({ version: '0.0.2' }))).toBe('VCRM Sync 0.0.2 · build dev');
  });
  it('this build carries the version of the root package.json', async () => {
    const root = (await import('../../package.json')).default as { version: string };
    expect(APP_INFO.version).toBe(root.version);
  });
});
