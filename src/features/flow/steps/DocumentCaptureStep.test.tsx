import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { DocumentCaptureStep } from './DocumentCaptureStep';
import {
  DARK_DOCUMENT_TONES,
  GOOD_DOCUMENT_TONES,
  installFakeCamera,
  paintDocument,
  stubCanvas2d,
  stubVideoSize,
  type FakeCamera,
} from '@/test/fakeCamera';
import { useCaptureStore } from '@/stores/captureStore';

/**
 * The document-capture step's test.
 *
 * <p><strong>WHY THIS STEP EXISTS ALONGSIDE THE REVIEW STEP.</strong> They are separate
 * screens with separate jobs: the capture is the customer photographing their document,
 * the review is the customer checking what the OCR read. A customer must never be asked
 * to correct a field before they have a photo.
 *
 * <p><strong>WHY THE CAMERA MATTERS HERE.</strong> The browser's quality gate is a UX
 * affordance, not the control — the server's gate (task 8.13) is the authoritative one.
 * But the affordance is worth a great deal: a customer who is told "the photo is too
 * dark — take it somewhere with more light" can act, and one told "the photo quality is
 * not good enough" cannot.
 */

/**
 * The props every step gets.
 */
const PROPS = {
  stepType: 'ID_VERIFICATION',
  index: 0,
  total: 3,
  onPassed: vi.fn(),
  onBack: vi.fn(),
  onCancel: vi.fn(),
};

/** The fake camera, installed for every test in this file. */
let camera: FakeCamera;
let restoreCanvas: () => void;

beforeEach(() => {
  camera = installFakeCamera();
  stubVideoSize();
  restoreCanvas = stubCanvas2d();
  useCaptureStore.getState().clearCapture();
});

afterEach(() => {
  vi.restoreAllMocks();
  camera.restore();
  restoreCanvas();
  useCaptureStore.getState().clearCapture();
});

/** Renders a step inside the providers it needs. */
function renderStep() {
  return render(
    <I18nProvider initialLocale="bn">
      <DocumentCaptureStep {...PROPS} />
    </I18nProvider>,
  );
}

describe('the document-capture step', () => {
  it('opens the BACK camera, because the document is held in front of the customer', async () => {
    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    // The back camera. The front camera points at the customer, and the thing being
    // photographed is the document in their hand.
    expect(camera.lastConstraints()?.video).toEqual({ facingMode: 'environment' });
  });

  /**
   * <p><strong>WHY THE SHOT IS RECORDED.</strong> The capture is held in the store — in
   * memory, never persisted — for exactly as long as the capture screen needs it. The
   * review step reads it from there. If the shot is not recorded, the review step has
   * nothing to show and the customer is asked to correct fields against a photograph
   * they never took.
   */
  it('records the shot so the review step has a picture to show', async () => {
    const user = userEvent.setup();

    // A document that passes the gate, so the capture is a good one.
    restoreCanvas();
    restoreCanvas = stubCanvas2d(paintDocument(GOOD_DOCUMENT_TONES));

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));

    await waitFor(() => {
      expect(useCaptureStore.getState().image).not.toBeNull();
    });

    const state = useCaptureStore.getState();
    expect(state.image).toBeInstanceOf(Blob);
    expect(state.metadata?.facingMode).toBe('environment');
  });

  /**
   * <p><strong>WHY THE SPECIFIC REASON IS SHOWN.</strong> The customer can only fix what
   * they are told is wrong. A photo that is too dark needs light; a photo that is blurry
   * needs a steady hand. They need different instructions, so they get different
   * messages — and this test names the too-dark case specifically, because the
   * alternative (one generic message for every failure) is the version that leaves the
   * customer with nothing to do.
   */
  it('names the specific problem when the photo is too dark', async () => {
    const user = userEvent.setup();

    // A document that is too dark for the gate. See `paintDocument` for why the frame
    // has to contain a detectable document and not just be dark.
    restoreCanvas();
    restoreCanvas = stubCanvas2d(paintDocument(DARK_DOCUMENT_TONES));

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('ছবিটি খুব অন্ধকার');
    });

    // And NOT the generic message — the specific one replaces it.
    expect(screen.queryByText('ছবিটির মান ঠিক মতো হয়নি। আরেকবার তুলুন।')).toBeNull();
  });

  /**
   * <p><strong>WHY THE WARNING FOLLOWS THE PHOTO.</strong> The camera screen's warning
   * tells the customer what is wrong while they still have the document in their hand.
   * The warning on the "photo taken" screen tells them what is wrong with the photo
   * they are about to SEND. Both are needed, and the second is the one that is easy to
   * lose: a screen that replaces the camera with a bare confirmation drops the
   * warning, and the customer sends a photo they were just told was too dark.
   */
  it('still says what is wrong with the photo, on the screen that sends it', async () => {
    const user = userEvent.setup();

    restoreCanvas();
    restoreCanvas = stubCanvas2d(paintDocument(DARK_DOCUMENT_TONES));

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));

    // The camera screen has gone; the send screen has taken its place.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'এই ছবি ব্যবহার করুন' })).not.toBeNull();
    });

    // And the warning came with it.
    expect(screen.getByRole('status')).toHaveTextContent('ছবিটি খুব অন্ধকার');
  });

  /**
   * <p><strong>WHY THE RETAKE PUTS THE CAMERA BACK.</strong> The customer who is told
   * the photo is too dark needs to take another one, and the button that says so has to
   * actually do it — a control that does nothing is worse than no control, because the
   * customer presses it and nothing improves.
   */
  it('puts the camera back when the customer takes the photo again', async () => {
    const user = userEvent.setup();

    restoreCanvas();
    restoreCanvas = stubCanvas2d(paintDocument(GOOD_DOCUMENT_TONES));

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'এই ছবি ব্যবহার করুন' })).not.toBeNull();
    });

    await user.click(screen.getByRole('button', { name: 'আবার তুলুন' }));

    // The camera screen is back.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'ছবি তুলুন' })).not.toBeNull();
    });

    // And the rejected photo is gone, so the next shot's metadata describes the next
    // shot and not this one.
    expect(useCaptureStore.getState().image).toBeNull();
  });

  /**
   * <p><strong>WHY A GOOD PHOTO SHOWS NO WARNING.</strong> The counterpart of the
   * too-dark case. If the quality note were shown unconditionally — or if the gate
   * reported a failure for a perfectly good document — the customer would be told their
   * photo was wrong when it was not, and the note would become noise to ignore. That
   * noise is exactly what stops a warning being read when it matters.
   */
  it('shows no warning when the photo is good', async () => {
    const user = userEvent.setup();

    restoreCanvas();
    restoreCanvas = stubCanvas2d(paintDocument(GOOD_DOCUMENT_TONES));

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));

    await waitFor(() => {
      expect(useCaptureStore.getState().image).not.toBeNull();
    });

    expect(screen.queryByRole('status')).toBeNull();
  });

  /**
   * <p><strong>WHY THE CAMERA STOPS AT THE SHOT.</strong> The customer is done with the
   * camera the moment the photo is taken. Leaving the stream running would keep the
   * camera light on through the review screen.
   */
  it('stops the camera once the photo is taken', async () => {
    const user = userEvent.setup();

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));

    await waitFor(() => {
      expect(camera.allStopped()).toBe(true);
    });
  });

  it('stops the camera when the step is taken off the screen', async () => {
    const { unmount } = renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    unmount();

    expect(camera.allStopped()).toBe(true);
  });
});
