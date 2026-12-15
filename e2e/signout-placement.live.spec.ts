import { test, expect } from '@playwright/test';

/**
 * THE SIGN-OUT'S PLACEMENT, PROVED IN A REAL BROWSER.
 *
 * <p><strong>WHY THIS IS AN e2e AND NOT A UNIT TEST.</strong> The unit test proves the
 * DOM order of the menu's children. This proves the thing the user actually sees: the
 * header carries ONE staff control, and the sign-out is BELOW the settings link inside
 * the menu, on a real page, with the real session.
 *
 * <p><strong>AND WHY IT IS GATED ON A CREDENTIAL.</strong> It signs in as a real platform
 * administrator, so it needs a real one — the same rule the other live proofs follow.
 * Without the credential it is skipped, because a skipped proof is honest and a failing
 * one in CI is noise.
 */
const adminEmail = process.env.LIVE_PLATFORM_ADMIN_EMAIL;
const adminPassword = process.env.LIVE_PLATFORM_ADMIN_PASSWORD ?? 'DemoPass!2026';

test.describe('the sign-out in the profile menu', () => {
  test.skip(
    !adminEmail,
    'LIVE_PLATFORM_ADMIN_EMAIL is not set — this proof needs a real platform administrator.',
  );

  test('the sign-out sits BELOW the settings link, inside the profile menu', async ({ page }) => {
    const base = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:5173';

    await page.goto(`${base}/auth/login`);

    // THE FIELDS ARE FOUND BY THEIR ID, AND WAITED FOR. A locator that matches nothing
    // times out inside a helper, where the assertion never sees it. The id is
    // language-independent and cannot drift.
    await page.locator('#email').waitFor({ state: 'visible', timeout: 15_000 });
    await page.locator('#password').waitFor({ state: 'visible', timeout: 15_000 });

    await page.locator('#email').fill(adminEmail as string);
    await page.locator('#password').fill(adminPassword);
    await page.getByRole('button', { name: /লগ ইন|Sign in/i }).first().click();

    // THE ADMIN CONSOLE IS A STAFF ROUTE, SO THE STAFF CHROME IS DRAWN.
    await page.waitForURL(/\/admin/, { timeout: 20_000 });
    await page.goto(`${base}/admin/tenant`);
    await expect(page.getByRole('button', { name: 'Account' })).toBeVisible();

    // THE HEADER CARRIES NO SIGN-OUT OF ITS OWN. The menu is closed, so there is no
    // sign-out anywhere on the page.
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);

    // OPEN THE MENU, AND THE SIGN-OUT IS THERE — BELOW THE SETTINGS LINK.
    await page.getByRole('button', { name: 'Account' }).click();

    const settings = page.getByRole('menuitem', { name: 'Settings' });
    const signOut = page.getByRole('button', { name: 'Sign out' });
    await expect(settings).toBeVisible();
    await expect(signOut).toBeVisible();

    // THE ORDER, MEASURED FROM THE LIVE BOXES. The settings link's TOP is above the
    // sign-out's top — which is what "below" means on a screen.
    const settingsBox = await settings.boundingBox();
    const signOutBox = await signOut.boundingBox();
    expect(settingsBox).not.toBeNull();
    expect(signOutBox).not.toBeNull();
    expect(signOutBox!.y).toBeGreaterThan(settingsBox!.y);

    // AND A SCREENSHOT, so the placement can be seen rather than only measured.
    await page.screenshot({ path: 'test-results/signout-in-menu.png', fullPage: false });
  });
});
