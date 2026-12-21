import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Two pages, one per candidate library, sharing the real comparison core.
export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: {
      '@shared': fileURLToPath(new URL('../shared/src', import.meta.url)),
      // M04 reuses the product's workspace model, which imports the shared package by name.
      '@vcrm-sync/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        a: fileURLToPath(new URL('./a/index.html', import.meta.url)),
        b: fileURLToPath(new URL('./b/index.html', import.meta.url)),
        m03: fileURLToPath(new URL('./m03/index.html', import.meta.url)),
        m04: fileURLToPath(new URL('./m04/index.html', import.meta.url)),
        m05: fileURLToPath(new URL('./m05/index.html', import.meta.url)),
        m06: fileURLToPath(new URL('./m06/index.html', import.meta.url)),
        m07: fileURLToPath(new URL('./m07/index.html', import.meta.url)),
        m08: fileURLToPath(new URL('./m08/index.html', import.meta.url)),
        m09: fileURLToPath(new URL('./m09/index.html', import.meta.url)),
        m10: fileURLToPath(new URL('./m10/index.html', import.meta.url)),
        m11: fileURLToPath(new URL('./m11/index.html', import.meta.url)),
        m12: fileURLToPath(new URL('./m12/index.html', import.meta.url)),
        m13: fileURLToPath(new URL('./m13/index.html', import.meta.url)),
        m14: fileURLToPath(new URL('./m14/index.html', import.meta.url)),
        m15: fileURLToPath(new URL('./m15/index.html', import.meta.url)),
        m16: fileURLToPath(new URL('./m16/index.html', import.meta.url)),
        m17: fileURLToPath(new URL('./m17/index.html', import.meta.url)),
      },
    },
  },
  server: { port: 5190, fs: { allow: ['..'] } }, // the fixtures live outside this folder
});
