import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

/**
 * The Vitest configuration.
 *
 * <p><strong>Why this is a separate file rather than a {@code test} block inside
 * {@code vite.config.ts}.</strong> Vitest 5 types its {@code test} block through
 * {@code vitest/config}'s own {@code defineConfig}. A {@code test} block on the plain
 * {@code vite} config has no such type, so TypeScript flags the whole block as an unknown
 * property on the Vite config type — and {@code tsc -b} is part of the build, so the error
 * fails the build rather than just the editor.
 *
 * <p>Merging the Vite config in is what keeps the two in step: the React plugin and the
 * {@code @/*} path alias come from {@code vite.config.ts}, so a test can import a component
 * by the same alias the app uses. A duplicated alias would be a second thing to forget.
 */
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      globals: true,
      css: false,
      include: ['src/**/*.{test,spec}.{ts,tsx}'],
    },
  }),
);
