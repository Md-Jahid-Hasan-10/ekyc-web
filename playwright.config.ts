import { defineConfig, devices } from '@playwright/test';

/**
 * The Playwright configuration.
 *
 * <p><strong>What this suite is.</strong> SMOKE coverage, not acceptance coverage. The 22
 * acceptance scenarios are proved elsewhere — by integration tests against the real
 * stack, with no browser in the loop. This suite runs on every push so that a build
 * which does not even boot is caught by the pipeline rather than by a customer.
 *
 * <p><strong>Why it is deliberately small and fast.</strong> A slow suite gets ignored.
 * An ignored suite is worse than no suite, because it looks like coverage. One browser,
 * one project, one worker — the point is to catch "the app does not start", not to
 * re-prove the scenarios.
 *
 * <p><strong>Why the base URL is an environment variable.</strong> In CI the suite runs
 * against the built Docker image on port 8080; locally it runs against the dev server.
 * The suite should not need to know which.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // A smoke suite that takes minutes is a smoke suite people stop waiting for.
  timeout: 30_000,
  expect: { timeout: 10_000 },

  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : [['list']],

  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // The webServer block runs ONLY when the base URL points at the dev server. In CI the
  // image is already serving the built bundle, and starting a second server would be
  // both redundant and wrong — the smoke test must exercise the artefact that ships.
  ...(process.env.PLAYWRIGHT_BASE_URL
    ? {}
    : {
        webServer: {
          command: 'npm run dev -- --port 5173',
          url: 'http://localhost:5173',
          reuseExistingServer: !process.env.CI,
          timeout: 60_000,
        },
      }),
});
