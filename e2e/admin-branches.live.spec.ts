import { expect, test } from '@playwright/test';

/**
 * THE LIVE ADMIN BRANCH CONSOLE PROOF.
 *
 * <p>This spec talks to the REAL running stack — the real API, the real Postgres, a real
 * bank administrator signing in with their own password. The unit test under
 * {@code src/features/admin/BranchesPage.test.tsx} proves the page asks the right
 * questions and reads the answers correctly, but it STUBS the network: a stub cannot see
 * a route the server does not serve, and it cannot see a guard that refuses a real
 * administrator. This one can.
 *
 * <p><strong>WHY IT IS NOT PART OF THE COMMITTED SUITE.</strong> It needs a running stack
 * and a real credential, so it is skipped unless {@code LIVE_BANK_ADMIN_EMAIL} is set —
 * the same pattern {@code admin-staff.live.spec.ts} and {@code live-send.spec.ts} use.
 *
 * <p><strong>WHY THE CODE FIELD IS THE POINT.</strong> The unit test found the bug this
 * spec guards against: the code field was read-only as soon as it held one character, so
 * an administrator typing a branch code got a single letter and the branch named
 * nothing. A spec that types into the field and reads the whole value back is the only
 * way that stays fixed.
 *
 * <p><strong>WHY THE NAVIGATION IS A CLICK AND NOT A {@code page.goto}.</strong> A full
 * page load throws away the in-memory ACCESS token, and the app has to trade the durable
 * REFRESH token for a new one before it knows who is signed in. The click navigates
 * within the SPA, so the access token survives.
 */

/** The bank administrator's address. Without it the proof is skipped. */
const adminEmail = process.env.LIVE_BANK_ADMIN_EMAIL;

/** The bank administrator's password. */
const adminPassword = process.env.LIVE_BANK_ADMIN_PASSWORD ?? 'DemoPass!2026';

/** The API's root, for the checks that go around the browser. */
const API = process.env.E2E_API_URL ?? 'http://localhost:8080';

/**
 * Signs a bank administrator in and opens their branch console.
 */
async function signInAndOpenBranches(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/auth/login');

  // THE FIELDS ARE FOUND BY THEIR ID, AND WAITED FOR. A Bangla label can be spelled
  // with a different sequence of code points than the one you type — and a locator that
  // matches nothing times out inside a helper, where the assertion never sees it. The
  // id is language-independent and cannot drift.
  await page.locator('#email').waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('#password').waitFor({ state: 'visible', timeout: 15_000 });

  await page.locator('#email').fill(adminEmail as string);
  await page.locator('#password').fill(adminPassword);
  await page.getByRole('button', { name: /লগ ইন|Sign in/i }).first().click();

  // THE LANDING PAGE. A TENANT_ADMIN lands on their own console.
  await page.waitForURL(/\/admin/, { timeout: 20_000 });

  // AND THEN THE BRANCHES, BY CLICKING THE LINK.
  await page.getByRole('link', { name: /শাখা|Branches/i }).first().click();
  await page.waitForURL(/\/admin\/tenant\/branches/, { timeout: 20_000 });
}

test.describe('the live admin branch console', () => {
  test.skip(
    !adminEmail,
    'LIVE_BANK_ADMIN_EMAIL is not set — this proof needs a real bank administrator.',
  );

  test('the administrator opens the console and creates a branch', async ({ page }) => {
    await signInAndOpenBranches(page);

    // THE LIST RENDERS. The seeded branches are in the table.
    await expect(page.getByRole('heading', { name: /শাখাসমূহ|Branches/i })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'BRANCH-001' }).first()).toBeVisible({
      timeout: 15_000,
    });

    // --- CREATE A BRANCH -----------------------------------------------
    const code = `UI${Date.now().toString().slice(-8)}`;
    await page.getByRole('button', { name: /শাখা যোগ করুন|Add a branch/i }).click();

    const codeField = page.locator('#branch-code');
    await codeField.waitFor({ state: 'visible', timeout: 10_000 });
    await codeField.fill(code.toLowerCase());

    // THE WHOLE CODE IS IN THE FIELD. A field that locks after one character holds
    // exactly one character, and the branch that gets created names nothing.
    await expect(codeField).toHaveValue(code.toLowerCase());

    await page.locator('#branch-name').fill('ইউআই প্রমাণ শাখা');
    await page.getByRole('button', { name: /শাখাটি সংরক্ষণ করুন|Save the branch/i }).click();

    // --- THE NEW BRANCH IS IN THE TABLE ---------------------------------
    await expect(page.getByRole('cell', { name: code.toUpperCase() })).toBeVisible({
      timeout: 15_000,
    });
  });

  test('the administrator closes a branch and it leaves the customer list', async ({
    page,
    request,
  }) => {
    const key = process.env.E2E_API_KEY;
    test.skip(!key, 'E2E_API_KEY is not set');

    // --- A BRANCH, CREATED THE WAY THE CONSOLE CREATES ONE --------------
    const login = await request.post(`${API}/api/v1/auth/login`, {
      data: { email: adminEmail, password: adminPassword },
    });
    expect(login.ok()).toBe(true);
    const adminToken = (await login.json()).data.accessToken;

    const code = `E2E${Date.now().toString().slice(-8)}`;
    const created = await request.put(`${API}/dashboard/v1/client/branches/${code}`, {
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      data: { name: 'ই ট ই শাখা', nameEn: 'E2E Branch', district: 'সিলেট', status: 'ACTIVE' },
    });
    expect(created.ok()).toBe(true);

    // --- A CUSTOMER SESSION, AND THE CUSTOMER'S LIST --------------------
    const ref = `E2EBRANCH-${Date.now()}`;
    const session = await request.post(`${API}/api/v1/kyc-sessions`, {
      headers: { 'X-API-Key': key!, 'Idempotency-Key': `${ref}-create` },
      data: { customerReference: ref },
    });
    expect(session.ok()).toBe(true);
    const handoff = (await session.json()).data.handoffCode;

    const exchange = await request.post(`${API}/api/v1/sessions/exchange`, {
      data: { handoffCode: handoff },
    });
    expect(exchange.ok()).toBe(true);
    const sessionToken = (await exchange.json()).data.sessionToken;

    const listBefore = await request.get(`${API}/verify/v1/branches`, {
      headers: { 'X-Session-Token': sessionToken },
    });
    expect(listBefore.ok()).toBe(true);
    const codesBefore = (await listBefore.json()).data.map((row: { code: string }) => row.code);
    expect(codesBefore).toContain(code);

    // --- THE ADMINISTRATOR CLOSES IT, IN THE BROWSER --------------------
    await signInAndOpenBranches(page);
    const row = page.getByRole('row').filter({ hasText: code.toUpperCase() });
    await row.getByRole('button', { name: /বন্ধ করুন|Close/i }).click();

    // --- AND THE CUSTOMER LOSES IT IMMEDIATELY -------------------------
    const listAfter = await request.get(`${API}/verify/v1/branches`, {
      headers: { 'X-Session-Token': sessionToken },
    });
    expect(listAfter.ok()).toBe(true);
    const codesAfter = (await listAfter.json()).data.map((row: { code: string }) => row.code);
    expect(codesAfter).not.toContain(code);
  });
});
