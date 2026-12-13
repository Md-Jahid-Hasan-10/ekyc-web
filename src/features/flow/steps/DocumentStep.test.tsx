import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import * as verifyApi from '@/api/verifyApi';
import type { StepSubmissionResponse } from '@/api/verifyApi';
import { DocumentStep } from './DocumentStep';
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

/**
 * The document step's test — the wiring between the capture, the server, and the review.
 *
 * <p><strong>WHY THIS TEST EXISTS AT ALL.</strong> The field review was built, and it was
 * good, and it was DEAD CODE: nothing ever put an OCR field into the flow store, so the
 * review screen rendered its empty state and the customer could never correct
 * anything. A component test that renders the review directly would never have found
 * that, because the review works perfectly when handed fields — the bug was that
 * nothing ever handed it any.
 *
 * <p>So this test drives the WHOLE path: the customer takes a photo, the photo is sent,
 * the server's fields come back, and those fields reach the review. The last step is
 * the assertion that matters — the review is not rendered from a prop, it is rendered
 * from what the server said.
 *
 * <p><strong>WHY THE SERVER'S FIELDS ARE FAKED AND NOT INVENTED HERE.</strong> The
 * server's response shape is the contract the client was written against, and the
 * contract is the thing being tested. Inventing the fields inside the component would
 * make the test pass against an implementation that reads them from somewhere else
 * entirely.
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

/**
 * The response the server sends after reading the document.
 *
 * <p><strong>WHY THE CONFIDENCES ARE WHAT THEY ARE.</strong> The name was read clearly
 * and the date of birth was not, and the review treats them differently — one is
 * flagged for checking and the other is not. A response with every confidence at the
 * same value would let an implementation that flagged every field pass.
 */
const WITH_FIELDS: StepSubmissionResponse = {
  stepType: 'ID_VERIFICATION',
  passed: true,
  nextStep: null,
  completedSteps: ['ID_VERIFICATION'],
  ocrFields: [
    {
      field: 'full_name',
      value: 'আব্দুল করিম',
      confidence: 0.95,
      critical: true,
    },
    {
      field: 'date_of_birth',
      value: '১৫.০১.১৯৯০',
      confidence: 0.4,
      critical: true,
    },
  ],
};

/** The fake camera, installed for every test in this file. */
let camera: FakeCamera;
let restoreCanvas: () => void;

beforeEach(() => {
  camera = installFakeCamera();
  stubVideoSize();
  restoreCanvas = stubCanvas2d(paintDocument(GOOD_DOCUMENT_TONES));
  useCaptureStore.getState().clearCapture();
  useFlowStore.getState().clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  camera.restore();
  restoreCanvas();
  useCaptureStore.getState().clearCapture();
  useFlowStore.getState().clear();
});

/** Renders the step inside the providers it needs. */
function renderStep() {
  return render(
    <I18nProvider initialLocale="bn">
      <DocumentStep {...PROPS} />
    </I18nProvider>,
  );
}

describe('the document step', () => {
  /**
   * <p><strong>WHY THE REVIEW IS REACHABLE AT ALL.</strong> This is the test that would
   * have caught the dead code. The customer takes a photo, the photo is sent, the
   * server's fields come back — and the review screen shows them. Before the wiring,
   * this stopped at the capture screen forever.
   */
  it('shows the review once the server has read the document', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(WITH_FIELDS);

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));

    // The photo is taken; the customer now sends it.
    await user.click(screen.getByRole('button', { name: 'এই ছবি ব্যবহার করুন' }));

    // And the review arrives with the fields the server read.
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'পরিচয়পত্রের তথ্য দেখুন' })).not.toBeNull();
    });

    expect(document.querySelector('[data-field="full_name"]')).not.toBeNull();
    expect(document.querySelector('[data-field="date_of_birth"]')).not.toBeNull();
  });

  /**
   * <p><strong>WHY THE FIELDS COME FROM THE SERVER'S RESPONSE.</strong> The review reads
   * the flow store, and the flow store is filled from the server's response. If the
   * fields were invented by the client, the customer would be shown a document that
   * was never read — so the assertion is on the VALUE the server sent, not merely on
   * the presence of a field.
   */
  it('shows the values the server read', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(WITH_FIELDS);

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));
    await user.click(screen.getByRole('button', { name: 'এই ছবি ব্যবহার করুন' }));

    await waitFor(() => {
      expect(document.querySelector('[data-field="full_name"]')).not.toBeNull();
    });

    const name = document.querySelector('[data-field="full_name"] input');
    expect(name?.getAttribute('value')).toBe('আব্দুল করিম');
  });

  /**
   * <p><strong>WHY THE LOW-CONFIDENCE FIELD IS THE ONE FLAGGED.</strong> The server read
   * the name at 0.95 and the date of birth at 0.4. The customer must be told to check
   * the date of birth and NOT nag them about the name — a warning on every field is a
   * warning nobody reads.
   */
  it('flags only the field the server could not read clearly', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(WITH_FIELDS);

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));
    await user.click(screen.getByRole('button', { name: 'এই ছবি ব্যবহার করুন' }));

    await waitFor(() => {
      expect(document.querySelector('[data-field="date_of_birth"]')).not.toBeNull();
    });

    const name = document.querySelector('[data-field="full_name"]');
    expect(name?.querySelector('[data-low-confidence="true"]')).toBeNull();

    const dob = document.querySelector('[data-field="date_of_birth"]');
    expect(dob?.querySelector('[data-low-confidence="true"]')).not.toBeNull();
  });

  /**
   * <p><strong>WHY THE JOURNEY DOES NOT ADVANCE ON THE UPLOAD ALONE.</strong> The step is
   * not finished when the document has been read — it is finished when the customer has
   * been given the chance to correct what was read. Advancing from the upload would
   * take the customer past the review without ever showing it to them, which is the
   * whole point of task 8.18.
   */
  it('does not advance the journey before the customer has reviewed the fields', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(WITH_FIELDS);

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));
    await user.click(screen.getByRole('button', { name: 'এই ছবি ব্যবহার করুন' }));

    await waitFor(() => {
      expect(document.querySelector('[data-field="full_name"]')).not.toBeNull();
    });

    expect(PROPS.onPassed).not.toHaveBeenCalled();
  });

  /**
   * <p><strong>WHY THE CORRECTIONS GO BACK WITH THE ORIGINAL.</strong> Task 8.12 keeps
   * the original reading in its own column and writes the correction to another one,
   * and task 8.18 says the client must not pretend the original was overwritten. So
   * the second submission carries the field, the original the server read, and the
   * value the customer typed — and the assertion is on the PAYLOAD, because the
   * payload is the promise about the record and the screen is only the promise about
   * the UI.
   */
  it('sends the corrections with the original the server read', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(WITH_FIELDS);

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));
    await user.click(screen.getByRole('button', { name: 'এই ছবি ব্যবহার করুন' }));

    await waitFor(() => {
      expect(document.querySelector('[data-field="full_name"]')).not.toBeNull();
    });

    const input = document.querySelector('[data-field="full_name"] input') as HTMLInputElement;
    await user.clear(input);
    await user.type(input, 'আব্দুল করিম খান');
    await user.click(screen.getByRole('button', { name: 'সংশোধনগুলো জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledTimes(2);
    });

    // The payload is read THROUGH the `result` envelope, because that is where the
    // server looks. The step endpoint reads exactly one member of the body — `result`
    // — and stores it verbatim, so a payload sent flat would be recorded as an empty
    // result and the corrections would be lost.
    const payload = submitStep.mock.calls[1]?.[1] as {
      result: { corrections: { field: string; originalValue: string; correctedValue: string }[] };
    };

    expect(payload.result.corrections).toEqual([
      {
        field: 'full_name',
        originalValue: 'আব্দুল করিম',
        correctedValue: 'আব্দুল করিম খান',
      },
    ]);
  });

  /**
   * <p><strong>WHY THE JOURNEY ADVANCES ON THE CORRECTIONS.</strong> The customer's
   * corrections are the last thing this step does. Once they are sent, the step is
   * finished and the customer moves on to the next one.
   */
  it('advances the journey once the corrections are sent', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(WITH_FIELDS);
    const onPassed = vi.fn();

    render(
      <I18nProvider initialLocale="bn">
        <DocumentStep {...PROPS} onPassed={onPassed} />
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));
    await user.click(screen.getByRole('button', { name: 'এই ছবি ব্যবহার করুন' }));

    await waitFor(() => {
      expect(document.querySelector('[data-field="full_name"]')).not.toBeNull();
    });

    const input = document.querySelector('[data-field="full_name"] input') as HTMLInputElement;
    await user.clear(input);
    await user.type(input, 'আব্দুল করিম খান');
    await user.click(screen.getByRole('button', { name: 'সংশোধনগুলো জমা দিন' }));

    await waitFor(() => {
      expect(onPassed).toHaveBeenCalledTimes(1);
    });

    expect(submitStep).toHaveBeenCalledTimes(2);
  });

  /**
   * <p><strong>WHY A SERVER THAT READS NOTHING SAYS SO.</strong> A document the server
   * could not read produces no fields. The customer is told that, in words they can
   * act on — and they are NOT shown an empty review form, because a form with nothing
   * in it looks like the platform's fault and tells them nothing about what to do.
   */
  it('says so when the server read no fields at all', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      stepType: 'ID_VERIFICATION',
      passed: true,
      nextStep: null,
      completedSteps: ['ID_VERIFICATION'],
      ocrFields: [],
    });

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));
    await user.click(screen.getByRole('button', { name: 'এই ছবি ব্যবহার করুন' }));

    await waitFor(() => {
      expect(
        screen.getByText(
          'পরিচয়পত্রের কোনো তথ্য পড়া যায়নি। পরিচয়পত্রের ছবিটি আরেকবার তুলে দেখুন, না হলে শাখায় জানান।',
        ),
      ).not.toBeNull();
    });

    // And no empty review form.
    expect(document.querySelector('[data-field]')).toBeNull();
  });

  /**
   * <p><strong>WHY THE RETAKE BUTTON WORKS.</strong> The review screen offers a retake,
   * and a button that does nothing is worse than no button — the customer presses it
   * and nothing improves. The retake has to put the camera back AND clear the fields
   * that were read from the rejected photo, because a field left over from a discarded
   * document is a field the customer would be asked to correct.
   */
  it('puts the camera back when the customer rejects the photo from the review', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(WITH_FIELDS);

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'ছবি তুলুন' }));
    await user.click(screen.getByRole('button', { name: 'এই ছবি ব্যবহার করুন' }));

    await waitFor(() => {
      expect(document.querySelector('[data-field="full_name"]')).not.toBeNull();
    });

    await user.click(screen.getByRole('button', { name: 'আবার তুলুন' }));

    // The camera screen is back, and the fields read from the rejected photo are gone.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'ছবি তুলুন' })).not.toBeNull();
    });

    expect(useFlowStore.getState().ocrFields).toHaveLength(0);
    expect(useFlowStore.getState().documentSubmitted).toBe(false);
    expect(useCaptureStore.getState().image).toBeNull();
  });
});
