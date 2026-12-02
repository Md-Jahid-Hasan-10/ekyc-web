import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getSessionState,
  resumeSession,
  type ResumeResponse,
  type SessionStateResponse,
} from '@/api/verifyApi';
import { ApiError, CLIENT_ERROR_CODES } from '@/api/client';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';

/**
 * The session hook.
 *
 * <p><strong>What it owns.</strong> The session's authoritative state lives on the SERVER.
 * This hook fetches it, keeps the local stores in step with it, and exposes the two things
 * a customer can do to recover from an interruption: {@link refresh} and {@link resume}.
 *
 * <p><strong>Why the flow store is updated from here and not from the components.</strong>
 * The step list is the server's, and it changes whenever a step completes. If each step
 * component wrote its own version of the list, the list would drift — one component would
 * know a step is done and another would not. So the fetch is the ONE place the list is
 * written, and every component reads it from the store.
 */
export interface UseSessionResult {
  /** The session state from the server, or null before the first load. */
  session: SessionStateResponse | null;
  /** Whether the first load is in flight. */
  isLoading: boolean;
  /** The error from the last load, if it failed. */
  error: ApiError | null;
  /** Reloads the session state. */
  refresh: () => Promise<void>;
  /**
   * Resumes an interrupted session.
   *
   * <p>Either by phone number — the server sends a resume link — or by OTP, which resumes
   * the session directly.
   */
  resume: (input: { phone?: string; otp?: string }) => Promise<ResumeResponse>;
  /** Whether a resume is in flight. */
  isResuming: boolean;
  /** Whether the session has expired and the customer must resume. */
  isExpired: boolean;
  /** Whether the session is gone and the customer must resume. */
  needsResume: boolean;
}

/**
 * Reads the session state and keeps the stores in step with it.
 */
export function useSession(sessionId?: string): UseSessionResult {
  const [session, setSession] = useState<SessionStateResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [isResuming, setIsResuming] = useState(false);

  const startSession = useSessionStore((state) => state.startSession);
  const setSteps = useFlowStore((state) => state.setSteps);
  const setCurrentStepIndex = useFlowStore((state) => state.setCurrentStepIndex);

  /**
   * Whether a load is already in flight.
   *
   * <p><strong>Why this is a ref and not the {@code isLoading} state.</strong> State updates
   * are asynchronous — setting {@code isLoading} does not change it until the next render,
   * so two calls in the same tick would both see the old value and both proceed. A ref is
   * updated synchronously, so the second call sees it immediately. This is the difference
   * between one request and two.
   */
  const inFlight = useRef(false);

  const applyState = useCallback(
    (state: SessionStateResponse) => {
      setSession(state);

      startSession({
        sessionId: state.sessionId,
        customerReference: state.customerReference,
        currentStep: state.nextStep?.type ?? null,
        currentStepIndex: state.nextStep?.index ?? null,
        stepType: state.nextStep?.type ?? null,
        status: state.status,
        expiresAt: state.expiresAt ?? null,
        phoneLastDigits: state.phoneLastDigits ?? null,
        completedStepTypes: state.completedSteps,
        // The tenant's allowed origins. These are the target origin of the status
        // messages the app posts to its parent — see parentMessaging.
        frameAncestors: state.frameAncestors ?? [],
      });

      /*
        The step list, WITH the completed flags reconciled against the server's own list
        of completed step types.

        <p><strong>WHY THE TWO ARE RECONCILED AND NOT TAKEN AS SENT.</strong> The server
        sends the journey twice: as {@code enabledSteps} (the steps, in order, each with a
        {@code completed} flag) and as {@code completedSteps} (the types the customer has
        finished). The second is unambiguous — a list of types, nothing to interpret. The
        first carries a boolean per step, and a server that sets the list but forgets the
        flag would leave the client believing the customer had completed nothing: the
        review screen would list no steps, and the flow's "already done" checks would
        treat a finished journey as unfinished.

        <p>So {@code completedSteps} is the authority, and the per-step flag is derived
        from it. A step is completed if the server named it as completed OR flagged it as
        completed — the union, so a server that populates only one of the two is still
        understood correctly. Neither source is discarded: the union cannot lose
        information, and it cannot invent a completion the server did not report.
       */
      const completedTypes = new Set(state.completedSteps);
      const steps = state.enabledSteps.map((step) => ({
        ...step,
        completed: step.completed || completedTypes.has(step.type),
      }));

      setSteps(steps, state.sessionId);

      // The pointer follows the server's next step. If the server says the next step is at
      // index 3, the customer is on step 3 — not on whatever the local index happened to be.
      if (state.nextStep !== null) {
        setCurrentStepIndex(state.nextStep.index);
      }
    },
    [startSession, setSteps, setCurrentStepIndex],
  );

  const refresh = useCallback(async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setIsLoading(true);
    try {
      const state = await getSessionState();
      applyState(state);
      setError(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : null);
    } finally {
      inFlight.current = false;
      setIsLoading(false);
    }
  }, [applyState]);

  useEffect(() => {
    void refresh();
  }, [refresh, sessionId]);

  const resume = useCallback(
    async (input: { phone?: string; otp?: string }) => {
      if (inFlight.current) {
        throw new ApiError(
          CLIENT_ERROR_CODES.malformed,
          'a resume is already in progress',
          {},
          '',
          null,
        );
      }
      inFlight.current = true;
      setIsResuming(true);
      try {
        const result = await resumeSession(input);
        // An OTP resume returns a session token. A phone resume returns a link that the
        // customer follows — and the token arrives when they come back. So the state is
        // only refetched when the resume actually produced a session.
        if (result.otpSent) {
          await refresh();
        }
        return result;
      } finally {
        inFlight.current = false;
        setIsResuming(false);
      }
    },
    [refresh],
  );

  const isExpired = session?.status === 'EXPIRED' || error?.is('SESSION_EXPIRED') === true;
  const needsResume =
    isExpired ||
    error?.status === 401 ||
    error?.code === CLIENT_ERROR_CODES.unauthorized;

  return {
    session,
    isLoading,
    error,
    refresh,
    resume,
    isResuming,
    isExpired,
    needsResume,
  };
}
