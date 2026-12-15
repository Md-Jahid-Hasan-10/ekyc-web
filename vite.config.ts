import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

/**
 * Where the dev server's proxy sends API calls.
 *
 * <p><strong>WHY THE TARGET IS READ FROM THE ENVIRONMENT.</strong> The proxy runs INSIDE
 * the dev server, and the dev server may be running in three different places:
 *
 * <ul>
 *   <li>on the developer's own machine — where the API is {@code localhost:8080};
 *   <li>inside the compose {@code web} container — where the API is {@code api:8080} on
 *       the compose network, and {@code localhost} is the WEB CONTAINER ITSELF;
 *   <li>in CI, where the API is a service container under another name.
 * </ul>
 *
 * The target used to be hard-coded to {@code http://localhost:8080}, which is correct in
 * exactly one of those three cases. In the container it is wrong in a way that fails
 * silently and confusingly: the proxy cannot connect, so Vite logs
 * {@code http proxy error: /verify/v1/session} and {@code AggregateError
 * [ECONNREFUSED]}, and the browser sees a bare HTTP 500 with an empty body — while the API
 * itself is UP and answering the same path with 200. Measured on 09 Dec 2026 against the
 * running stack: the same request that returned 200 from {@code localhost:8080} returned
 * 500 through the dev server's proxy on {@code localhost:5173}.
 *
 * {@code EKYC_DEV_PROXY_TARGET} names the API from the DEV SERVER's point of view. The
 * compose file sets it to {@code http://api:8080} for the container and leaves it unset on
 * the host, where the default of {@code http://localhost:8080} is right.
 *
 * <p><strong>WHY THIS IS READ AT MODULE SCOPE AND NOT IN A CONFIG CALLBACK.</strong>
 * {@code vitest.config.ts} imports this file's default export and passes it to
 * {@code mergeConfig}, and {@code mergeConfig} cannot merge a callback-form config — it
 * throws {@code Error: Cannot merge config in form of callback}. The env var is a process
 * value and does not vary per call, so reading it at module scope is both correct and the
 * only shape the vitest config can consume.
 */
const proxyTarget = process.env.EKYC_DEV_PROXY_TARGET ?? 'http://localhost:8080';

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
  // THE TAILWIND VITE PLUGIN, NOT THE POSTCSS ONE.
  //
  // Tailwind v4 ships a first-party Vite plugin. The PostCSS route would need a separate
  // `postcss.config.js`, and — the reason this matters — the whole config must stay
  // OBJECT-FORM. `vitest.config.ts` imports this file's default export and passes it to
  // `mergeConfig`, and `mergeConfig` throws `Cannot merge config in form of callback` on a
  // callback-form config. A callback form is the natural way to write a PostCSS setup,
  // so the plugin is the route that keeps the file mergeable.
  plugins: [react(), tailwindcss()],

  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },

  /*
    THE VITE CACHE LIVES OUTSIDE `node_modules`.

    <p><strong>WHY.</strong> The default cache directory is `node_modules/.vite`, and in
    this checkout that directory is owned by ROOT — it was written by a container build,
    so the developer running the dev server cannot delete or rewrite it. Vite's dev
    server clears that directory on start, and the clear fails with `EACCES`, so the
    server refuses to start.

    <p>Pointing the cache at a sibling directory that the developer owns sidesteps the
    permission problem without needing `sudo`, and without changing what the cache IS —
    it is still Vite's dependency pre-bundle, and it is still regenerable. The directory
    is git-ignored with the rest of the build output.
  */
  cacheDir: '.vite-cache',

  server: {
    port: 5173,
    proxy: {
      '/api': { target: proxyTarget, changeOrigin: true },
      '/verify': { target: proxyTarget, changeOrigin: true },
      '/dashboard': { target: proxyTarget, changeOrigin: true },
      '/internal': { target: proxyTarget, changeOrigin: true },
    },
  },

  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
