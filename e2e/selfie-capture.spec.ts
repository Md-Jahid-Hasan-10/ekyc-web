import { expect, test } from '@playwright/test';

/**
 * The selfie capture, in a browser.
 *
 * <p><strong>WHY THIS SUITE EXISTS AND WHY IT NEEDS A BROWSER.</strong> The selfie was
 * being judged and rectified as a DOCUMENT. The document detector found a spurious
 * quadrilateral in the eye-and-mouth region of the face, so the capture was reported as
 * a cut-off document, and the auto-crop rectified that quadrilateral onto an identity
 * card's landscape rectangle — 1024 × 640. The customer was shown a stretched, blurry
 * LANDSCAPE image of their own face, under the message "One edge of the document is
 * outside the photo. Move the phone back a little."
 *
 * <p>Both halves of that are invisible to a unit test: the rectified image's INTRINSIC
 * SIZE is a property of a real canvas and a real blob, and the wording is a property of
 * the rendered page. So this suite drives the real browser with a fake camera and
 * asserts on the two things a customer would notice.
 *
 * <p><strong>AND WHY THE SERVER IS SCRIPTED.</strong> The server's own endpoints are
 * proved elsewhere; what is under test here is the CLIENT's half — the camera, the
 * capture, the crop, and the message.
 */

/**
 * Wraps a payload in the API's response envelope.
 */
function envelope(data: unknown): { data: unknown; error: null; requestId: string } {
  return { data, error: null, requestId: 'selfie-request-id' };
}

/**
 * Scripts the API for a journey whose only step is the selfie.
 */
async function scriptFaceApi(page: import('@playwright/test').Page): Promise<void> {
  await page.route('**/api/v1/sessions/exchange', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        envelope({
          sessionToken: 'selfie-token',
          session: {
            sessionId: 'session-selfie-1',
            customerReference: 'REF-SELFIE-001',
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
            sessionId: 'session-selfie-1',
            customerReference: 'REF-SELFIE-001',
            status: 'IN_PROGRESS',
            enabled: [
              { stepType: 'FACE_VERIFICATION', position: 0, status: 'PENDING', completed: false },
            ],
            completed: [],
            next: {
              stepType: 'FACE_VERIFICATION',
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

    // THE UPLOAD.
    if (path.includes('/images') && method === 'POST') {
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
            stepType: 'FACE_VERIFICATION',
            passed: true,
            nextStep: null,
            completedSteps: ['FACE_VERIFICATION'],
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
        requestId: 'selfie-request-id',
      }),
    });
  });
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

test.describe('the selfie capture', () => {
  test('the photograph is NOT rectified onto the identity card\'s landscape rectangle', async ({
    page,
  }) => {
    await scriptFaceApi(page);

    await page.goto('/flow/session-selfie-1?code=selfie-code');

    const shutter = page.getByRole('button', { name: /^take the selfie$/i }).last();
    await expect(shutter).toBeEnabled({ timeout: 20_000 });
    await shutter.click();

    const preview = page.getByAltText('Your selfie');
    await expect(preview).toBeVisible({ timeout: 20_000 });

    const painted = await preview.evaluate((node) => {
      const img = node as HTMLImageElement;
      return {
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      };
    });

    // THE BUG. The document path rectifies to 1024 × 640 — the identity card's size,
    // the card's landscape aspect ratio. A selfie must never come out at that size,
    // because a card's aspect ratio is not a face's and rectifying onto it stretches
    // the face.
    //
    // <p><strong>WHY THIS IS THE TEST WITH TEETH.</strong> Remove the FACE early return
    // in {@code evaluateCapture} and the selfie goes back through the auto-crop — and
    // the preview comes back at exactly 1024 × 640, failing this assertion while every
    // other test in this file still passes.
    expect(painted.complete).toBe(true);
    expect(painted.naturalWidth).not.toBe(1024);
    expect(painted.naturalHeight).not.toBe(640);
  });

  test('the customer is NEVER told that a DOCUMENT edge is outside the photo', async ({ page }) => {
    await scriptFaceApi(page);

    // THE FRAME IS DIMMED, SO THE GATE FAILS AND A MESSAGE IS SHOWN.
    //
    // <p><strong>WHY THE TEST HAS TO MAKE THE CAPTURE FAIL.</strong> The point of this
    // test is the WORDING the customer is shown, and a capture that PASSES the gate
    // shows no wording at all — so the assertion would pass for the wrong reason,
    // proving only that the screen was empty. Chromium's fake camera produces a frame
    // that passes the gate, so the frame is dimmed here to force the failure.
    //
    // <p>The frame is dimmed at the source: the capture path draws the video into a
    // canvas and reads the pixels back, so overriding `getImageData` changes exactly
    // what the quality gate sees, and nothing else.
    //
    // <p><strong>WHY IT IS OVERRIDDEN ON THE CONTEXT AND NOT ON THE ELEMENT.</strong>
    // The capture path calls {@code context.getImageData(...)} — the method on the 2D
    // CONTEXT object it got from {@code getContext('2d')}, not the one on the canvas
    // ELEMENT. Overriding the element's prototype would change nothing the capture
    // path ever calls.
    await page.addInitScript(() => {
      const originalGetContext = HTMLCanvasElement.prototype.getContext;

      HTMLCanvasElement.prototype.getContext = function getContext(
        this: HTMLCanvasElement,
        contextId: string,
        options?: unknown,
      ) {
        const context = originalGetContext.call(this, contextId, options);

        if (contextId !== '2d' || context === null) {
          return context;
        }

        const originalGetImageData = context.getImageData.bind(context);

        context.getImageData = (
          x: number,
          y: number,
          width: number,
          height: number,
          settings?: ImageDataSettings,
        ) => {
          const pixels = originalGetImageData(x, y, width, height, settings);

          // A DIM FRAME. Every pixel scaled right down, so the frame's mean luminance
          // falls below the exposure floor and the gate reports TOO_DARK.
          for (let index = 0; index < pixels.data.length; index += 4) {
            pixels.data[index] = 20;
            pixels.data[index + 1] = 20;
            pixels.data[index + 2] = 20;
            pixels.data[index + 3] = 255;
          }

          return pixels;
        };

        return context;
      };
    });

    await page.goto('/flow/session-selfie-1?code=selfie-code');

    const shutter = page.getByRole('button', { name: /^take the selfie$/i }).last();
    await expect(shutter).toBeEnabled({ timeout: 20_000 });
    await shutter.click();

    await expect(page.getByAltText('Your selfie')).toBeVisible({ timeout: 20_000 });

    // THE MESSAGE IS ON SCREEN. Without this, the assertions below would pass on an
    // empty screen.
    await expect(page.getByText(/too dark/i).first()).toBeVisible({ timeout: 20_000 });

    // THE OTHER HALF OF THE BUG. The capture was reported as DOCUMENT_CUT_OFF, and the
    // customer was shown document wording on a selfie screen: "One edge of the
    // document is outside the photo. Move the phone back a little." There is no
    // document in the customer's hands, so there is nothing they can do about it.
    //
    // <p><strong>WHY THE WHOLE PAGE IS CHECKED AND NOT ONE ELEMENT.</strong> The
    // message could be in the shell's error strip or in the step's own note, and
    // checking one of them would leave the other unchecked.
    const text = (await page.locator('body').innerText()).toLowerCase();

    expect(text).not.toContain('one edge of the document');
    expect(text).not.toContain('outside the photo');
    expect(text).not.toContain('document was not found');
  });

  test('the photograph the customer is shown is a REAL image, not an empty box', async ({
    page,
  }) => {
    await scriptFaceApi(page);

    await page.goto('/flow/session-selfie-1?code=selfie-code');

    const shutter = page.getByRole('button', { name: /^take the selfie$/i }).last();
    await expect(shutter).toBeEnabled({ timeout: 20_000 });
    await shutter.click();

    const preview = page.getByAltText('Your selfie');
    await expect(preview).toBeVisible({ timeout: 20_000 });

    const painted = await preview.evaluate((node) => {
      const img = node as HTMLImageElement;
      return {
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        src: img.src,
      };
    });

    expect(painted.complete).toBe(true);
    expect(painted.naturalWidth).toBeGreaterThan(0);
    expect(painted.naturalHeight).toBeGreaterThan(0);
    expect(painted.src).toMatch(/^blob:/);
  });
});
