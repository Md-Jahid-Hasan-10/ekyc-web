import { expect, test } from '@playwright/test';
import { switchToBangla } from './locale';

/**
 * THE LIVE SEND-CODE JOURNEY.
 *
 * <p>This spec talks to the REAL running stack — the real API, the real Postgres, the
 * real session. The committed {@code flow.spec.ts} scripts the API, so it cannot catch a
 * defect where the client's request shape and the server's contract disagree. This one
 * can: it drives the browser through a real handoff, into a real session, and asserts
 * that clicking "Send code" produces a code field rather than the message the customer
 * reported.
 *
 * <p><strong>WHY IT IS NOT PART OF THE COMMITTED SUITE.</strong> It needs a running
 * stack and a sandbox API key, so it is skipped unless {@code LIVE_API_KEY} is set. The
 * committed suite keeps its value — it is the client-side regression net — and this one
 * is the seam check, run against the server as it actually is.
 *
 * <p><strong>WHY EACH TEST MAKES ITS OWN SESSION.</strong> The handoff code is
 * SINGLE-USE — the server refuses a second exchange with 422
 * {@code session.invalid_handoff_code} — so two tests cannot share one handoff URL. A
 * shared URL would make the second test fail for a reason that has nothing to do with
 * what it is testing.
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
    body: JSON.stringify({ customerReference: `live-${Date.now()}-${Math.random()}` }),
  });

  if (!response.ok) {
    throw new Error(`the session could not be created: HTTP ${response.status}`);
  }

  const envelope = (await response.json()) as {
    data: { handoffUrl: string };
  };

  return envelope.data.handoffUrl;
}

test.describe('the live send-code journey', () => {
  test.skip(
    !apiKey,
    'LIVE_API_KEY is not set — the live journey is not part of the committed suite',
  );

  test('the handoff code is exchanged ONCE, and the customer reaches the phone step', async ({
    page,
  }) => {
    const exchanges: string[] = [];
    const otpSends: { url: string; body: unknown }[] = [];
    const stepCalls: string[] = [];

    page.on('request', (request) => {
      const url = request.url();
      if (url.includes('/api/v1/sessions/exchange')) {
        exchanges.push(url);
      }
      if (url.includes('/verify/v1/otp/')) {
        otpSends.push({ url, body: request.postDataJSON() });
      }
      if (url.includes('/verify/v1/steps/')) {
        stepCalls.push(url);
      }
    });

    await page.goto(await createHandoffUrl());
    await switchToBangla(page);

    // The customer lands on the phone step.
    const phoneField = page.getByLabel('মোবাইল নম্বর', { exact: true });
    await expect(phoneField).toBeVisible({ timeout: 20_000 });

    // THE HANDOFF CODE IS EXCHANGED ONCE. React's StrictMode mounts every component
    // twice in development, and the code is single-use — so a second exchange is
    // refused by the server and the customer is stranded on the first screen. Measured
    // on 11 Dec 2026: the exchange was sent twice and the page showed a generic error.
    expect(exchanges.length).toBe(1);

    await phoneField.fill('01712345678');
    await page.getByRole('button', { name: 'কোড পাঠান' }).click();

    // THE CODE FIELD APPEARS. This is the assertion the customer's bug report failed.
    await expect(page.getByLabel('যাচাইকরণ কোড')).toBeVisible({ timeout: 20_000 });

    // THE SEND WENT TO THE OTP ISSUE ROUTE, not to the step endpoint.
    expect(otpSends.length).toBe(1);
    expect(otpSends[0].url).toContain('/verify/v1/otp/phone');
    expect(otpSends[0].body).toEqual({ phoneNumber: '01712345678' });
    expect(stepCalls.length).toBe(0);

    // AND THE REPORTED MESSAGE IS NOT ON THE PAGE.
    await expect(
      page.getByText('The code you entered was not sent. Check it and try again.'),
    ).toHaveCount(0);
  });

  test('the customer verifies the code and advances to the next step', async ({ page }) => {
    await page.goto(await createHandoffUrl());
    await switchToBangla(page);

    const phoneField = page.getByLabel('মোবাইল নম্বর', { exact: true });
    await expect(phoneField).toBeVisible({ timeout: 20_000 });

    await phoneField.fill('01712345678');
    await page.getByRole('button', { name: 'কোড পাঠান' }).click();

    const codeField = page.getByLabel('যাচাইকরণ কোড');
    await expect(codeField).toBeVisible({ timeout: 20_000 });

    // The sandbox runs in FIXED MODE, so the code is always this one.
    await codeField.fill(SANDBOX_CODE);
    await page.getByRole('button', { name: 'যাচাই করুন' }).click();

    // THE CUSTOMER ADVANCES. The phone step is done and the next step is on screen.
    await expect(page.getByText('ধাপ ২', { exact: false }).first()).toBeVisible({
      timeout: 20_000,
    });
  });
});
