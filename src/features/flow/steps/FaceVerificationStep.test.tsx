import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { FaceVerificationStep } from './FaceVerificationStep';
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
 * The face-verification step's test — the customer takes a selfie.
 *
 * <p><strong>WHY THIS STEP'S TEST MATTERS.</strong> The selfie is the customer's face
 * and the identity card is their identity number, and both are stored. So the properties
 * that matter are: the photograph ARRIVES, the camera points at the CUSTOMER (the card
 * step points at the card), the retake works as many times as the customer needs, and
 * the customer is never left stuck.
 */

/**
 * The props every step gets.
 */
const PROPS = {
  stepType: 'FACE_VERIFICATION',
  index: 3,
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

/** The canvas stub's own undo. */
let restoreCanvas: () => void;

/**
 * What the server says when the step is accepted.
 */
const PASSED: StepSubmissionResponse = {
  stepType: 'FACE_VERIFICATION',
  passed: true,
  nextStep: null,
  completedSteps: ['FACE_VERIFICATION'],
};

beforeEach(() => {
  camera = installFakeCamera();
  stubVideoSize();
  restoreCanvas = stubCanvas2d(paintDocument(GOOD_DOCUMENT_TONES));
  upload = vi
    .spyOn(verifyApi, 'uploadStepImage')
    .mockResolvedValue({} as Awaited<ReturnType<typeof verifyApi.uploadStepImage>>);
  submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);

  useFlowStore.getState().setSteps([
    { type: 'PHONE_OTP', index: 0, completed: true },
    { type: 'NID_VERIFICATION', index: 2, completed: true },
    { type: 'FACE_VERIFICATION', index: 3, completed: false, config: {} },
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
function renderStep() {
  return render(
    <I18nProvider initialLocale="en">
      <FaceVerificationStep {...PROPS} />
    </I18nProvider>,
  );
}

/**
 * Takes the selfie and waits for the upload to land.
 */
async function takeSelfie(): Promise<void> {
  const user = userEvent.setup();

  const takeButton = await screen.findByRole('button', { name: /take the selfie/i });

  await waitFor(() => {
    expect(takeButton).not.toBeDisabled();
  });

  await user.click(takeButton);

  await waitFor(() => {
    expect(upload).toHaveBeenCalled();
  });
}

describe('the face-verification step', () => {
  it('opens the FRONT camera, because the camera points at the customer', async () => {
    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    // The front camera. The identity-card step photographs the card with the BACK
    // camera; a selfie is the other way round.
    expect(camera.lastConstraints()?.video).toEqual({ facingMode: 'user' });
  });

  it('uploads the selfie under the SELFIE side', async () => {
    renderStep();

    await takeSelfie();

    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.mock.calls[0][0]).toBe('FACE_VERIFICATION');
    expect(upload.mock.calls[0][1]).toBe('SELFIE');
  });

  it('the RETAKE works as many times as the customer needs', async () => {
    const user = userEvent.setup();
    renderStep();

    await takeSelfie();

    // The retake is offered after the shot, and it puts the customer back in front
    // of the camera rather than making them start the whole journey again.
    const retake = await screen.findByRole('button', { name: /take again/i });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await user.click(retake);

      const takeButton = await screen.findByRole('button', { name: /take the selfie/i });
      await waitFor(() => {
        expect(takeButton).not.toBeDisabled();
      });
      await user.click(takeButton);

      await waitFor(() => {
        expect(upload).toHaveBeenCalledTimes(attempt + 2);
      });
    }

    // Three retakes after the first shot — four photographs in all.
    expect(upload).toHaveBeenCalledTimes(4);
  });

  it('an upload failure is TOLD to the customer, and the retake is still offered', async () => {
    const user = userEvent.setup();

    upload.mockRejectedValueOnce(
      new ApiError('PHOTO_UPLOAD_FAILED', 'The photo could not be sent. Please try again.', {}, '', 422),
    );

    renderStep();

    const takeButton = await screen.findByRole('button', { name: /take the selfie/i });
    await waitFor(() => {
      expect(takeButton).not.toBeDisabled();
    });
    await user.click(takeButton);

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'The photo could not be sent. Please try again.',
      );
    });

    // The customer is not stranded: they can take another one.
    expect(screen.getByRole('button', { name: /take again/i })).toBeInTheDocument();
    void user;
  });

  it('the DEV BYPASS lets a customer with no camera finish', async () => {
    const user = userEvent.setup();
    renderStep();

    const bypass = await screen.findByRole('button', { name: /continue without a photo/i });

    await user.click(bypass);

    await waitFor(() => {
      expect(submit).toHaveBeenCalled();
    });

    // The bypass sends the SAME result shape the camera sends — so the server's
    // path is exercised exactly as it is in production.
    const body = JSON.stringify((submit.mock.calls[0] as unknown[])[1] ?? {});
    expect(body).toContain('bypassed');
  });

  it('a customer whose camera is refused can CHOOSE A PHOTO instead', async () => {
    const user = userEvent.setup();
    renderStep();

    // The file path is offered ALWAYS — a customer who cannot open the camera must
    // still be able to finish the journey.
    const input = screen.getByLabelText(/upload a photo instead/i);

    const file = new File(['a-photo'], 'face.png', { type: 'image/png' });
    await user.upload(input, file);

    await waitFor(() => {
      expect(upload).toHaveBeenCalledTimes(1);
    });

    // The chosen photo is treated exactly like a captured one: the same slot, the
    // same name, the same upload.
    expect(upload.mock.calls[0][1]).toBe('SELFIE');
  });

  it('a file that is not a photo is REFUSED, and nothing is sent', async () => {
    renderStep();

    const input = screen.getByLabelText(/upload a photo instead/i);

    // The change event is fired DIRECTLY, rather than through `user.upload`.
    //
    // <p><strong>WHY.</strong> The input carries `accept="image/*"`, and both the
    // browser's own file picker and `user-event` honour it — so a non-image file is
    // filtered out BEFORE the change handler ever sees it. That is the right
    // behaviour for a customer, but it means the guard inside the handler can only
    // be reached by bypassing the filter — which is exactly what a hand-crafted
    // request does. So the test does what a hand-crafted request does.
    const file = new File(['not-a-photo'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [file] } });

    // The customer is told what is wrong with the file they chose, in their own
    // language — and no upload is wasted on it.
    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('not a photo');
    });
    expect(upload).not.toHaveBeenCalled();
  });
});
