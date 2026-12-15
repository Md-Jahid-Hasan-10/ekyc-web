import { useCallback, useRef, useState } from 'react';
import {
  continueJourney as continueJourneyRequest,
  continueJourneyInBank as continueJourneyInBankRequest,
  requestContinuationChoices,
  requestContinuationCode,
  type ContinuationResponse,
  type ResumeBankChoice,
  type ResumeCodeIssuedResponse,
  type SessionStateResponse,
} from '@/api/verifyApi';
import { useFlowStore } from '@/stores/flowStore';
import { setSessionToken, useSessionStore } from '@/stores/sessionStore';

/**
 * The continue-a-journey hook.
 *
 * <p><strong>WHAT IT DOES.</strong> It picks a journey back up by a phone number the
 * customer has proved they own, and it puts the client back in step with the server's
 * answer: the fresh token goes into memory, the completed steps go into the stores, the
 * saved answers go into the flow store so the form is prefilled, and the pointer moves to
 * the next step that has not been completed.
 *
 * <p><strong>WHY THE TOKEN IS STORED HERE AND NOT IN THE SESSION HOOK.</strong> The
 * session hook's job is to READ a session that the customer already holds a token for.
 * This hook's job is to OBTAIN a token, and the token is the whole point of the call — so
 * it is stored here, in the same place the handoff exchange stores it, and the session
 * hook reads it afterwards like any other session.
 *
 * <p><strong>WHY THE PROGRESS IS APPLIED RATHER THAN RE-FETCHED.</strong> The server has
 * already told the client which steps are done and which comes next. Fetching
 * {@code GET /verify/v1/session} again would be a second round trip for an answer the
 * client already holds — and on a slow mobile connection that is a second second of
 * waiting for the customer to see the step they came back for.
 */
export interface UseContinueJourneyResult {
  /**
   * Asks for a continuation code.
   *
   * <p>The response says nothing about the number — no masked number, no "we found your
   * journey" — so the caller shows the same thing whichever case it is.
   */
  requestCode: (phone: string) => Promise<ResumeCodeIssuedResponse>;
  /**
   * Picks the journey up.
   *
   * <p>Throws the server's {@link ApiError} when the journey cannot be picked up — a
   * submitted application, an expired session, a wrong code. The caller shows the
   * customer what they were told.
   */
  continueJourney: (phone: string, code: string) => Promise<ContinuationResponse>;
  /**
   * Asks which banks the number has an application in.
   *
   * <p>Behind the code — so it is only reachable once the customer has proved the number
   * is theirs. The answer names only the banks the number has something in.
   */
  requestChoices: (phone: string, code: string) => Promise<ResumeBankChoice[]>;
  /**
   * Continues the journey in a bank the customer chose.
   *
   * <p>Throws the server's {@link ApiError} when the journey cannot be picked up — the
   * same refusals {@link continueJourney} raises.
   */
  continueInBank: (
    phone: string,
    code: string,
    clientId: string,
  ) => Promise<ContinuationResponse>;
  /** Whether a continuation is in flight. */
  isContinuing: boolean;
  /** Whether a code request is in flight. */
  isRequestingCode: boolean;
}

/**
 * Picks a journey back up.
 */
export function useContinueJourney(): UseContinueJourneyResult {
  const [isContinuing, setIsContinuing] = useState(false);
  const [isRequestingCode, setIsRequestingCode] = useState(false);

  const startSession = useSessionStore((state) => state.startSession);
  const setSteps = useFlowStore((state) => state.setSteps);
  const setViewingIndex = useFlowStore((state) => state.setViewingIndex);
  const setServerNextIndex = useFlowStore((state) => state.setServerNextIndex);
  const setAnswer = useFlowStore((state) => state.setAnswer);

  /**
   * Whether a continuation is already in flight.
   *
   * <p>A ref and not the state, for the same reason the step hook uses one: state updates
   * are asynchronous, so two taps in the same tick would both read the old value and
   * both proceed — and this call issues a fresh token, so doing it twice would leave the
   * customer holding a token the server has already replaced.
   */
  const inFlight = useRef(false);

  /**
   * Puts the client in step with the server's answer to a continuation.
   *
   * <p><strong>IT IS ONE FUNCTION BECAUSE THERE ARE TWO CALLERS.</strong> The customer may
   * continue the newest application without naming a bank, or continue one they picked
   * from a list — and both answers are the same shape and mean the same thing. So the
   * stores are put in step in one place, and neither caller can drift from the other.
   *
   * @param response the server's continuation
   */
  const applyContinuation = useCallback(
    (response: ContinuationResponse) => {
      // THE TOKEN GOES INTO MEMORY, AND NOWHERE ELSE. See sessionStore.
      setSessionToken(response.sessionToken);

      // THE STORES ARE PUT IN STEP WITH THE SERVER'S ANSWER.
      //
      // The completed steps and the next step are the server's, so they replace the
      // client's — the client's copy is what was lost when the customer walked away,
      // and it must not be merged with the server's.
      const progress = response.progress;

      startSession({
        sessionId: response.session.sessionId,
        customerReference: response.session.customerReference,
        currentStep: progress.nextStep?.type ?? null,
        currentStepIndex: progress.nextStep?.index ?? null,
        stepType: progress.nextStep?.type ?? null,
        status: response.session.status,
        expiresAt: response.session.expiresAt ?? null,
        completedStepTypes: progress.completedSteps,
      });

      const completedTypes = new Set(progress.completedSteps);
      const steps = progress.enabledSteps.map((step) => ({
        ...step,
        completed: step.completed || completedTypes.has(step.type),
      }));

      setSteps(steps, response.session.sessionId);

      // THE POINTER MOVES TO THE STEP THE SERVER NAMED.
      //
      // A continuation is a fresh pickup, not a refresh of a journey the customer is
      // already looking at — there is nothing to preserve, so the pointer goes where
      // the server says the customer is.
      if (progress.nextStep !== null) {
        setServerNextIndex(progress.nextStep.index);
        setViewingIndex(progress.nextStep.index);
      }

      // THE SAVED ANSWERS GO INTO THE FLOW STORE, SO THE FORM IS PREFILLED.
      //
      // This is the difference between "pick up where you left off" and "start the form
      // again with the answers you already gave still saved on the server". The server
      // carried them across; the client has to put them where the form reads them.
      for (const [stepType, answer] of Object.entries(response.savedData ?? {})) {
        if (answer !== null && typeof answer === 'object' && !Array.isArray(answer)) {
          setAnswer(stepType, answer as Record<string, unknown>);
        }
      }
    },
    [startSession, setSteps, setViewingIndex, setServerNextIndex, setAnswer],
  );

  const continueJourney = useCallback(
    async (phone: string, code: string) => {
      if (inFlight.current) {
        throw new Error('a continuation is already in progress');
      }
      inFlight.current = true;
      setIsContinuing(true);
      try {
        const response = await continueJourneyRequest({ phone, code });

        applyContinuation(response);

        return response;
      } finally {
        inFlight.current = false;
        setIsContinuing(false);
      }
    },
    [applyContinuation],
  );

  /**
   * Continues the journey in a bank the customer chose.
   *
   * <p><strong>IT IS THE SAME CONTINUATION, IN A NAMED BANK.</strong> The chosen bank
   * narrows the server's search over the number's OWN journeys — it cannot reach a journey
   * the number was not already bound to. So this is not a wider door than
   * {@link continueJourney}; it is the same door, pointed at one application instead of the
   * newest one.
   */
  const continueInBank = useCallback(
    async (phone: string, code: string, clientId: string) => {
      if (inFlight.current) {
        throw new Error('a continuation is already in progress');
      }
      inFlight.current = true;
      setIsContinuing(true);
      try {
        const response = await continueJourneyInBankRequest({ phone, code, clientId });

        applyContinuation(response);

        return response;
      } finally {
        inFlight.current = false;
        setIsContinuing(false);
      }
    },
    [applyContinuation],
  );

  /**
   * Asks which banks the number has an application in.
   *
   * <p><strong>IT IS BEHIND THE CODE, AND IT IS A SEPARATE CALL.</strong> The server will
   * not name the banks until the customer has proved the number is theirs, and the proof
   * is the code — so the call carries it. The answer names only the banks the number has
   * something in, so the list is never a window onto somebody else's customers.
   */
  const requestChoices = useCallback(
    async (phone: string, code: string) => {
      const response = await requestContinuationChoices({ phone, code });

      return response.banks ?? [];
    },
    [],
  );

  /**
   * Asks for a continuation code.
   *
   * <p><strong>ITS OWN IN-FLIGHT GUARD, AND WHY IT IS NOT THE SAME ONE.</strong> The
   * continuation's guard refuses a SECOND continuation, because a second one would mint a
   * second token and leave the customer holding one the server has already replaced. A
   * second CODE REQUEST is harmless in that way — the newest code replaces the older
   * one, which is exactly what a resend is for — so it gets its own flag rather than
   * being blocked by the continuation's.
   */
  const requestCode = useCallback(async (phone: string) => {
    if (isRequestingCode) {
      throw new Error('a code request is already in progress');
    }
    setIsRequestingCode(true);
    try {
      return await requestContinuationCode({ phone: phone.trim() });
    } finally {
      setIsRequestingCode(false);
    }
  }, [isRequestingCode]);

  return {
    requestCode,
    continueJourney,
    requestChoices,
    continueInBank,
    isContinuing,
    isRequestingCode,
  };
}

/**
 * The progress the server sent, in the client's shape.
 *
 * <p>Exported for the tests, which assert that a resumed journey skips the steps the
 * customer has already done.
 */
export function toSessionState(response: ContinuationResponse): SessionStateResponse {
  const progress = response.progress;
  const completedTypes = new Set(progress.completedSteps);

  return {
    sessionId: progress.sessionId,
    customerReference: progress.customerReference,
    status: progress.status,
    enabledSteps: progress.enabledSteps.map((step) => ({
      ...step,
      completed: step.completed || completedTypes.has(step.type),
    })),
    completedSteps: progress.completedSteps,
    nextStep: progress.nextStep,
    progress: progress.progress,
    expiresAt: progress.expiresAt,
    failedAtStep: progress.failedAtStep ?? null,
  };
}
