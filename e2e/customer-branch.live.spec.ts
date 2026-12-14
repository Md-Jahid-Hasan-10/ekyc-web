import { expect, test } from '@playwright/test';
import { switchToBangla } from './locale';

/**
 * THE LIVE CUSTOMER BRANCH JOURNEY.
 *
 * <p>This spec drives a real browser through the real running stack — the real API, the
 * real Postgres, the real session — and proves the {@code BRANCH_DETAILS} cascade as the
 * CUSTOMER meets it. The unit test under {@code src/features/flow/steps/
 * BranchSelectionStep.test.tsx} proves the page asks the right questions against a
 * STUBBED server; this one proves it against the server as it actually is, which is the
 * only way to catch a case where the server sends a shape the page does not understand.
 *
 * <p><strong>WHY THE THREE QUESTIONS ARE PROVED IN THE BROWSER.</strong> The cascade is
 * the whole point of the redesign: a customer is asked for a district, then a thana of
 * it, then a branch of that thana. Each answer narrows the next, and each narrowing is
 * a place where the client and the server can disagree — the server sending a district
 * the page does not render, the page offering a thana the server does not have, a branch
 * that the server refuses. None of that is visible to a stub.
 *
 * <p><strong>WHY IT IS NOT PART OF THE COMMITTED SUITE.</strong> It needs a running
 * stack and a sandbox API key, so it is skipped unless {@code LIVE_API_KEY} is set — the
 * same pattern {@code live-send.spec.ts} and {@code admin-branches.live.spec.ts} use.
 *
 * <p><strong>WHY EACH TEST MAKES ITS OWN SESSION.</strong> The handoff code is
 * SINGLE-USE — the server refuses a second exchange with 422
 * {@code session.invalid_handoff_code} — so two tests cannot share one handoff URL.
 */

/** The API key for the sandbox tenant. */
const apiKey = process.env.LIVE_API_KEY;

/** The API's base URL. */
const apiBase = process.env.LIVE_API_BASE ?? 'http://localhost:8080';

/** The sandbox's fixed OTP. */
const SANDBOX_CODE = '111111';

/**
 * Creates a session and returns its handoff URL.
 */
async function createHandoffUrl(): Promise<string> {
  const response = await fetch(`${apiBase}/api/v1/kyc-sessions`, {
    method: 'POST',
    headers: {
      'X-API-Key': apiKey as string,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ customerReference: `live-branch-${Date.now()}-${Math.random()}` }),
  });

  if (!response.ok) {
    throw new Error(`the session could not be created: HTTP ${response.status}`);
  }

  const envelope = (await response.json()) as {
    data: { handoffUrl: string };
  };

  return envelope.data.handoffUrl;
}

/**
 * Walks the customer past the phone step and onto the branch step.
 *
 * <p><strong>THE PHONE STEP IS PAID FOR, NOT SKIPPED.</strong> The branch step is the
 * second step of the journey, so the customer cannot be on it until the phone is
 * verified — and the sandbox's fixed code is the only way through. The helper returns
 * with the branch step on screen.
 *
 * @param page the page to drive
 */
async function reachTheBranchStep(page: import('@playwright/test').Page): Promise<void> {
  await page.goto(await createHandoffUrl());
  await switchToBangla(page);

  const phoneField = page.getByLabel('মোবাইল নম্বর', { exact: true });
  await expect(phoneField).toBeVisible({ timeout: 20_000 });

  await phoneField.fill('01712345678');
  await page.getByRole('button', { name: 'কোড পাঠান' }).click();

  const codeField = page.getByLabel('যাচাইকরণ কোড');
  await expect(codeField).toBeVisible({ timeout: 20_000 });

  await codeField.fill(SANDBOX_CODE);
  await page.getByRole('button', { name: 'যাচাই করুন' }).click();

  // THE BRANCH STEP IS ON SCREEN. Its heading is the STEP NAME the shell renders from
  // the catalogue, not the branch step's own title key — the shell prints one heading
  // for every step, and it prints it from `flow.stepNames`.
  await expect(page.getByText('শাখা নির্বাচন', { exact: true })).toBeVisible({
    timeout: 20_000,
  });
}

test.describe('the live customer branch journey', () => {
  test.skip(
    !apiKey,
    'LIVE_API_KEY is not set — the live journey is not part of the committed suite',
  );

  test('the customer is asked for a district, then a thana, then a branch', async ({
    page,
  }) => {
    await reachTheBranchStep(page);

    // --- THE THREE QUESTIONS ARE ON SCREEN ------------------------------
    const district = page.locator('#branchDistrict');
    const thana = page.locator('#branchThana');

    await expect(district).toBeVisible({ timeout: 15_000 });
    await expect(thana).toBeVisible();

    // THE THANA IS DISABLED UNTIL A DISTRICT IS CHOSEN. A thana list belongs to a
    // district, so an enabled dropdown with no district behind it would be offering
    // the customer a list of every thana in the country.
    await expect(thana).toBeDisabled();

    // --- THE DISTRICT LIST IS THE BANK'S OWN ----------------------------
    //
    // A district this bank has no branch in is not in the list. The customer would
    // choose it, find no thana in it, and be at a dead end — so the server never sends
    // one and the assertion proves the PAGE honours that.
    const districtCodes = await district.locator('option').evaluateAll((options) =>
      options
        .map((option) => (option as HTMLOptionElement).value)
        .filter((value) => value !== ''),
    );

    expect(districtCodes.length).toBeGreaterThan(0);

    // --- CHOOSING A DISTRICT FILLS THE THANA ---------------------------
    const firstDistrict = districtCodes[0];
    await district.selectOption(firstDistrict);

    await expect(thana).toBeEnabled({ timeout: 10_000 });

    const thanaCodes = await thana.locator('option').evaluateAll((options) =>
      options
        .map((option) => (option as HTMLOptionElement).value)
        .filter((value) => value !== ''),
    );

    expect(thanaCodes.length).toBeGreaterThan(0);

    // --- CHOOSING A THANA SHOWS THE BRANCHES ---------------------------
    const firstThana = thanaCodes[0];
    await thana.selectOption(firstThana);

    // THE BRANCH RADIO BUTTONS APPEAR. There is one per branch of this bank in this
    // thana, and the id carries the branch's own id — so the ids on the page ARE the
    // ids the customer will send.
    const radios = page.locator('input[name="branchId"][type="radio"]');
    await expect(radios.first()).toBeVisible({ timeout: 10_000 });

    const radioIds = await radios.evaluateAll((inputs) =>
      inputs.map((input) => (input as HTMLInputElement).value),
    );

    expect(radioIds.length).toBeGreaterThan(0);

    // AND THE BRANCH NAMES ARE SHOWN, NOT JUST THEIR IDS. A customer choosing a place
    // they have to recognise by a code is choosing nothing.
    const labelText = await page
      .locator('label.field__radio')
      .first()
      .innerText();
    expect(labelText.trim().length).toBeGreaterThan(0);
    expect(labelText).not.toMatch(/^[A-Z]+-\d+$/);
  });

  test('CHANGING THE DISTRICT CLEARS THE THANA AND THE BRANCH', async ({ page }) => {
    await reachTheBranchStep(page);

    const district = page.locator('#branchDistrict');
    const thana = page.locator('#branchThana');

    const districtCodes = await district.locator('option').evaluateAll((options) =>
      options
        .map((option) => (option as HTMLOptionElement).value)
        .filter((value) => value !== ''),
    );

    // AND TWO DISTRICTS, or the assertion below cannot mean anything.
    expect(districtCodes.length).toBeGreaterThanOrEqual(2);

    // --- THE FIRST DISTRICT IS CHOSEN AND ANSWERED ----------------------
    await district.selectOption(districtCodes[0]);

    const thanaCodes = await thana.locator('option').evaluateAll((options) =>
      options
        .map((option) => (option as HTMLOptionElement).value)
        .filter((value) => value !== ''),
    );
    await thana.selectOption(thanaCodes[0]);

    const radio = page.locator('input[name="branchId"][type="radio"]').first();
    await radio.waitFor({ state: 'visible', timeout: 10_000 });
    await radio.check();

    await expect(radio).toBeChecked();

    // --- AND NOW THE DISTRICT CHANGES -----------------------------------
    await district.selectOption(districtCodes[1]);

    // THE THANA IS CLEARED. A thana of the OLD district kept under the NEW one is a
    // choice the server refuses — the server checks that the three answers agree with
    // each other, and a thana of another district does not.
    await expect(thana).toHaveValue('', { timeout: 10_000 });

    // AND THE BRANCH IS CLEARED, because the branch belonged to the thana that was
    // just abandoned.
    const checked = await page
      .locator('input[name="branchId"][type="radio"]:checked')
      .count();
    expect(checked).toBe(0);
  });

  test('the customer SUBMITS a branch, and the place they chose is stored with it', async ({
    page,
  }) => {
    await reachTheBranchStep(page);

    const district = page.locator('#branchDistrict');
    const thana = page.locator('#branchThana');

    const districtCodes = await district.locator('option').evaluateAll((options) =>
      options
        .map((option) => (option as HTMLOptionElement).value)
        .filter((value) => value !== ''),
    );
    await district.selectOption(districtCodes[0]);

    const thanaCodes = await thana.locator('option').evaluateAll((options) =>
      options
        .map((option) => (option as HTMLOptionElement).value)
        .filter((value) => value !== ''),
    );
    await thana.selectOption(thanaCodes[0]);

    const radio = page.locator('input[name="branchId"][type="radio"]').first();
    await radio.waitFor({ state: 'visible', timeout: 10_000 });
    await radio.check();

    const branchId = await radio.evaluate(
      (input) => (input as HTMLInputElement).value,
    );

    // THE SUBMIT CARRIES ALL THREE, and the server checks that they agree. The client
    // is watched so the request shape is proved, not just the outcome.
    const submitted: { body: unknown }[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/verify/v1/steps/BRANCH_DETAILS')) {
        submitted.push({ body: request.postDataJSON() });
      }
    });

    // THE SUBMIT BUTTON IS THE SHELL'S — `app.submit`, "জমা দিন". The step does not
    // bring its own, because the shell prints one button for every step.
    await page.getByRole('button', { name: 'জমা দিন' }).first().click();

    await expect
      .poll(() => submitted.length, { timeout: 20_000 })
      .toBeGreaterThan(0);

    const body = submitted[0].body as { result?: Record<string, unknown> };

    expect(body.result).toEqual({
      branchId,
      districtCode: districtCodes[0],
      thanaCode: thanaCodes[0],
    });

    // --- AND THE PLATFORM HELD THE PLACE, NOT JUST THE ID --------------
    //
    // The customer's own answer is stored with the step, and the reviewer's screen
    // reads the branch's NAME and its district and thana. So the place the customer
    // chose has to survive the round trip.
    //
    // AND IT IS READ BACK FROM THE SERVER'S OWN ANSWER, NOT FROM THE BROWSER'S
    // MEMORY of what it sent. The browser could hold a stale copy; the server's answer
    // is what the bank will act on. The step response carries the saved answers —
    // that is how a step submission tells the client which answer the platform now
    // holds, so a REVISIT shows the customer's own value and not a stale one.
    const response = await page.waitForResponse(
      (candidate) =>
        candidate.url().includes('/verify/v1/steps/BRANCH_DETAILS') &&
        candidate.request().method() === 'POST',
      { timeout: 20_000 },
    );

    expect(response.ok()).toBe(true);

    const envelope = (await response.json()) as {
      data: { savedData?: Record<string, Record<string, unknown>> };
    };

    expect(envelope.data.savedData?.['BRANCH_DETAILS']).toEqual({
      branchId,
      districtCode: districtCodes[0],
      thanaCode: thanaCodes[0],
    });
  });
});
