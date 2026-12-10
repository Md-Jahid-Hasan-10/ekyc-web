import { expect, test } from '@playwright/test';

/**
 * The Playwright smoke suite.
 *
 * <p>These are deliberately shallow. The 22 acceptance scenarios are proved by the
 * integration suites, which talk to the real API and the real database. A browser test
 * earns its place in CI only when it catches something the other suites cannot — and
 * the one thing only a browser can tell us is whether the bundle boots at all.
 *
 * <p>So this file asserts that the app serves, that the Bangla title renders (the
 * customer's language is the default, and a locale regression that ships English to
 * Bangladeshi customers would pass every other test in the repo), and that the
 * security headers are present.
 */

/** The health endpoint. */
test('the health endpoint answers', async ({ request }) => {
  const response = await request.get('/healthz');

  expect(response.status()).toBe(200);
  expect((await response.text()).trim()).toBe('ok');
});

/** The app boots and the Bangla title renders. */
test('the app boots into the Bangla login page', async ({ page }) => {
  await page.goto('/');

  // The root redirects to the login page when there is no session, so the login
  // heading is what a first-time visitor sees.
  await expect(page.getByRole('heading', { name: 'লগ ইন করুন' })).toBeVisible();
});

/** The page is reachable by a direct URL, not only through the redirect. */
test('the login page is reachable directly', async ({ page }) => {
  await page.goto('/auth/login');

  await expect(page.getByRole('heading', { name: 'লগ ইন করুন' })).toBeVisible();
  // The identifier is an EMAIL, not a username. The API resolves the tenant from the
  // address, so the form asks for one credential pair and nothing else.
  await expect(page.getByLabel('ইমেইল ঠিকানা')).toBeVisible();
  await expect(page.getByLabel('পাসওয়ার্ড')).toBeVisible();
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
