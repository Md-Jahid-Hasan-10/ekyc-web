/// <reference types="vite/client" />

/**
 * The Vite client's ambient types.
 *
 * <p>This file exists for ONE reason: `import.meta.glob` is typed by Vite's own
 * declarations, and the pilot reviewer page's test reads the page with
 * `import.meta.glob('/public/pilot-review.html', { query: '?raw', eager: true })`.
 *
 * <p><strong>WHY THE PAGE IS READ THAT WAY AND NOT WITH `node:fs`.</strong> The test
 * asserts on the page's real content, and there are two ways to get it. `node:fs` would
 * need the Node type definitions, which the app's `tsconfig.json` deliberately does not
 * include — it sets `"types": ["vitest/globals", "@testing-library/jest-dom"]` so the
 * browser code cannot quietly reach for a Node-only API. Adding `"node"` to that list to
 * serve one test would weaken that boundary for every file in `src/`.
 *
 * <p>`import.meta.glob` is Vite's own mechanism, it is already a build-time dependency of
 * this project, and it works in the browser bundle, in Node and in Vitest alike. So the
 * page is read the way the app reads its own assets — through the bundler.
 *
 * <p><strong>AND TWO THINGS ABOUT THIS GLOB ARE EASY TO GET WRONG.</strong> Both cost a
 * full afternoon on 2026-12-07, so they are written down.
 *
 * <p><strong>THE PATH IS ROOT-RELATIVE, NOT FILE-RELATIVE.</strong> A glob is resolved
 * against the PROJECT ROOT, so `'/public/pilot-review.html'` is the page and
 * `'../../../public/pilot-review.html'` resolves to a directory that does not exist. A
 * glob that matches NOTHING is not an error — it is an empty object — so the failure
 * looks like "the page is empty" rather than "the path is wrong".
 *
 * <p><strong>THE VALUE IS A MODULE NAMESPACE, NOT A STRING.</strong> With
 * `eager: true` and `query: '?raw'`, Vite returns the module's exports, and a raw-text
 * module's only export is its text, under `default`. Reading the value as though it were
 * the string yields `'[object Object]'`.
 */
