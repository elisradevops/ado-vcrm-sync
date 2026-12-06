import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Two pages, one per candidate library, sharing the real comparison core.
export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: { alias: { '@shared': fileURLToPath(new URL('../shared/src', import.meta.url)) } },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        a: fileURLToPath(new URL('./a/index.html', import.meta.url)),
        b: fileURLToPath(new URL('./b/index.html', import.meta.url)),
        m03: fileURLToPath(new URL('./m03/index.html', import.meta.url)),
      },
    },
  },
  server: { port: 5190 },
});
