import { expect, test } from '@playwright/test';
import { switchToBangla } from './locale';

/**
 * The Playwright smoke suite.
 *
 * <p>These are deliberately shallow. The 22 acceptance scenarios are proved by the
 * integration suites, which talk to the real API and the real database. A browser test
 * earns its place in CI only when it catches something the other suites cannot — and
 * the one thing only a browser can tell us is whether the bundle boots at all.
 *
 * <p>So this file asserts that the app serves, that the Bangla title renders (the
 * customer's language, and a locale regression that breaks the Bangla catalogue would
 * pass every other test in the repo), and that the security headers are present.
 *
 * <p><strong>AND WHY THE BANGLA SPECS SWITCH THE LOCALE RATHER THAN ASSUME IT.</strong> The
 * app opens in English. These specs are here to prove the BANGLA catalogue works, so they
 * ask for Bangla the way a customer does — through the switcher — and then assert. A
 * spec that relied on the default would be proving the default instead.
 */

/** The health endpoint. */
test('the health endpoint answers', async ({ request }) => {
  const response = await request.get('/healthz');

  expect(response.status()).toBe(200);
  expect((await response.text()).trim()).toBe('ok');
});

/** The app boots and the English login page renders. */
test('the app boots into the English login page', async ({ page }) => {
  await page.goto('/');

  // The root redirects to the login page when there is no session, so the login
  // heading is what a first-time visitor sees.
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

/** The app boots, and the Bangla catalogue is reachable through the switcher. */
test('the app boots into the Bangla login page', async ({ page }) => {
  await page.goto('/');
  await switchToBangla(page);

  await expect(page.getByRole('heading', { name: 'লগ ইন করুন' })).toBeVisible();
});

/** The page is reachable by a direct URL, not only through the redirect. */
test('the login page is reachable directly', async ({ page }) => {
  await page.goto('/auth/login');
  await switchToBangla(page);

  await expect(page.getByRole('heading', { name: 'লগ ইন করুন' })).toBeVisible();
  // The identifier is an EMAIL, not a username. The API resolves the tenant from the
  // address, so the form asks for one credential pair and nothing else.
  await expect(page.getByLabel('ইমেইল ঠিকানা')).toBeVisible();
  await expect(page.getByLabel('পাসওয়ার্ড')).toBeVisible();
});

/**
 * The footer sits at the BOTTOM of the viewport, not under the login card.
 *
 * <p>This assertion exists because of a bug that no other test could see. The shell's
 * outer element carried {@code min-h-100dvh} — a class that does not exist in Tailwind
 * v4. An unknown utility is not an error; the build simply does not emit it. So the
 * shell had no height, {@code main}'s {@code flex-1} had nothing to fill, and on a
 * short page the footer sat halfway up the screen, right under the sign-in card.
 *
 * <p>A unit test cannot catch this — jsdom has no layout engine, so a missing height
 * and a correct height are indistinguishable to it. Only a browser can measure it.
 */
test('the footer sits at the bottom of the viewport on the login page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/auth/login');
  await page.waitForSelector('text=Sign in');

  const footer = page.locator('footer');
  await expect(footer).toBeVisible();

  const box = await footer.boundingBox();
  const viewport = page.viewportSize();

  // The footer's bottom edge is at the viewport's bottom edge.
  const bottom = (box?.y ?? 0) + (box?.height ?? 0);
  expect(bottom).toBeGreaterThan((viewport?.height ?? 0) - 40);
});

/** The security headers nginx is configured to send are actually sent. */
test('the security headers are present', async ({ page }) => {
  const response = await page.goto('/');

  const headers = response.headers();

  // These come from nginx.conf. Their absence means the config was not applied, which
  // is exactly the kind of thing a smoke test is for.
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('SAMEORIGIN');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
});

/** An unknown URL falls back to the SPA rather than 404-ing at the server. */
test('an unknown route falls back to the SPA', async ({ page }) => {
  const response = await page.goto('/no-such-route');

  expect(response.status()).toBe(200);
  await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
});
