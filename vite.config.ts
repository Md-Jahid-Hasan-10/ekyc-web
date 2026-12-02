import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

/**
 * The dev server proxies every API path to the local backend.
 *
 * <p><strong>Why the frontend calls relative paths.</strong> The app never hard-codes
 * `http://localhost:8080` into a request. It calls `/api/...` or `/verify/v1/...`, and the
 * proxy — in dev, nginx in production — is what turns that into a real backend call. That
 * means the same built bundle works in every environment without a rebuild, and it means a
 * wrong backend URL can never be baked into the shipped JavaScript.
 *
 * <p><strong>Why these four prefixes.</strong> They are the four surfaces the app talks to:
 * {@code /api} is the staff-facing API, {@code /verify} is the customer-facing hosted-flow
 * API, {@code /dashboard} is the staff reviewer app, and {@code /internal} is the
 * admin/tenant surfaces.
 */
export default defineConfig({
  plugins: [react()],

  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },

  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8080', changeOrigin: true },
      '/verify': { target: 'http://localhost:8080', changeOrigin: true },
      '/dashboard': { target: 'http://localhost:8080', changeOrigin: true },
      '/internal': { target: 'http://localhost:8080', changeOrigin: true },
    },
  },

  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
