import { expect, test } from '@playwright/test';

/**
 * The two-sided capture, in a browser.
 *
 * <p><strong>WHY THIS SUITE EXISTS AND WHY IT NEEDS A BROWSER.</strong> The identity-card
 * step photographs BOTH sides of the card, one after the other, and the two things that
 * go wrong there are both invisible to a unit test:
 *
 * <ul>
 *   <li>the preview of the FRONT has to SURVIVE the customer photographing the BACK —
 *       and it survives only if it is not unmounted, which is a property of where it
 *       sits in the React tree, not of what it renders; and</li>
 *   <li>the camera has to keep WORKING after the video element is re-created for the
 *       second side — and it keeps working only if the browser is told to play the new
 *       element, which no assertion on the DOM can see.</li>
 * </ul>
 *
 * <p>So this suite drives the REAL browser with a fake camera, and it asserts on the
 * two things that a customer would notice if they broke: the photograph is still there,
 * and the second photograph is actually taken.
 *
 * <p><strong>AND WHY THE SERVER IS SCRIPTED.</strong> The server's own endpoints are
 * proved elsewhere; what is under test here is the CLIENT's half — the camera, the
 * capture, the preview's lifetime, and the two uploads.
 */

/**
 * Wraps a payload in the API's response envelope.
 */
function envelope(data: unknown): { data: unknown; error: null; requestId: string } {
  return { data, error: null, requestId: 'two-sided-request-id' };
}

/**
 * Scripts the API for a journey whose only step is the identity card.
 *
 * @param page the page
 * @returns the uploads the client made, in order
 */
async function scriptCardApi(page: import('@playwright/test').Page): Promise<string[]> {
  const uploads: string[] = [];

  await page.route('**/api/v1/sessions/exchange', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        envelope({
          sessionToken: 'two-sided-token',
          session: {
            sessionId: 'session-two-sided-1',
            customerReference: 'REF-TWO-SIDED-001',
            status: 'IN_PROGRESS',
            currentStep: null,
            currentStepIndex: 0,
          },
          phoneLastDigits: '5678',
        }),
      ),
    });
  });

  await page.route('**/verify/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();

    if (path === '/verify/v1/session') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            sessionId: 'session-two-sided-1',
            customerReference: 'REF-TWO-SIDED-001',
            status: 'IN_PROGRESS',
            enabled: [
              { stepType: 'NID_VERIFICATION', position: 0, status: 'PENDING', completed: false },
            ],
            completed: [],
            next: {
              stepType: 'NID_VERIFICATION',
              position: 0,
              completed: false,
              config: {},
            },
            progress: { completed: 0, total: 1 },
            expiresAt: '2030-01-01T00:00:00Z',
            phoneLastDigits: '5678',
          }),
        ),
      });
      return;
    }

    // THE UPLOAD. The client posts the photograph under its own side's name.
    if (path.includes('/images') && method === 'POST') {
      uploads.push(path);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({ ok: true })),
      });
      return;
    }

    if (path.startsWith('/verify/v1/steps/') && method === 'POST') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            stepType: 'NID_VERIFICATION',
            passed: true,
            nextStep: null,
            completedSteps: ['NID_VERIFICATION'],
          }),
        ),
      });
      return;
    }

    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({
        data: null,
        error: { code: 'NOT_FOUND', message: 'no such endpoint' },
        requestId: 'two-sided-request-id',
      }),
    });
  });

  return uploads;
}

// THE FAKE CAMERA. Chromium's fake device produces a synthetic frame, which is what
// lets a machine with no camera run this suite at all.
//
// <p><strong>WHY THIS IS AT THE TOP LEVEL.</strong> A {@code launchOptions} override
// inside a describe group forces a new worker, which Playwright refuses.
test.use({
  launchOptions: {
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  },
});

test.describe('the two-sided capture', () => {
  test('BOTH sides are photographed, and BOTH uploads reach the server', async ({ page }) => {
    const uploads = await scriptCardApi(page);

    await page.goto('/flow/session-two-sided-1?code=two-sided-code');

    await expect(
      page.getByRole('button', { name: /front of your identity card/i }),
    ).toBeVisible({ timeout: 20_000 });

    // The front.
    await page.getByRole('button', { name: /front of your identity card/i }).click();
    const shutter = page.getByRole('button', { name: /take the photo/i });
    await expect(shutter).toBeEnabled({ timeout: 20_000 });
    await shutter.click();

    await expect(page.getByAltText('Front of your identity card')).toBeVisible({
      timeout: 20_000,
    });

    // The back.
    await page.getByRole('button', { name: /back of your identity card/i }).click();
    const shutter2 = page.getByRole('button', { name: /take the photo/i });
    await expect(shutter2).toBeEnabled({ timeout: 20_000 });
    await shutter2.click();

    await expect(page.getByAltText('Back of your identity card')).toBeVisible({
      timeout: 20_000,
    });

    // BOTH uploads arrived. A single upload means the second photograph was silently
    // dropped — the shutter was offered before the new video element had a frame, so
    // the capture grabbed nothing and the customer photographed the back of their
    // card for nothing.
    //
    // <p><strong>WHY THIS IS THE TEST WITH TEETH.</strong> Reverting the shutter's gate
    // from "the element has a frame" to "the stream is open" makes THIS test fail and
    // leaves the other two passing. The other two assert on the preview, which is
    // about the first photograph; this one is about the second one actually being
    // taken.
    await expect.poll(() => uploads.length, { timeout: 20_000 }).toBe(2);
  });

  test('the FRONT photograph STAYS while the back is photographed', async ({ page }) => {
    await scriptCardApi(page);

    await page.goto('/flow/session-two-sided-1?code=two-sided-code');

    await expect(
      page.getByRole('button', { name: /front of your identity card/i }),
    ).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: /front of your identity card/i }).click();
    const shutter = page.getByRole('button', { name: /take the photo/i });
    await expect(shutter).toBeEnabled({ timeout: 20_000 });
    await shutter.click();

    const front = page.getByAltText('Front of your identity card');
    await expect(front).toBeVisible({ timeout: 20_000 });
    const frontUrl = await front.getAttribute('src');

    // THE URL IS THE EVIDENCE. The preview is rendered from a blob URL, and the blob
    // URL is what a browser holds the customer's photograph behind. If the URL changes,
    // the preview was unmounted and remounted — and the customer's photograph of the
    // front of their identity card was thrown away and replaced while they were
    // photographing the back of it.
    expect(frontUrl).toMatch(/^blob:/);

    await page.getByRole('button', { name: /back of your identity card/i }).click();
    const shutter2 = page.getByRole('button', { name: /take the photo/i });
    await expect(shutter2).toBeEnabled({ timeout: 20_000 });
    await shutter2.click();

    await expect(page.getByAltText('Back of your identity card')).toBeVisible({
      timeout: 20_000,
    });

    const frontAfter = await page.getByAltText('Front of your identity card').getAttribute('src');
    expect(frontAfter).toBe(frontUrl);
  });

  test('the photograph the customer is shown is a REAL image, not an empty box', async ({
    page,
  }) => {
    await scriptCardApi(page);

    await page.goto('/flow/session-two-sided-1?code=two-sided-code');

    await expect(
      page.getByRole('button', { name: /front of your identity card/i }),
    ).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: /front of your identity card/i }).click();
    const shutter = page.getByRole('button', { name: /take the photo/i });
    await expect(shutter).toBeEnabled({ timeout: 20_000 });
    await shutter.click();

    const front = page.getByAltText('Front of your identity card');
    await expect(front).toBeVisible({ timeout: 20_000 });

    // THE WHITE BOX. This is the customer's actual complaint: after the shutter, the
    // preview is a WHITE rectangle. A white rectangle is an <img> whose source has
    // loaded but carries no pixels — which is exactly what a revoked blob URL or an
    // empty frame looks like from the customer's side.
    const painted = await front.evaluate((node) => {
      const img = node as HTMLImageElement;
      return {
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      };
    });

    expect(painted.complete).toBe(true);
    expect(painted.naturalWidth).toBeGreaterThan(0);
    expect(painted.naturalHeight).toBeGreaterThan(0);
  });

  test('the preview is the PHOTOGRAPH, not a magnified fragment of it', async ({ page }) => {
    await scriptCardApi(page);

    await page.goto('/flow/session-two-sided-1?code=two-sided-code');

    await expect(
      page.getByRole('button', { name: /front of your identity card/i }),
    ).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: /front of your identity card/i }).click();
    const shutter = page.getByRole('button', { name: /take the photo/i });
    await expect(shutter).toBeEnabled({ timeout: 20_000 });
    await shutter.click();

    const front = page.getByAltText('Front of your identity card');
    await expect(front).toBeVisible({ timeout: 20_000 });

    // THE SIZE OF THE PICTURE THE CUSTOMER IS SHOWN.
    //
    // <p><strong>WHY THE PREVIEW WAS A PALE WASH.</strong> The document detector found a
    // quadrilateral in the MIDDLE of the frame — the Chromium fake camera's pattern is
    // full of them — and the auto-crop stretched that fragment to the card's 1024 x 640.
    // So the customer was shown a 96-pixel patch of their own photograph blown up five
    // times across, which is a pale, washed-out rectangle that is not their card.
    //
    // <p><strong>WHY THE ASSERTION IS ABOUT THE PICTURE AND NOT ABOUT THE FIX.</strong> The
    // rule is a property of the photograph, and it holds whichever way the code is
    // written: a magnified preview is WIDER than the frame it came from. The camera
    // frame is 640 wide; the crop's output is 1024 wide. So "the preview is wider than
    // the frame" is the symptom, stated in a way that does not depend on the
    // implementation.
    const painted = await front.evaluate((node) => {
      const img = node as HTMLImageElement;
      return {
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      };
    });

    // The frame Chromium's fake camera produces is 640 x 480.
    expect(painted.naturalWidth).toBeLessThanOrEqual(640);
    expect(painted.naturalHeight).toBeLessThanOrEqual(480);
  });

  test('the customer is told about the CARD, never about a DOCUMENT', async ({ page }) => {
    await scriptCardApi(page);

    // THE MESSAGE IS TRANSIENT, SO IT IS RECORDED RATHER THAN POLLED FOR.
    //
    // <p><strong>WHY A MUTATION OBSERVER AND NOT A getByText.</strong> The step uploads
    // the photograph and then closes the camera screen, so the quality message is on
    // screen only between the capture and the upload resolving. A locator that waits
    // for the text can easily arrive after the message is gone — and then it either
    // times out, or (worse, if it is written as a negative assertion) passes on an
    // empty screen. So every quality line the page ever shows is written into a log
    // as it appears, and the log is what the assertions read.
    //
    // <p><strong>WHY THE LOG MUST NOT BE EMPTY.</strong> A negative assertion — "the
    // page never says 'document'" — is satisfied by a page that says nothing at all.
    // So the log is asserted to be non-empty FIRST, and only then is it checked for the
    // absence of the wrong word. Without that, the negative assertions would pass for
    // the wrong reason.
    await page.addInitScript(() => {
      const w = window as unknown as { __qualityLog: string[] };
      w.__qualityLog = [];

      const observer = new MutationObserver(() => {
        const notes = document.querySelectorAll('.field__note, [role="alert"], [role="status"]');
        notes.forEach((node) => {
          const text = (node.textContent ?? '').trim();
          if (text.length > 0) {
            w.__qualityLog.push(text);
          }
        });
      });

      const start = () => {
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      };

      if (document.body !== null) {
        start();
      } else {
        document.addEventListener('DOMContentLoaded', start);
      }
    });

    await page.goto('/flow/session-two-sided-1?code=two-sided-code');

    await expect(
      page.getByRole('button', { name: /front of your identity card/i }),
    ).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: /front of your identity card/i }).click();
    const shutter = page.getByRole('button', { name: /take the photo/i });
    await expect(shutter).toBeEnabled({ timeout: 20_000 });
    await shutter.click();

    // THE CAPTURE FAILS THE FRAMING CHECK, SO A MESSAGE IS SHOWN.
    //
    // <p><strong>WHY NO CANVAS OVERRIDE IS NEEDED HERE.</strong> The selfie spec
    // dims the frame to force a failure, because the face path's dim frame yields
    // TOO_DARK and the face's and the document's TOO_DARK messages are word-for-word
    // identical — so that trick cannot tell the vocabularies apart. Here the
    // UNMODIFIED Chromium fake-camera frame already yields DOCUMENT_CUT_OFF, which is
    // the exact wording in the customer's screenshot, so the frame needs no help.
    await expect
      .poll(
        async () =>
          (await page.evaluate(
            () => (window as unknown as { __qualityLog: string[] }).__qualityLog,
          )).join('\n'),
        { timeout: 20_000 },
      )
      .toMatch(/edge of the card/i);

    const log = (
      await page.evaluate(() => (window as unknown as { __qualityLog: string[] }).__qualityLog)
    ).join('\n');

    // THE MESSAGE WAS REALLY SHOWN. Without this, the negative assertion below would
    // be satisfied by a page that showed nothing at all.
    expect(log.length).toBeGreaterThan(0);

    // THE BUG. The screen's own guide says "Keep the whole CARD inside the frame", and
    // then told the customer "one edge of the DOCUMENT is outside the photo" — the
    // screen contradicting itself, and naming a thing the customer was not holding.
    //
    // <p><strong>WHY THIS IS THE TEST WITH TEETH.</strong> Change 'CARD' to 'DOCUMENT'
    // in the NID step and this assertion fails with the screenshot's exact string,
    // while every other test in this file still passes.
    expect(log).not.toMatch(/edge of the document/i);
    expect(log).not.toMatch(/document was not found/i);
  });
});
