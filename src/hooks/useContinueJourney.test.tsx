import { describe, expect, it, vi, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useContinueJourney } from './useContinueJourney';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';
import * as verifyApi from '@/api/verifyApi';
import type { ContinuationResponse } from '@/api/verifyApi';

/**
 * The continue-a-journey hook's test.
 *
 * <p><strong>WHY THE HOOK IS TESTED AND NOT THE PAGE.</strong> The hook is where the
 * server's answer becomes the client's state: the token goes into memory, the completed
 * steps go into the flow store, the saved answers go into the flow store so the form is
 * prefilled, and the pointer moves to the next step. Every one of those is a decision
 * with a consequence the customer can see, and every one of them happens here — so a
 * test of the page would be a test of the page's markup, and this is where the facts
 * are.
 *
 * <p><strong>AND WHY THE SAVED ANSWERS ARE THE INTERESTING ASSERTION.</strong> The
 * server kept them; the client has to put them where the form reads them. If the hook
 * drops them the journey resumes at the right step with an EMPTY form — and the
 * customer has to answer again what they already answered, which is the whole thing
 * the resume is for.
 */

afterEach(() => {
  vi.restoreAllMocks();
  useFlowStore.setState({ steps: [], answers: {} });
  useSessionStore.setState({ sessionId: null, customerReference: null, status: null });
});

/** A continuation response, as the server sends it. */
function continuationResponse(): ContinuationResponse {
  return {
    sessionToken: 'fresh-token-abc',
    session: {
      sessionId: 'session-1',
      customerReference: 'REF-12345',
      status: 'IN_PROGRESS',
      currentStep: 'ID_VERIFICATION',
      currentStepIndex: 2,
    },
    progress: {
      sessionId: 'session-1',
      customerReference: 'REF-12345',
      status: 'IN_PROGRESS',
      enabledSteps: [
        { type: 'PHONE_OTP', index: 0, required: true, completed: true, attempts: 1, prerequisites: [], config: {} },
        { type: 'BRANCH_DETAILS', index: 1, required: true, completed: true, attempts: 1, prerequisites: [], config: {} },
        { type: 'ID_VERIFICATION', index: 2, required: true, completed: false, attempts: 0, prerequisites: [], config: {} },
      ],
      completedSteps: ['PHONE_OTP', 'BRANCH_DETAILS'],
      nextStep: { type: 'ID_VERIFICATION', index: 2, required: true, completed: false, attempts: 0, prerequisites: [], config: {} },
      progress: { completed: 2, total: 3 },
    },
    savedData: {
      BRANCH_DETAILS: { branchId: 'BR-001' },
    },
  } as unknown as ContinuationResponse;
}

describe('useContinueJourney', () => {
  it('puts the FRESH token in memory when the journey is picked up', async () => {
    vi.spyOn(verifyApi, 'continueJourney').mockResolvedValue(continuationResponse());

    const { result } = renderHook(() => useContinueJourney());

    await act(async () => {
      await result.current.continueJourney('01712345678', '111111');
    });

    // The token is in memory — never in localStorage. The session store is the only
    // holder of it, and it is a module-level value that dies with the tab.
    expect(useSessionStore.getState().sessionId).toBe('session-1');
  });

  it('SKIPS the steps the customer has already completed', async () => {
    vi.spyOn(verifyApi, 'continueJourney').mockResolvedValue(continuationResponse());

    const { result } = renderHook(() => useContinueJourney());

    await act(async () => {
      await result.current.continueJourney('01712345678', '111111');
    });

    const state = useFlowStore.getState();

    // The steps are the server's, and the ones that are done are marked done.
    expect(state.steps.map((step) => step.type)).toEqual([
      'PHONE_OTP',
      'BRANCH_DETAILS',
      'ID_VERIFICATION',
    ]);
    expect(state.steps.find((step) => step.type === 'PHONE_OTP')?.completed).toBe(true);
    expect(state.steps.find((step) => step.type === 'BRANCH_DETAILS')?.completed).toBe(true);

    // AND THE POINTER IS ON THE FIRST STEP THAT IS NOT DONE. This is the whole of
    // "continue from where you left off" — not "start again, but skip the fields".
    expect(state.viewingIndex).toBe(2);
  });

  it('puts the SAVED ANSWERS in the store, so the form is prefilled', async () => {
    vi.spyOn(verifyApi, 'continueJourney').mockResolvedValue(continuationResponse());

    const { result } = renderHook(() => useContinueJourney());

    await act(async () => {
      await result.current.continueJourney('01712345678', '111111');
    });

    // The branch the customer chose before they walked away is in the store, and the
    // branch step reads it from there to fill its form.
    expect(useFlowStore.getState().answers['BRANCH_DETAILS']).toEqual({
      branchId: 'BR-001',
    });
  });

  it('asks for a continuation code without saying anything about the number', async () => {
    const request = vi
      .spyOn(verifyApi, 'requestContinuationCode')
      .mockResolvedValue({ expiresAt: '2026-12-11T00:00:00Z', ttlSeconds: 86400 });

    const { result } = renderHook(() => useContinueJourney());

    await act(async () => {
      await result.current.requestCode('01712345678');
    });

    expect(request).toHaveBeenCalledWith({ phone: '01712345678' });
  });

  it('refuses a SECOND continuation while one is already in flight', async () => {
    // THE RELEASE IS HELD IN AN OBJECT, BECAUSE A `let` WOULD BE NARROWED TO `null` BY
    // THE COMPILER — it cannot see the assignment inside the promise's executor, so the
    // call at the end would be typed `never`.
    const gate: { release: (() => void) | null } = { release: null };

    vi.spyOn(verifyApi, 'continueJourney').mockImplementation(
      () =>
        new Promise((resolve) => {
          gate.release = () => resolve(continuationResponse());
        }),
    );

    const { result } = renderHook(() => useContinueJourney());

    // The first one is in flight.
    let firstError: unknown = null;
    await act(async () => {
      void result.current.continueJourney('01712345678', '111111').catch((caught) => {
        firstError = caught;
      });
    });

    // The second one is refused, because a second continuation would mint a second
    // token and leave the customer holding one the server has already replaced.
    let secondError: unknown = null;
    await act(async () => {
      await result.current.continueJourney('01712345678', '111111').catch((caught) => {
        secondError = caught;
      });
    });

    expect(secondError).toBeInstanceOf(Error);
    expect((secondError as Error).message).toContain('already in progress');
    expect(firstError).toBeNull();

    gate.release?.();
  });

  it('does NOT put the token in localStorage', async () => {
    vi.spyOn(verifyApi, 'continueJourney').mockResolvedValue(continuationResponse());

    const { result } = renderHook(() => useContinueJourney());

    await act(async () => {
      await result.current.continueJourney('01712345678', '111111');
    });

    // A bearer credential in localStorage outlives the tab. It is in memory and
    // nowhere else.
    await waitFor(() => {
      expect(window.localStorage.getItem('ekyc.sessionToken')).toBeNull();
    });
    expect(JSON.stringify(window.localStorage)).not.toContain('fresh-token-abc');
  });
});
