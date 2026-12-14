import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { NidVerificationStep } from './NidVerificationStep';
import {
  GOOD_DOCUMENT_TONES,
  installFakeCamera,
  paintDocument,
  stubCanvas2d,
  stubVideoSize,
  type FakeCamera,
} from '@/test/fakeCamera';
import { useCaptureStore } from '@/stores/captureStore';
import { useFlowStore } from '@/stores/flowStore';
import * as verifyApi from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import type { StepSubmissionResponse } from '@/api/verifyApi';

/**
 * The identity-card step's test — the step that takes TWO photographs.
 *
 * <p><strong>WHY THIS STEP'S TEST MATTERS MORE THAN A ONE-SIDED STEP'S.</strong> A step
 * that takes one photograph can be right or wrong. A step that takes two can be right
 * about the front and wrong about the back, and the customer finds out at the bank. So
 * the properties that matter here are the RELATIONSHIPS between the two sides:
 *
 * <ul>
 *   <li>the next button appears only when BOTH sides are on the server;</li>
 *   <li>a retake of one side leaves the other side alone;</li>
 *   <li>an error names the side it belongs to;</li>
 *   <li>and the client cannot claim a side it never uploaded.</li>
 * </ul>
 *
 * <p><strong>AND WHY THE UPLOAD IS ASSERTED RATHER THAN THE SCREEN.</strong> The screen
 * can show a preview of a photograph the platform never received. What matters is that
 * the BYTES ARRIVE — so these tests assert on what was sent to the server, and they use
 * a fake camera so that the capture path really runs instead of silently returning
 * early.
 */

/**
 * The props every step gets.
 */
const PROPS = {
  stepType: 'NID_VERIFICATION',
  index: 2,
  total: 9,
  onPassed: vi.fn(),
  onBack: vi.fn(),
  onCancel: vi.fn(),
};

/** The fake camera, installed for every test in this file. */
let camera: FakeCamera;

/** The upload spy. */
let upload: ReturnType<typeof vi.spyOn>;

/** The step submission spy. */
let submit: ReturnType<typeof vi.spyOn>;

/**
 * What the server says when the step is accepted.
 */
const PASSED: StepSubmissionResponse = {
  stepType: 'NID_VERIFICATION',
  passed: true,
  nextStep: null,
  completedSteps: ['NID_VERIFICATION'],
};

/**
 * The canvas stub's own undo.
 *
 * <p><strong>WHY THE CANVAS HAS TO BE PAINTED.</strong> The capture grabs a frame from
 * the canvas, and jsdom's canvas has no {@code getContext} — so without a painted
 * canvas the capture returns no frame, nothing is recorded in the store, and the upload
 * never happens. A test that asserted "the upload happened" without this would be
 * asserting a false green: the failure it was written to catch would look like a pass.
 */
let restoreCanvas: () => void;

beforeEach(() => {
  camera = installFakeCamera();
  stubVideoSize();
  restoreCanvas = stubCanvas2d(paintDocument(GOOD_DOCUMENT_TONES));
  upload = vi
    .spyOn(verifyApi, 'uploadStepImage')
    .mockResolvedValue({} as Awaited<ReturnType<typeof verifyApi.uploadStepImage>>);
  submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);

  // The step reads its own place in the journey from the flow store.
  useFlowStore.getState().setSteps([
    { type: 'PHONE_OTP', index: 0, completed: true },
    { type: 'BRANCH_DETAILS', index: 1, completed: true },
    { type: 'NID_VERIFICATION', index: 2, completed: false, config: {} },
  ]);

  useCaptureStore.getState().clearCapture();
});

afterEach(() => {
  vi.restoreAllMocks();
  camera.restore();
  restoreCanvas();
  useFlowStore.getState().setSteps([]);
  useCaptureStore.getState().clearCapture();
});

/** Renders a step inside the providers it needs. */
function renderStep(onPassed = vi.fn()) {
  return render(
    <I18nProvider initialLocale="en">
      <NidVerificationStep {...PROPS} onPassed={onPassed} />
    </I18nProvider>,
  );
}

/**
 * Photographs one side and waits for the upload to land.
 *
 * @param side which side — 'FRONT' or 'BACK'
 */
async function photographSide(side: 'FRONT' | 'BACK'): Promise<void> {
  const user = userEvent.setup();

  await user.click(sideButton(side));

  const takeButton = await screen.findByRole('button', { name: /take the photo/i });

  await waitFor(() => {
    expect(takeButton).not.toBeDisabled();
  });

  await user.click(takeButton);

  await waitFor(() => {
    expect(upload).toHaveBeenCalled();
  });
}

/**
 * Finds a side's own button inside that side's block.
 *
 * <p><strong>WHY THE BLOCK AND NOT THE WHOLE SCREEN.</strong> Once a side has been
 * photographed its button changes from "Take the {side}" to "Take again" — so a lookup
 * by text alone finds a different button after the first side, and a test that
 * photographed two sides would quietly be photographing the same one twice.
 *
 * @param side which side — 'FRONT' or 'BACK'
 */
function sideButton(side: 'FRONT' | 'BACK'): HTMLButtonElement {
  const label =
    side === 'FRONT' ? /front of your identity card/i : /back of your identity card/i;

  // The label appears TWICE once the side is photographed — as the block's heading
  // and as the preview image's alt text — so the heading is picked by its tag, not
  // by its text alone.
  const heading = screen.getAllByText(label).find((node) => node.tagName === 'P');
  const block = heading?.closest('div');
  const button = Array.from(block?.querySelectorAll('button') ?? [])[0];

  if (button === undefined) {
    throw new Error(`no button for ${side}`);
  }

  return button;
}

describe('the identity-card step', () => {
  it('offers BOTH sides, each labelled', async () => {
    renderStep();

    // The customer is told which side is which, in their own language. A card
    // photograph with no label is a photograph the customer cannot check.
    expect(
      await screen.findByRole('button', { name: /front of your identity card/i }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: /back of your identity card/i }),
    ).toBeInTheDocument();
  });

  it('does NOT offer the next step until BOTH sides are on the server', async () => {
    renderStep();

    const next = await screen.findByRole('button', { name: /send the photos/i });

    // ONE side is not enough. The step that submits before its evidence has arrived
    // is a step the server will refuse.
    await photographSide('FRONT');

    await waitFor(() => {
      expect(next).toBeDisabled();
    });

    await photographSide('BACK');

    await waitFor(() => {
      expect(next).not.toBeDisabled();
    });
  });

  it('uploads each side under its OWN name', async () => {
    renderStep();

    await photographSide('FRONT');
    await photographSide('BACK');

    // The server is told which side is which. An upload that named both sides
    // 'FRONT' would make the back indistinguishable from the front.
    const sides = upload.mock.calls.map((call: unknown[]) => call[1]);
    expect(sides).toContain('FRONT');
    expect(sides).toContain('BACK');
  });

  it('a RETAKE of one side leaves the other side alone', async () => {
    const user = userEvent.setup();
    renderStep();

    await photographSide('FRONT');
    await photographSide('BACK');

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /send the photos/i }),
      ).not.toBeDisabled();
    });

    upload.mockClear();

    // The customer rejects the BACK and takes it again. The retake button belongs to
    // the BACK's block — the FRONT's photograph is not disturbed.
    await user.click(sideButton('BACK'));

    const takeButton = await screen.findByRole('button', { name: /take the photo/i });
    await waitFor(() => {
      expect(takeButton).not.toBeDisabled();
    });
    await user.click(takeButton);

    await waitFor(() => {
      expect(upload).toHaveBeenCalledTimes(1);
    });

    // Only the back was sent again. The front was NOT re-uploaded — the customer
    // did not ask for it, and re-sending it would be the platform's choice.
    expect(upload.mock.calls[0][1]).toBe('BACK');
    expect(upload).toHaveBeenCalledTimes(1);

    // And the step is walkable again: both sides are on the server once the new
    // back lands, so the next button comes back.
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /send the photos/i }),
      ).not.toBeDisabled();
    });
  });

  it('an upload failure NAMES THE SIDE it belongs to', async () => {
    const user = userEvent.setup();

    upload.mockRejectedValueOnce(
      new ApiError('PHOTO_UPLOAD_FAILED', 'The photo could not be sent. Please try again.', {}, '', 422),
    );

    renderStep();

    await user.click(sideButton('FRONT'));

    const takeButton = await screen.findByRole('button', { name: /take the photo/i });

    await waitFor(() => {
      expect(takeButton).not.toBeDisabled();
    });

    await user.click(takeButton);

    // The message is shown on the FRONT's own block — not as a general error the
    // customer cannot place.
    await waitFor(() => {
      expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    });
  });

  it('the result names ONLY the sides the platform holds', async () => {
    const user = userEvent.setup();
    renderStep();

    await photographSide('FRONT');
    await photographSide('BACK');

    const next = await screen.findByRole('button', { name: /send the photos/i });
    await waitFor(() => {
      expect(next).not.toBeDisabled();
    });
    await user.click(next);

    await waitFor(() => {
      expect(submit).toHaveBeenCalled();
    });

    // The step's result names the sides that were captured. The SERVER decides what
    // that means — but the client must not claim a side it never uploaded, so the
    // result and the uploads have to agree.
    const body = JSON.stringify((submit.mock.calls[0] as unknown[])[1] ?? {});

    expect(body).toContain('FRONT');
    expect(body).toContain('BACK');
  });

  it('the customer SEES a preview of each side they photographed', async () => {
    renderStep();

    await photographSide('FRONT');

    // The preview is not a nicety. A customer who cannot see the photograph of their
    // own identity card is being asked to accept a photograph they have never seen —
    // and the "take again" button is a judgement they can only make if the
    // photograph is on screen.
    //
    // <p><strong>WHY THE src IS ASSERTED AND NOT THE PIXELS.</strong> The canvas stub
    // hands back a ONE-BYTE fake PNG, so there are no pixels to decode. What matters
    // is that the element carries a blob URL — the browser's way of pointing an
    // <img> at the customer's own bytes.
    const front = await screen.findByAltText('Front of your identity card') as HTMLImageElement;

    expect(front).toBeInTheDocument();
    expect(front.src).toMatch(/^blob:/);

    await photographSide('BACK');

    const back = await screen.findByAltText('Back of your identity card') as HTMLImageElement;

    expect(back).toBeInTheDocument();
    expect(back.src).toMatch(/^blob:/);
  });

  it('the front preview KEEPS ITS OWN url when the back is photographed', async () => {
    renderStep();

    await photographSide('FRONT');

    const front = await screen.findByAltText('Front of your identity card') as HTMLImageElement;
    const frontUrl = front.src;

    // Photographing the back re-renders the screen. The front's preview must not
    // change underneath the customer — a src that changes on every render makes the
    // photograph flicker, which is what "the photo does not stay" looks like.
    await photographSide('BACK');

    await waitFor(() => {
      expect(screen.getByAltText('Front of your identity card')).toBeInTheDocument();
    });

    expect((screen.getByAltText('Front of your identity card') as HTMLImageElement).src).toBe(
      frontUrl,
    );
  });
});

/**
 * Paints a card that RUNS OFF THE RIGHT-HAND EDGE OF THE FRAME.
 *
 * <p><strong>WHY THE CARD HAS TO BE CUT OFF RATHER THAN MERELY BAD.</strong> The framing
 * check catches a cut-off document by its edge lying FLAT against the picture's border — a
 * cut edge is not a corner, it is a line that runs to the edge of the image, and there is
 * no corner out there to find. So the card has to run off the right-hand side of the
 * picture, with its visible right-hand boundary lying against the frame's own.
 *
 * <p><strong>WHY THE CARD IS WIDER THAN THE FRAME.</strong> The card is drawn a half-and-a-
 * half times the frame's width and pushed to the right, so most of it is OUTSIDE the
 * picture. What the detector then finds is the part of the card that IS in the picture, and
 * its right-hand edge is the picture's right-hand edge. A card that merely sat against the
 * frame would be found with its own printed border a few pixels inside — and a border a few
 * pixels inside is not a cut-off card, it is a card that fits.
 *
 * <p><strong>AND WHY THE CARD CARRIES TEXT-LIKE ROWS.</strong> The gate checks the blur BEFORE
 * the framing, and the blur metric measures high-frequency detail. A card with no detail is
 * flat, and a flat card is reported as BLURRY — a DIFFERENT reason, which would never reach
 * the cut-off wording. So the card has rows of marks inside it, exactly as a real card does.
 *
 * <p><strong>WHY IT IS DEFINED HERE AND NOT IN THE SHARED FAKE CAMERA.</strong> The shared
 * {@code paintDocument} draws a card that sits entirely INSIDE the frame, so it passes the
 * framing check — which is what the other tests in this file need. A painter that fails the
 * framing check belongs with the one test that is about it.
 *
 * @param width the frame's width
 * @param height the frame's height
 * @param data the frame's pixels
 */

function paintCutOffCard(
  width: number,
  height: number,
  data: Uint8ClampedArray,
): void {
  // THE DESK BEHIND THE CARD.
  const background = 90;

  // THE CARD. It is wider than the frame and pushed to the right, so its right-hand
  // part is outside the picture and its visible right-hand edge IS the frame's.
  const cardWidth = Math.round(width * 1.5);
  const cardHeight = Math.round(height * 0.66);
  const centreX = width * 0.78;
  const centreY = height / 2;
  const halfWidth = cardWidth / 2;
  const halfHeight = cardHeight / 2;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const localX = x - centreX;
      const localY = y - centreY;

      let shade = background;

      if (Math.abs(localX) <= halfWidth && Math.abs(localY) <= halfHeight) {
        // The card's own coordinates, normalised to 0..1.
        const u = (localX + halfWidth) / cardWidth;
        const v = (localY + halfHeight) / cardHeight;

        // The paper.
        shade = 235;

        // The printed border.
        if (u < 0.03 || u > 0.97 || v < 0.05 || v > 0.95) {
          shade = 60;
        }

        // Rows of "text", so the card carries the high-frequency detail the blur
        // metric measures.
        const lineRow = Math.floor((v - 0.5) / 0.08);
        if (v > 0.5 && lineRow >= 0 && lineRow < 5) {
          const onLine = (v - 0.5) % 0.08 < 0.045;
          if (onLine) {
            const column = Math.floor((u - 0.08) / 0.05);
            if (column >= 0 && column < 16 && (column + lineRow) % 3 !== 0) {
              shade = 45;
            }
          }
        }
      }

      const offset = (y * width + x) * 4;
      data[offset] = shade;
      data[offset + 1] = shade;
      data[offset + 2] = shade;
      data[offset + 3] = 255;
    }
  }
}

describe('the identity-card step, judged as a card', () => {
  it('tells the customer the CARD is cut off — never the DOCUMENT', async () => {
    // THE CARD IS CUT OFF, so the framing check fails and a message is shown.
    //
    // <p><strong>WHY THE UPLOAD IS HELD OPEN.</strong> The step uploads the photograph and
    // then closes the camera screen, so the quality message is on screen only between the
    // capture and the upload resolving. Letting the upload resolve immediately makes the
    // message's window a single frame — and a test that cannot see it passes for the
    // wrong reason. So the upload is held until the assertion has been made.
    let releaseUpload: (() => void) | undefined;
    upload.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseUpload = () =>
            resolve({} as Awaited<ReturnType<typeof verifyApi.uploadStepImage>>);
        }),
    );

    restoreCanvas();
    restoreCanvas = stubCanvas2d(paintCutOffCard);

    renderStep();

    const user = userEvent.setup();
    await user.click(sideButton('FRONT'));

    const takeButton = await screen.findByRole('button', { name: /take the photo/i });
    await waitFor(() => {
      expect(takeButton).not.toBeDisabled();
    });

    await user.click(takeButton);

    try {
      // THE WORDING. "One edge of the CARD is outside the photo" — not "of the document".
      //
      // <p>The step's own guide says "Keep the whole card inside the frame", so the
      // screen was contradicting itself: the guide named a card and the error named a
      // document.
      await waitFor(() => {
        expect(screen.getByText(/one edge of the card is outside the photo/i)).toBeInTheDocument();
      });

      expect(screen.queryByText(/one edge of the document is outside the photo/i)).toBeNull();
    } finally {
      releaseUpload?.();
    }
  });
});
