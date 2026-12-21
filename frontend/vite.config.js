import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local dev proxy target:
// - PHP built-in server (default): http://127.0.0.1:8000
// - Optional Node server: set VITE_DEV_API_TARGET=http://localhost:5000
const apiTarget = process.env.VITE_DEV_API_TARGET || 'http://127.0.0.1:8000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        rewrite: (path) =>
          apiTarget.includes(':8000') ? path.replace(/^\/api/, '') : path,
      },
    },
  },
});
