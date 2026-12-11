import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  worker: {
    /* @INFO: Workers are ES modules so they can `import` Comlink, Yjs and Zero */
    format: 'es'
  },
  server: {
    port: 5173
  }
});
