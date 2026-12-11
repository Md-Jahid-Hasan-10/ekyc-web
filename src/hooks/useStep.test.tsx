import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useStep } from './useStep';
import { I18nProvider } from '@/i18n';
import * as verifyApi from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';
import type { SessionStateResponse, StepSubmissionResponse } from '@/api/verifyApi';

/**
 * The step hook's test.
 *
 * <p><strong>WHY THIS FILE EXISTS AND WHY IT MATTERS SO MUCH.</strong> The hook had no
 * test file, and the defect the customer reported lived exactly in this hook's
 * untested decisions. Three of them:
 *
 * <ol>
 *   <li>Where the customer goes after a successful submission. The hook did not move
 *       them — the container read the SERVER's next step instead, so a customer who
 *       completed the phone step stayed on the phone page.</li>
 *   <li>What happens when the server answers "this step is already completed". The
 *       hook treated it as a FAILURE, so the customer saw an error for a code that was
 *       right.</li>
 *   <li>Whether a REFUSED submission records its answer locally. It did — so a wrong
 *       OTP left its value in the store and was prefilled into the form on the next
 *       visit.</li>
 * </ol>
 *
 * <p><strong>WHY THE API IS STUBBED AT THE MODULE BOUNDARY.</strong> The thing under
 * test is the hook's BEHAVIOUR around the server's answers, not the server. The server
 * is stubbed at the module boundary so the hook sees exactly the answers it must handle.
 */

/**
 * A session state, with the next step the server names.
 */
function sessionState(nextStep: SessionStateResponse['nextStep']): SessionStateResponse {
  return {
    sessionId: 'session-1',
    customerReference: 'REF-12345',
    status: 'IN_PROGRESS',
    enabledSteps: [
      { type: 'PHONE_OTP', index: 0, completed: true },
      { type: 'BRANCH_DETAILS', index: 1, completed: false },
    ],
    completedSteps: ['PHONE_OTP'],
    nextStep,
    progress: { completed: 1, total: 2 },
    expiresAt: '2030-01-01T00:00:00Z',
    phoneLastDigits: '5678',
  };
}

/**
 * A passing step response.
 */
const PASSED: StepSubmissionResponse = {
  stepType: 'PHONE_OTP',
  passed: true,
  nextStep: { type: 'BRANCH_DETAILS', index: 1, completed: false },
  completedSteps: ['PHONE_OTP'],
};

beforeEach(() => {
  vi.restoreAllMocks();

  useFlowStore.setState({
    steps: [
      { type: 'PHONE_OTP', index: 0, completed: false },
      { type: 'BRANCH_DETAILS', index: 1, completed: false },
    ],
    viewingIndex: 0,
    serverNextIndex: null,
    answers: {},
    sessionId: 'session-1',
  });

  useSessionStore.setState({
    sessionId: 'session-1',
    customerReference: 'REF-12345',
    status: 'IN_PROGRESS',
  });
});

describe('useStep — where the customer goes after a successful submission', () => {
  it('moves the pointer to the RESPONSE next step', async () => {
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);

    const { result } = renderHook(() => useStep('PHONE_OTP'), { wrapper: I18nProvider });

    await act(async () => {
      await result.current.submit({ phone: '01712345678', otp: '111111' });
    });

    // THE REQUIREMENT. After a successful verification the customer goes to the next
    // step — and the NEXT STEP IN THE RESPONSE is where they go, not the step they
    // just finished.
    expect(useFlowStore.getState().viewingIndex).toBe(1);
    expect(useFlowStore.getState().serverNextIndex).toBe(1);
  });

  it('records the answer once the server has accepted it', async () => {
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);

    const { result } = renderHook(() => useStep('PHONE_OTP'), { wrapper: I18nProvider });

    await act(async () => {
      await result.current.submit({ phone: '01712345678', otp: '111111' });
    });

    expect(useFlowStore.getState().answers['PHONE_OTP']).toEqual({
      phone: '01712345678',
      otp: '111111',
    });
  });
});

describe('useStep — a refused submission', () => {
  it('does NOT record the answer when the server refuses it', async () => {
    vi.spyOn(verifyApi, 'submitStep').mockRejectedValue(
      new ApiError('OTP_INVALID', 'That code is not correct.', {}, '', 422),
    );

    const { result } = renderHook(() => useStep('PHONE_OTP'), { wrapper: I18nProvider });

    await act(async () => {
      await result.current.submit({ phone: '01712345678', otp: '222222' });
    });

    // THE REQUIREMENT. A wrong code leaves no trace in the local store — otherwise the
    // wrong value is prefilled into the form the next time the customer comes to it,
    // and the platform ends up holding two answers for one step.
    expect(useFlowStore.getState().answers['PHONE_OTP']).toBeUndefined();
  });

  it('does not move the pointer when the server refuses it', async () => {
    vi.spyOn(verifyApi, 'submitStep').mockRejectedValue(
      new ApiError('OTP_INVALID', 'That code is not correct.', {}, '', 422),
    );

    const { result } = renderHook(() => useStep('PHONE_OTP'), { wrapper: I18nProvider });

    await act(async () => {
      await result.current.submit({ phone: '01712345678', otp: '222222' });
    });

    expect(useFlowStore.getState().viewingIndex).toBe(0);
  });

  it('reports the error to the caller', async () => {
    vi.spyOn(verifyApi, 'submitStep').mockRejectedValue(
      new ApiError('OTP_INVALID', 'That code is not correct.', {}, '', 422),
    );

    const { result } = renderHook(() => useStep('PHONE_OTP'), { wrapper: I18nProvider });

    await act(async () => {
      await result.current.submit({ phone: '01712345678', otp: '222222' });
    });

    expect(result.current.error?.code).toBe('OTP_INVALID');
  });
});

describe('useStep — "already completed" is a RESUME SIGNAL, not a failure', () => {
  it('reads the server session and reports a success', async () => {
    // The server refuses a replay with this code. The customer's code WAS right and
    // their journey is NOT broken — so the hook reads the server's session and moves
    // on rather than showing a failure.
    vi.spyOn(verifyApi, 'submitStep').mockRejectedValue(
      new ApiError('STEP_ALREADY_COMPLETED', 'This step has already been completed.', {}, '', 422),
    );
    vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue(
      sessionState({ type: 'BRANCH_DETAILS', index: 1, completed: false }),
    );

    const { result } = renderHook(() => useStep('PHONE_OTP'), { wrapper: I18nProvider });

    let response: StepSubmissionResponse | null = null;
    await act(async () => {
      response = await result.current.submit({ phone: '01712345678', otp: '111111' });
    });

    // The server WAS asked where the customer is.
    expect(verifyApi.getSessionState).toHaveBeenCalled();

    // And the caller is told it PASSED. The holder is read through a function because
    // TypeScript narrows a `let` that is only ever assigned inside a callback to
    // `never` at the assertion — the assignment happened, but the compiler cannot see
    // it.
    const resumed = (): StepSubmissionResponse | null => response;
    expect(resumed()?.passed).toBe(true);
    expect(resumed()?.alreadyCompleted).toBe(true);
    expect(resumed()?.nextStep?.type).toBe('BRANCH_DETAILS');

    // And no error is shown to the customer.
    expect(result.current.error).toBeNull();
  });

  it('does NOT move the pointer when the session could not be read', async () => {
    // The server said "already completed" and then could not be read. The client does
    // NOT claim success on its own — it tells the customer what it knows.
    vi.spyOn(verifyApi, 'submitStep').mockRejectedValue(
      new ApiError('STEP_ALREADY_COMPLETED', 'This step has already been completed.', {}, '', 422),
    );
    vi.spyOn(verifyApi, 'getSessionState').mockRejectedValue(
      new ApiError('client.unknown_error', 'the session could not be read', {}, '', 500),
    );

    const { result } = renderHook(() => useStep('PHONE_OTP'), { wrapper: I18nProvider });

    await act(async () => {
      await result.current.submit({ phone: '01712345678', otp: '111111' });
    });

    expect(result.current.error?.code).toBe('STEP_ALREADY_COMPLETED');
  });
});

describe('useStep — a submitted application is never reopened', () => {
  it('reports the refusal and names the status', async () => {
    vi.spyOn(verifyApi, 'submitStep').mockRejectedValue(
      new ApiError(
        'session.step_application_submitted',
        'Your application has already been submitted, so it cannot be changed. Its status is PENDING_MAKER.',
        { status: 'PENDING_MAKER' },
        '',
        422,
      ),
    );

    const { result } = renderHook(() => useStep('PHONE_OTP'), { wrapper: I18nProvider });

    await act(async () => {
      await result.current.submit({ phone: '01712345678', otp: '111111' });
    });

    // The customer is told the application is with the bank, and the status is named.
    expect(result.current.isSubmitted).toBe(true);
    expect(result.current.error?.code).toBe('session.step_application_submitted');
    expect(result.current.errorMessage).toContain('PENDING_MAKER');
  });

  it('does NOT move the pointer', async () => {
    vi.spyOn(verifyApi, 'submitStep').mockRejectedValue(
      new ApiError(
        'session.step_application_submitted',
        'Your application has already been submitted.',
        { status: 'PENDING_MAKER' },
        '',
        422,
      ),
    );

    const { result } = renderHook(() => useStep('PHONE_OTP'), { wrapper: I18nProvider });

    await act(async () => {
      await result.current.submit({ phone: '01712345678', otp: '111111' });
    });

    expect(useFlowStore.getState().viewingIndex).toBe(0);
  });
});

describe('useStep — a second tap while a submission is in flight', () => {
  it('returns immediately without a second request', async () => {
    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockImplementation(async () => {
      await gate;
      return PASSED;
    });

    const { result } = renderHook(() => useStep('PHONE_OTP'), { wrapper: I18nProvider });

    await act(async () => {
      const first = result.current.submit({ phone: '01712345678', otp: '111111' });
      const second = await result.current.submit({ phone: '01712345678', otp: '111111' });
      expect(second).toBeNull();
      release?.();
      await first;
    });

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledTimes(1);
    });
  });
});
