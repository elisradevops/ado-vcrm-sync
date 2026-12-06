import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Shape copied from ado-hierarchy-viewer/frontend/vite.config.ts: relative
// base for the VSIX, output into ado-extension/dist, vendor chunks split so
// the hub iframe caches MUI/SDK across releases.
export default defineConfig({
  base: './',
  plugins: [react()],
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
