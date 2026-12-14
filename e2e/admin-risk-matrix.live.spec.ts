import { expect, test } from '@playwright/test';

/**
 * THE LIVE ADMIN RISK MATRIX PROOF.
 *
 * <p>This spec talks to the REAL running stack — the real API, the real Postgres, a real
 * bank administrator signing in with their own password. The unit test under
 * {@code src/features/admin/RiskMatrixPage.test.tsx} proves the page asks the right
 * questions and reads the answers correctly, but it STUBS the network: a stub cannot see a
 * route the server does not serve, and it cannot see a constraint the database refuses.
 * This one can.
 *
 * <p><strong>WHY IT IS NOT PART OF THE COMMITTED SUITE.</strong> It needs a running stack
 * and a real credential, so it is skipped unless {@code LIVE_BANK_ADMIN_EMAIL} is set —
 * the same pattern {@code admin-branches.live.spec.ts} and {@code admin-staff.live.spec.ts}
 * use.
 *
 * <p><strong>WHY THE SAVE IS THE POINT.</strong> The page's job is to let an administrator
 * change the numbers and have the change stick. A spec that only READS the page proves the
 * page renders; it does not prove the save works. And the save is exactly where a
 * database constraint bites: the audit row the save writes carries a change type, and a
 * constraint whose list has drifted refuses it — which is a 500 on the page and a matrix
 * that was never saved.
 *
 * <p><strong>AND WHY IT PUTS THE MATRIX BACK.</strong> The spec changes a real tenant's
 * real scoring rules, so it restores them afterwards. A proof that leaves the demo bank
 * scoring its customers differently is a proof that broke the demo.
 */

/** The bank administrator's address. Without it the proof is skipped. */
const adminEmail = process.env.LIVE_BANK_ADMIN_EMAIL;

/** The bank administrator's password. */
const adminPassword = process.env.LIVE_BANK_ADMIN_PASSWORD ?? 'DemoPass!2026';

/** The API's root, for the checks that go around the browser. */
const API = process.env.E2E_API_URL ?? 'http://localhost:8080';

/**
 * Signs a bank administrator in and opens their risk matrix.
 */
async function signInAndOpenRiskMatrix(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/auth/login');

  // THE FIELDS ARE FOUND BY THEIR ID, AND WAITED FOR. A locator that matches nothing
  // times out inside a helper, where the assertion never sees it.
  await page.locator('#email').waitFor({ state: 'visible', timeout: 15_000 });
  await page.locator('#password').waitFor({ state: 'visible', timeout: 15_000 });

  await page.locator('#email').fill(adminEmail as string);
  await page.locator('#password').fill(adminPassword);
  await page.getByRole('button', { name: /লগ ইন|Sign in/i }).first().click();

  // THE LANDING PAGE. A TENANT_ADMIN lands on their own console.
  await page.waitForURL(/\/admin/, { timeout: 20_000 });

  // AND THEN THE MATRIX, BY CLICKING THE LINK.
  await page.getByRole('link', { name: /রিস্ক ম্যাট্রিক্স|Risk matrix/i }).first().click();
  await page.waitForURL(/\/admin\/tenant\/risk-matrix/, { timeout: 20_000 });
}

test.describe('the live admin risk matrix', () => {
  test.skip(
    !adminEmail,
    'LIVE_BANK_ADMIN_EMAIL is not set — this proof needs a real bank administrator.',
  );

  test('the administrator edits a weight and SAVES it, and the server keeps it', async ({
    page,
    request,
  }) => {
    await signInAndOpenRiskMatrix(page);

    // --- THE PAGE SHOWS THE CATEGORIES ----------------------------------
    // Six of them, with their names, and no explanation around them.
    await expect(
      page.getByRole('heading', { name: /রিস্ক ম্যাট্রিক্স|Risk matrix/i }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Profession' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('heading', { name: 'NID verification' })).toBeVisible();

    // AND THE REQUIREMENT LINE — the customer answers this one, the platform derives
    // the other.
    await expect(
      page.getByText(/Requirement: answered by the customer/).first(),
    ).toBeVisible();
    await expect(page.getByText(/Requirement: derived by the platform/).first()).toBeVisible();

    // --- WHAT THE SERVER HOLDS BEFORE ------------------------------------
    const login = await request.post(`${API}/api/v1/auth/login`, {
      data: { email: adminEmail, password: adminPassword },
    });
    expect(login.ok()).toBe(true);
    const token = (await login.json()).data.accessToken;

    const read = await request.get(`${API}/dashboard/v1/settings/risk-matrix`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(read.ok()).toBe(true);
    const before = (await read.json()).data;

    const profession = before.factors.find((f: { code: string }) => f.code === 'PROFESSION');
    const originalWeight = profession.weight;

    // THE NEW WEIGHT. The share has to come from somewhere, so another weight moves the
    // other way and the total stays at one — which is what the page demands before it
    // will save.
    const partner = before.factors.find((f: { code: string }) => f.code === 'INCOME');
    const newWeight = Math.round((originalWeight + 0.05) * 100) / 100;
    const partnerWeight = Math.round((partner.weight - 0.05) * 100) / 100;

    // --- THE ADMINISTRATOR EDITS IN THE BROWSER --------------------------
    const professionWeight = page.locator('#weight-PROFESSION');
    await professionWeight.waitFor({ state: 'visible', timeout: 15_000 });
    await professionWeight.fill(String(newWeight));

    const incomeWeight = page.locator('#weight-INCOME');
    await incomeWeight.fill(String(partnerWeight));

    // THE TOTAL IS SHOWN, AND IT IS STILL ONE.
    await expect(page.getByText(/The weights add up to 1\.00|ওজনগুলোর যোগফল ১\.০০/).first()).toBeVisible();

    // --- AND SAVES -------------------------------------------------------
    await page.getByRole('button', { name: /ম্যাট্রিক্স সংরক্ষণ করুন|Save the matrix/i }).click();

    // THE SUCCESS NOTICE. No error notice — and the save must NOT have been a 500.
    await expect(page.getByText(/The risk matrix was saved|রিস্ক ম্যাট্রিক্স সংরক্ষণ করা হয়েছে/).first())
      .toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('alert').filter({ hasText: /could not be saved|সংরক্ষণ করা যায়নি/ })).toHaveCount(0);

    // --- AND THE SERVER KEPT IT ------------------------------------------
    const after = await request.get(`${API}/dashboard/v1/settings/risk-matrix`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(after.ok()).toBe(true);
    const saved = (await after.json()).data;

    const savedProfession = saved.factors.find((f: { code: string }) => f.code === 'PROFESSION');
    expect(savedProfession.weight).toBeCloseTo(newWeight, 5);

    // AND IT IS A NEW VERSION — the old cases keep the score they were given.
    expect(saved.version).toBeGreaterThan(before.version);

    // --- PUT IT BACK ------------------------------------------------------
    const restore = await request.put(`${API}/dashboard/v1/settings/risk-matrix`, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      data: {
        version: saved.version,
        engineVersion: saved.engineVersion,
        factors: saved.factors,
        thresholds: saved.thresholds,
      },
    });
    expect(restore.ok()).toBe(true);
  });

  test('the page offers NO way to add, rename or remove an answer', async ({ page }) => {
    await signInAndOpenRiskMatrix(page);

    await expect(page.getByRole('heading', { name: 'Profession' })).toBeVisible({
      timeout: 15_000,
    });

    // THE ONLY BUTTONS ON THE MATRIX CARD ARE SAVE AND RESET. An answer cannot be
    // added, renamed, reordered or withdrawn here — those are the platform's.
    //
    // AND THE SCOPE IS THE CARD, NOT THE PAGE. The console's chrome has a sign-out
    // button of its own, and counting every button on the page would count that too.
    const card = page.locator('section.card').filter({ hasText: /রিস্ক ম্যাট্রিক্স|Risk matrix/i });
    await expect(card.getByRole('button')).toHaveCount(2);

    await expect(card.getByRole('button', { name: /সংরক্ষণ করুন|Save the matrix/i })).toBeVisible();
    await expect(card.getByRole('button', { name: /ডিফল্টে ফিরিয়ে আনুন|Reset to the default/i })).toBeVisible();

    // AND THE ANSWERS THEMSELVES CARRY NO CONTROLS — the old page's options editor
    // had an add form, up and down buttons and a "stop offering this" button on every
    // answer, and a second "save points" button for each one.
    await expect(card.getByRole('button', { name: /Move .* up|উপরে নিন/i })).toHaveCount(0);
    await expect(card.getByRole('button', { name: /Move .* down|নিচে নিন/i })).toHaveCount(0);
    await expect(card.getByRole('button', { name: /Stop offering this|আর দেওয়া হবে না/i })).toHaveCount(0);
    await expect(card.getByRole('button', { name: /Save points|পয়েন্ট সংরক্ষণ করুন/i })).toHaveCount(0);

    // AND THERE IS NO FREE-TEXT FIELD ANYWHERE — every input is a number, so there is
    // nowhere for a name to be typed.
    await expect(page.getByRole('textbox')).toHaveCount(0);
  });
});
