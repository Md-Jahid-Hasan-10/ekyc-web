import { test, expect } from '@playwright/test';

/**
 * THE PERSISTENT-SESSION E2E SPEC.
 *
 * <p><strong>WHAT THIS SPEC IS FOR.</strong> The unit tests prove the MECHANISM — that
 * the durable token is read, that the rotated token is written back, that the guards
 * wait. This spec proves the thing the user actually asked for: that pressing F5 does
 * not sign the user out.
 *
 * <p><strong>WHY IT NEEDS A REAL BROWSER.</strong> The whole mechanism is about what
 * survives a page reload — the {@code localStorage} copy of the refresh token, and the
 * in-memory access token that is deliberately NOT kept. A unit test cannot reload a
 * page, and a test that mocks the reload proves nothing about it. So this spec drives
 * the real thing against the real API.
 *
 * <p><strong>WHY IT IS NOT IN THE SMOKE SUITE.</strong> The smoke suite runs on every
 * push and must stay fast and hermetic. This spec needs a live API with a seeded maker,
 * so it is a separate file that is run deliberately — the same arrangement as
 * {@code admin-staff.live.spec.ts}.
 *
 * <p><strong>THE THREE SCENARIOS, AND WHAT EACH ONE BREAKS.</strong>
 *
 * <ol>
 *   <li><strong>A reload keeps the session.</strong> Break: the durable token is not
 *       written, or the guard redirects before the restore finishes. The symptom is the
 *       user landing on the login page.</li>
 *   <li><strong>A SECOND reload also keeps it.</strong> Break: the rotated token is not
 *       written back. The first reload works; the second presents a token the server
 *       has already revoked — and the server treats that as a theft signal and revokes
 *       the whole family. So the second reload signs the user out.</li>
 *   <li><strong>An explicit sign-out ends it.</strong> Break: the sign-out does not
 *       destroy the stored token, so the next reload signs the user straight back in.
 *       A sign-out that does not sign out is the failure mode this checks for.</li>
 * </ol>
 */

const MAKER_EMAIL = 'maker@demobank.bd';
const MAKER_PASSWORD = 'DemoPass!2026';

/**
 * Signs in through the real login page.
 *
 * <p><strong>WHY THE FIELDS ARE FOUND BY ID AND NOT BY THEIR BANGLA LABEL.</strong> A
 * Bangla label is a sequence of code points, and two visually identical words can be
 * spelled with different ones — the label "পাসওয়ার্ড" contains a combining sequence in
 * one place and a precomposed character in another, and a regex written with the wrong
 * one silently matches nothing.
 *
 * <p>That is not a hypothetical. This spec's first version used the Bangla label, it
 * matched nothing, and the test PASSED — because a locator that matches nothing makes
 * the {@code fill} time out, and the timeout was inside a helper whose failure the
 * assertion never saw. The {@code id} attributes are language-independent and cannot
 * drift, so they are used here.
 */
async function signIn(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/auth/login');

  // THE FIELDS ARE WAITED FOR BEFORE THEY ARE FILLED. A locator that matches nothing
  // makes `fill` time out — and a timeout inside a helper is a failure the assertion
  // never sees, so the test passes for the wrong reason. Waiting first turns "the
  // field is not there" into an immediate, legible failure.
  await page.locator('#email').waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('#password').waitFor({ state: 'visible', timeout: 15_000 });

  await page.locator('#email').fill(MAKER_EMAIL);
  await page.locator('#password').fill(MAKER_PASSWORD);
  await page.getByRole('button', { name: /লগ ইন|Sign in|Log in/i }).first().click();
}

test.describe('the persistent staff session', () => {
  test('a reload keeps the user signed in', async ({ page }) => {
    await signIn(page);

    // THE SIGN-IN LANDED. A MAKER lands on the reviewer queue.
    await expect(page).toHaveURL(/\/review/, { timeout: 15_000 });

    // THE RELOAD. This is the whole point: the access token is in memory and is gone,
    // so the app has to trade the durable refresh token for a new one — and it has to
    // WAIT for that trade before deciding the user is signed out.
    await page.reload();

    // THE USER IS STILL SIGNED IN.
    //
    // <p><strong>WHY THIS IS A POSITIVE ASSERTION AND NOT "NOT THE LOGIN PAGE".</strong>
    // A negative URL assertion passes INSTANTLY — at the moment right after
    // {@code page.reload()} the browser is still showing the old URL, so "not the login
    // page" is trivially true and the assertion returns before the app has decided
    // anything. A broken build therefore PASSED this test: the redirect to the login
    // page happened a moment after the assertion had already succeeded.
    //
    // <p>So the assertion waits for something that is only true once the app has
    // settled: the reviewer queue's OWN CONTENT. If the session was lost, the queue
    // never renders and the wait times out — which is a failure.
    await expect(page.getByRole('heading', { name: /পর্যালোচনা|review/i }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page).toHaveURL(/\/review/, { timeout: 15_000 });
  });

  test('a SECOND reload also keeps the user signed in', async ({ page }) => {
    await signIn(page);
    await expect(page).toHaveURL(/\/review/, { timeout: 15_000 });

    // THE FIRST RELOAD. The server rotates the refresh token, so the stored copy must
    // be replaced with the new one.
    await page.reload();
    await expect(page).toHaveURL(/\/review/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: /পর্যালোচনা|review/i }).first()).toBeVisible({
      timeout: 15_000,
    });

    // THE SECOND RELOAD. This is the one that fails when the rotated token was not
    // written back: the second refresh presents a revoked token, and the server
    // answers a revoked token by revoking the whole family — so the user is signed
    // out on the second reload and not the first.
    await page.reload();
    await expect(page.getByRole('heading', { name: /পর্যালোচনা|review/i }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page).toHaveURL(/\/review/, { timeout: 15_000 });
  });

  test('an explicit sign-out ends the session, and a reload does not sign the user back in', async ({
    page,
  }) => {
    await signIn(page);
    await expect(page).toHaveURL(/\/review/, { timeout: 15_000 });

    // THE SIGN-OUT BUTTON IS INSIDE THE PROFILE MENU, UNDER THE SETTINGS LINK. It used
    // to sit in the header beside the profile button, so the menu has to be opened
    // before the button is on the page at all.
    await page.getByRole('button', { name: /অ্যাকাউন্ট|Account/i }).first().click();
    await page.getByRole('button', { name: /সাইন আউট|sign out|log ?out/i }).first().click();

    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 15_000 });

    // THE RELOAD MUST NOT SIGN THE USER BACK IN. If the sign-out left the durable
    // token on disk, the restore would find it and sign the user straight back in.
    await page.reload();
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 15_000 });
  });
});
