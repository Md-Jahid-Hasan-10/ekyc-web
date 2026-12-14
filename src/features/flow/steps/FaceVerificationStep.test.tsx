import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { FaceVerificationStep } from './FaceVerificationStep';
import {
  DARK_FACE_TONES,
  GOOD_DOCUMENT_TONES,
  LOW_CONTRAST_FACE_TONES,
  installFakeCamera,
  paintDocument,
  paintFace,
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

  it('the customer SEES the photograph they just took', async () => {
    renderStep();

    await takeSelfie();

    // The preview is not a nicety. A customer who cannot see the photograph they
    // just took is being asked to accept a photograph they have never seen — and the
    // "take again" button is a judgement they can only make if the photograph is on
    // screen.
    //
    // <p><strong>WHY THE src IS ASSERTED AND NOT THE PIXELS.</strong> The canvas stub
    // hands back a ONE-BYTE fake PNG, so there are no pixels to decode. What matters is
    // that the element carries a blob URL — the browser's way of pointing an <img> at
    // the customer's own bytes.
    const preview = await screen.findByAltText('Your selfie') as HTMLImageElement;

    expect(preview).toBeInTheDocument();
    expect(preview.src).toMatch(/^blob:/);
  });

  it('the preview KEEPS the SAME url when the screen re-renders', async () => {
    renderStep();

    await takeSelfie();

    const preview = await screen.findByAltText('Your selfie') as HTMLImageElement;
    const first = preview.src;

    // The step re-renders when the upload state changes. The photograph's url must
    // not change underneath the customer — a src that changes on every render makes
    // the photograph flicker, which is what "the photo does not stay" looks like.
    await waitFor(() => {
      expect(screen.getByAltText('Your selfie')).toBeInTheDocument();
    });

    expect((screen.getByAltText('Your selfie') as HTMLImageElement).src).toBe(first);
  });
});

/**
 * The face-verification step, judged as a FACE.
 *
 * <p><strong>WHY THIS BLOCK EXISTS — THE BUG IT PINS DOWN.</strong> The selfie used to go
 * through the DOCUMENT quality gate and the DOCUMENT auto-crop. The detector found a
 * spurious quadrilateral in the eye-and-mouth region, so the capture was reported as
 * {@code DOCUMENT_CUT_OFF} and the customer was told "One edge of the document is
 * outside the photo. Move the phone back a little." — document wording, on a selfie
 * screen, about a photograph that was then stretched onto an identity card's landscape
 * rectangle.
 *
 * <p><strong>WHY THE FRAME HERE IS A FACE AND NOT A DOCUMENT.</strong> The document
 * painter produces a rectangle with a dark outline, and the document detector FINDS it.
 * A test that painted a document and expected the face path would pass even if the
 * step had been wired to the document path — because the document path handles a
 * document perfectly. The face painter draws an OVAL, which the detector has no
 * business finding.
 */
describe('the face-verification step, judged as a face', () => {
  it('never tells the customer that a DOCUMENT edge is outside the photo', async () => {
    // THE LOW-CONTRAST FACE, NOT A GOOD ONE.
    //
    // The point of this test is what the customer is TOLD, and a face that passes the
    // gate produces NO message at all — so the assertion would pass for the wrong
    // reason, proving only that the screen is empty. A face that FAILS the gate
    // produces the message, and the message is what this test is about.
    restoreCanvas = stubCanvas2d(paintFace(LOW_CONTRAST_FACE_TONES));

    renderStep();

    await takeSelfie();

    // THE FACE'S OWN MESSAGE. It says "YOUR FACE", where the document's message for the
    // same reason says "The WRITING" — so this assertion can actually tell the two
    // vocabularies apart, which the "blurry" message cannot (the two are word-for-word
    // identical).
    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Your face is not clear');
    });

    // The whole document vocabulary is checked, not just the one string from the bug
    // report — "the document was not found" is the other document word the face screen
    // used to be able to show.
    const text = document.body.textContent ?? '';
    expect(text).not.toContain('document was not found');
    expect(text).not.toContain('outside the photo');
    expect(text).not.toContain('One edge of the document');
    expect(text).not.toContain('The writing on the photo');
  });

  it('reports a dim face as TOO DARK, not as BLURRY', async () => {
    // THE ORDERING, AT THE LEVEL THE CUSTOMER SEES IT.
    //
    // The blur metric is not brightness-invariant, and a face is mostly smooth skin —
    // so a dim face is also a low-variance one, and the blur check would fire too. The
    // blur diagnosis is the wrong one: holding the phone still does not make the room
    // brighter.
    restoreCanvas = stubCanvas2d(paintFace(DARK_FACE_TONES));

    renderStep();

    await takeSelfie();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('The photo is too dark');
    });
    expect(document.body.textContent ?? '').not.toContain('blurry');
  });
});
