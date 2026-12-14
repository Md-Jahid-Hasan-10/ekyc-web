import { expect, test } from '@playwright/test';

/**
 * THE LIVE STAFF-HIRING PROOF.
 *
 * <p>This spec talks to the REAL running stack — the real API, the real Postgres, a real
 * bank administrator signing in with their own password. The unit tests under
 * {@code src/features/admin/} prove the page asks the right questions and reads the
 * answers correctly, but they STUB the network: a stub cannot see a route the server does
 * not serve, and it cannot see a guard that refuses a real administrator. This one can.
 *
 * <p><strong>WHY IT IS NOT PART OF THE COMMITTED SUITE.</strong> It needs a running
 * stack and a real credential, so it is skipped unless {@code LIVE_BANK_ADMIN_EMAIL} is
 * set — the same pattern {@code live-send.spec.ts} uses for the customer journey. The
 * committed suite keeps its value as the client-side regression net; this one is the seam
 * check, run against the server as it actually is.
 *
 * <p><strong>WHY THE NAVIGATION IS A CLICK AND NOT A {@code page.goto}.</strong> A full
 * page load throws away the in-memory ACCESS token, and the app has to trade the durable
 * REFRESH token for a new one before it knows who is signed in. The click navigates
 * within the SPA, so the access token survives — and the proof stays about what it is
 * about, which is the hiring surface rather than the session restore.
 *
 * <p>The session restore has its own proof: {@code e2e/session-persistence.live.spec.ts}.
 *
 * <p><strong>WHY THE BULK TEST ASSERTS ON THE REQUEST AND NOT ONLY ON THE RESULT.</strong>
 * The bulk endpoint exists to turn a hundred round trips into one. A page that quietly
 * sent one request per row would still show the administrator their tokens, and every
 * other assertion would pass. So this one counts the requests.
 */

/** The bank administrator's address. Without it the proof is skipped. */
const adminEmail = process.env.LIVE_BANK_ADMIN_EMAIL;

/** The bank administrator's password. */
const adminPassword = process.env.LIVE_BANK_ADMIN_PASSWORD ?? 'DemoPass!2026';

/**
 * Signs a bank administrator in and opens their staff list.
 */
async function signInAndOpenStaff(page: import('@playwright/test').Page): Promise<void> {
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

  // AND THEN THE STAFF LIST, BY CLICKING THE LINK.
  await page.getByRole('link', { name: /কর্মকর্তা|Staff/i }).first().click();
  await page.waitForURL(/\/admin\/tenant/, { timeout: 20_000 });
}

test.describe('the live staff hiring', () => {
  test.skip(
    !adminEmail,
    'LIVE_BANK_ADMIN_EMAIL is not set — this proof needs a real bank administrator.',
  );

  test('the staff page offers the bulk editor and the administrator role', async ({ page }) => {
    await signInAndOpenStaff(page);

    // THE BULK DOOR EXISTS.
    await expect(
      page.getByRole('button', { name: /একসাথে একাধিকজন|Add several at once/i }),
    ).toBeVisible();

    // AND THE ADMINISTRATOR ROLE IS OFFERED.
    await page.getByRole('button', { name: /কর্মকর্তা আমন্ত্রণ|Invite a staff member/i }).click();
    const roleSelect = page.getByLabel(/ভূমিকা|^Role/i).first();
    const options = await roleSelect.locator('option').allTextContents();

    expect(options).toContain('TENANT_ADMIN');
    expect(options).toContain('MAKER');
    expect(options).toContain('CHECKER');

    // AND NOT THE PLATFORM ROLE — that belongs to the platform tier, and a bank
    // administrator must not be able to mint one.
    expect(options).not.toContain('PLATFORM_ADMIN');
  });

  test('the bulk editor sends every row in ONE request', async ({ page }) => {
    await signInAndOpenStaff(page);

    await page.getByRole('button', { name: /একসাথে একাধিকজন|Add several at once/i }).click();

    const stamp = Date.now();

    // ONE ROW.
    await page
      .getByLabel(/ইমেইল ঠিকানা|Email address/i)
      .last()
      .fill(`live.one.${stamp}@demobank.bd`);
    await page.getByLabel(/ভূমিকা|^Role/i).last().selectOption('MAKER');

    // AND A SECOND.
    await page.getByRole('button', { name: /আরেকটি সারি যোগ করুন|Add another row/i }).click();
    await page
      .getByLabel(/ইমেইল ঠিকানা|Email address/i)
      .last()
      .fill(`live.two.${stamp}@demobank.bd`);
    await page.getByLabel(/ভূমিকা|^Role/i).last().selectOption('CHECKER');

    // AND THE BRANCH ON EACH. A maker is hired AT a branch — the API refuses one that
    // names none — so the row's branch select is REQUIRED. An unfilled required select
    // makes the browser refuse to submit, and the request never leaves the page: the
    // wait below then times out on a request that was never made.
    //
    // THE BRANCH IS TAKEN FROM THE FIRST OPEN ONE THE PAGE OFFERS, so the proof does
    // not depend on a branch code that a rename would change.
    const branchOptions = await page
      .getByLabel(/শাখা|^Branch/i)
      .last()
      .locator('option')
      .evaluateAll((options) =>
        options
          .map((option) => (option as HTMLOptionElement).value)
          .filter((value) => value !== ''),
      );
    expect(branchOptions.length).toBeGreaterThan(0);

    const branchSelects = page.getByLabel(/শাখা|^Branch/i);
    await branchSelects.nth(0).selectOption(branchOptions[0]);
    await branchSelects.nth(1).selectOption(branchOptions[0]);

    // THE REQUEST IS ONE, CARRYING BOTH ROWS.
    const bulkCalls: unknown[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/staff/invitations/bulk')) {
        bulkCalls.push(JSON.parse(request.postData() ?? '{}'));
      }
    });

    await page.getByRole('button', { name: /আমন্ত্রণ পাঠান|Send the invitations/i }).click();

    await page.waitForResponse(
      (response) => response.url().includes('/staff/invitations/bulk'),
      { timeout: 20_000 },
    );

    expect(bulkCalls.length).toBe(1);
    expect(bulkCalls[0]).toEqual({
      invitations: [
        { email: `live.one.${stamp}@demobank.bd`, role: 'MAKER', branchCode: branchOptions[0] },
        { email: `live.two.${stamp}@demobank.bd`, role: 'CHECKER', branchCode: branchOptions[0] },
      ],
    });

    // AND THE PAGE SHOWS THE TOKENS IT WAS GIVEN.
    await expect(page.getByText(/আমন্ত্রণ পাঠানো হয়েছে|Invitations issued/i)).toBeVisible();
  });
});
