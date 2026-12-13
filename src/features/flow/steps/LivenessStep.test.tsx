import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { LivenessStep } from './LivenessStep';
import * as verifyApi from '@/api/verifyApi';
import { installFakeCamera, stubCanvas2d, stubVideoSize, type FakeCamera } from '@/test/fakeCamera';

/**
 * How long the waits are allowed to take.
 *
 * <p><strong>WHY IT IS NOT THE DEFAULT.</strong> A challenge is measured by sampling ten
 * frames 150ms apart, so the measurement takes about a second and a half. The default
 * 1000ms timeout is shorter than the work being waited for, so every wait for the
 * challenge to finish would fail — and it would fail with the step mid-measurement,
 * which reads like a bug in the step rather than a timeout in the test.
 */
const MEASUREMENT_TIMEOUT_MS = 10_000;

/**
 * The per-test timeout.
 *
 * <p><strong>WHY IT IS LONGER THAN THE MEASUREMENT.</strong> The challenge samples ten
 * frames 150ms apart, so the measurement itself takes about a second and a half — and
 * the waits around it are longer still. Vitest's default 5000ms per-test timeout would
 * kill the test mid-measurement, which reads as a broken step rather than a broken
 * timeout.
 */
const TEST_TIMEOUT_MS = 20_000;

/**
 * The liveness step's test.
 *
 * <p><strong>WHY THIS TEST EXISTS.</strong> The old version of this step pushed
 * {@code {challenge, passed: true}} into a local array whenever the customer pressed a
 * button. It recorded that the customer pressed the button, and called that a challenge
 * being passed. A liveness check is a fraud control, and a fraud control the client
 * decides is a fraud control the attacker decides: anyone could press the button twice
 * and send a payload claiming the challenge passed.
 *
 * <p>The step now MEASURES the challenge from the camera and reports the measurement.
 * The server's provider is what decides whether the customer is live. This test is what
 * stops that from quietly reverting.
 */

/**
 * The props every step gets.
 */
const PROPS = {
  stepType: 'LIVENESS',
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
});

afterEach(() => {
  vi.restoreAllMocks();
  camera.restore();
  restoreCanvas();
});

/** Renders a step inside the providers it needs. */
function renderStep() {
  return render(
    <I18nProvider initialLocale="bn">
      <LivenessStep {...PROPS} />
    </I18nProvider>,
  );
}

/**
 * The payload the step submitted.
 *
 * <p><strong>AND IT IS READ THROUGH THE {@code result} ENVELOPE.</strong> The step
 * endpoint reads exactly one member of the request body — {@code result} — and stores
 * it verbatim in the step's result row. Everything else in the body is ignored. So the
 * envelope is not decoration: a payload sent flat would be recorded as an empty
 * result, and the liveness measurement the customer was asked for would be gone.
 *
 * <p>The envelope is unwrapped here rather than at each call site, because every caller
 * wants the step's payload and not the wrapper around it.
 *
 * @returns the payload of the single submission, or null if there was not exactly one
 */
function submittedPayload(): Record<string, unknown> | null {
  const calls = vi.mocked(verifyApi.submitStep).mock.calls;
  if (calls.length !== 1) {
    return null;
  }
  const payload = calls[0]?.[1] as { result?: Record<string, unknown> } | undefined;
  return payload?.result ?? null;
}

describe('the liveness step', () => {
  it('opens the front camera', async () => {
    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    // The front camera, because the customer is holding the phone up to their own face.
    expect(camera.lastConstraints()?.video).toEqual({ facingMode: 'user' });
  });

  /**
   * <p><strong>THE TEST THAT MATTERS.</strong> The step must report what it MEASURED,
   * never what it ASSUMED. The old implementation sent {@code passed: true} the moment
   * the button was pressed — a claim, not a measurement, and one the customer controls.
   *
   * <p><strong>WHY THE FRAME IS MADE STILL.</strong> The canvas stub paints a flat grey
   * frame, so every sampled frame is identical and the measured motion is zero. The
   * honest answer for "the customer did not move" is {@code motionDetected: false} — and
   * that is what must be sent. A step that reported {@code true} here would be claiming a
   * challenge passed on the strength of a button press.
   */
  it('reports the motion it measured, and not a claim that the challenge passed', async () => {
    const user = userEvent.setup();

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      passed: false,
      alreadyCompleted: false,
      nextStep: null,
      nextStepHint: undefined,
    } as unknown as Awaited<ReturnType<typeof verifyApi.submitStep>>);

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'একবার চোখ বন্ধ করে খুলুন' }));

    // The wait is for the MEASUREMENT to finish, not for a "detected" banner. The frame
    // did not move, so no banner appears — and that is the honest outcome. The submit
    // button becoming enabled is the signal that the sampling has finished.
    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: 'জীবিত সত্যায়ন সম্পন্ন করুন' })).toBeEnabled();
      },
      { timeout: MEASUREMENT_TIMEOUT_MS },
    );

    // And there is NO "detected" banner, because nothing was detected. A step that
    // showed the banner here would be claiming a challenge passed on a still frame.
    expect(screen.queryByText('আপনার চালনা শনাক্ত হয়েছে')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'জীবিত সত্যায়ন সম্পন্ন করুন' }));

    await waitFor(() => {
      expect(submit).toHaveBeenCalledTimes(1);
    });

    const payload = submittedPayload();
    const results = payload?.challengeResults as Array<Record<string, unknown>> | undefined;

    expect(results).toHaveLength(1);

    const result = results?.[0];
    expect(result?.challenge).toBe('BLINK');

    // The measurement: how much the frame changed.
    expect(typeof result?.motion).toBe('number');
    expect(result?.motion as number).toBe(0);

    // The verdict is the measurement, not an assumption. The frame did not move, so the
    // measurement says the motion was not detected.
    expect(result?.motionDetected).toBe(false);

    // And there is NO `passed` field. A `passed` field is a verdict, and the client does
    // not issue verdicts — the server's provider does.
    expect(result).not.toHaveProperty('passed');
  }, TEST_TIMEOUT_MS);

  /**
   * <p><strong>WHY THE MOVEMENT IS DETECTED WHEN THE FRAME CHANGES.</strong> The
   * counterpart of the test above: when the frame genuinely changes, the measurement must
   * report that it did. Otherwise the step is not measuring anything at all — it would
   * report {@code false} no matter what the customer did, which is a broken detector
   * dressed up as a conservative one.
   */
  it('reports the motion as detected when the frame changes', async () => {
    const user = userEvent.setup();

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      passed: false,
      alreadyCompleted: false,
      nextStep: null,
      nextStepHint: undefined,
    } as unknown as Awaited<ReturnType<typeof verifyApi.submitStep>>);

    // The canvas paints a frame that CHANGES on every call — the customer's head moved.
    let call = 0;
    restoreCanvas();
    restoreCanvas = stubCanvas2d((_width, _height, data) => {
      const shade = call % 2 === 0 ? 20 : 240;
      for (let index = 0; index < data.length; index += 4) {
        data[index] = shade;
        data[index + 1] = shade;
        data[index + 2] = shade;
        data[index + 3] = 255;
      }
      call += 1;
    });

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'একবার চোখ বন্ধ করে খুলুন' }));

    await waitFor(
      () => {
        expect(screen.getByRole('status')).toHaveTextContent('আপনার চালনা শনাক্ত হয়েছে');
      },
      { timeout: MEASUREMENT_TIMEOUT_MS },
    );

    await user.click(screen.getByRole('button', { name: 'জীবিত সত্যায়ন সম্পন্ন করুন' }));

    await waitFor(() => {
      expect(submit).toHaveBeenCalledTimes(1);
    });

    const payload = submittedPayload();
    const results = payload?.challengeResults as Array<Record<string, unknown>> | undefined;
    const result = results?.[0];

    expect(result?.challenge).toBe('BLINK');
    expect(result?.motionDetected).toBe(true);
    expect(result?.motion as number).toBeGreaterThan(0);
  }, TEST_TIMEOUT_MS);

  /**
   * <p><strong>WHY THE CAMERA STOPS AT THE SUBMIT AND NOT ONLY AT THE UNMOUNT.</strong>
   * The customer is done with the camera the moment the check is submitted. Leaving the
   * stream running keeps the camera light on through the submission — the difference
   * between a customer who felt in control and one who felt watched.
   *
   * <p><strong>WHY THIS IS A SEPARATE TEST FROM THE UNMOUNT ONE.</strong> The hook's own
   * cleanup stops every track when the component unmounts, so a test that unmounts and
   * then checks would pass EVEN IF the step's explicit {@code finish()} call were
   * removed — the cleanup would have done it anyway. The gap between the two behaviours
   * is exactly the gap this test closes: it asserts the camera is off WHILE the step is
   * still on the screen.
   */
  it('stops the camera when the check is submitted, while the step is still on screen', async () => {
    const user = userEvent.setup();

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      passed: false,
      alreadyCompleted: false,
      nextStep: null,
      nextStepHint: undefined,
    } as unknown as Awaited<ReturnType<typeof verifyApi.submitStep>>);

    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    await user.click(screen.getByRole('button', { name: 'একবার চোখ বন্ধ করে খুলুন' }));

    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: 'জীবিত সত্যায়ন সম্পন্ন করুন' })).toBeEnabled();
      },
      { timeout: MEASUREMENT_TIMEOUT_MS },
    );

    await user.click(screen.getByRole('button', { name: 'জীবিত সত্যায়ন সম্পন্ন করুন' }));

    await waitFor(() => {
      expect(submit).toHaveBeenCalledTimes(1);
    });

    // The step is STILL MOUNTED — this is not the unmount cleanup.
    expect(camera.allStopped()).toBe(true);
  }, TEST_TIMEOUT_MS);

  /**
   * <p><strong>WHY THE CAMERA STOPS.</strong> The customer is done with the camera the
   * moment the check is submitted. Leaving the stream running keeps the camera light on
   * through the submission — the difference between a customer who felt in control and
   * one who felt watched.
   */
  it('stops the camera when the step is taken off the screen', async () => {
    const { unmount } = renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    unmount();

    expect(camera.allStopped()).toBe(true);
  });
});
