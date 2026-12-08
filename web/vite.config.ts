import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// The build's identity, shown in the footer (G-046): the app version from the root package.json (the release bumps
// it before the images build), the commit (VITE_APP_COMMIT from CI or the Docker build, else git, else none) and the
// build date (UTC).
const appVersion = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;
const appCommit = (() => {
  const given = (process.env.VITE_APP_COMMIT ?? '').trim();
  if (given) return given.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
})();

// Shape copied from ado-hierarchy-viewer/frontend/vite.config.ts: relative
// base for the VSIX, output into ado-extension/dist, vendor chunks split so
// the hub iframe caches MUI/SDK across releases.
export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_COMMIT__: JSON.stringify(appCommit),
    __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  server: { host: '0.0.0.0', port: 5175 },
  build: {
    outDir: 'ado-extension/dist',
    emptyOutDir: true,
    target: ['es2020', 'edge92', 'chrome92'],
    minify: 'terser',
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-mui': ['@mui/material', '@emotion/react', '@emotion/styled'],
          'vendor-ado-sdk': ['azure-devops-extension-sdk', 'azure-devops-extension-api'],
        },
      },
    },
  },
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
