import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Extra hostnames (e.g. the cloud preview origin) can be supplied at runtime:
//   VITE_ALLOWED_HOSTS=abc-3000.agent37.app npm run dev
const allowedHosts = (process.env.VITE_ALLOWED_HOSTS || '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

const apiPort = process.env.API_PORT || 4000;

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: Number(process.env.PORT) || 3000,
    strictPort: true,
    allowedHosts,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
