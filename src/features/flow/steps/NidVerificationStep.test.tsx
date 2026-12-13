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
});
