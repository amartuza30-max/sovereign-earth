import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2600, sourcemap: false },
  server: { host: '0.0.0.0' }
});
