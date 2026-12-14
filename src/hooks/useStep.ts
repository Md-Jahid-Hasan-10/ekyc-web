import { useCallback, useMemo, useRef, useState } from 'react';
import { submitStep, type ServerStep, type StepSubmissionResponse } from '@/api/verifyApi';
import { syncFromServer } from '@/api/flowSync';
import { ApiError } from '@/api/client';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore, setSessionToken } from '@/stores/sessionStore';
import { useTranslation } from '@/i18n';
import { translateErrorCode } from '@/i18n/errorMessages';

/**
 * Puts a step's payload under the key the server reads.
 *
 * <p><strong>WHY THE PAYLOAD IS WRAPPED AND NOT SENT FLAT.</strong> The server's step
 * endpoint reads exactly one member of the request body — {@code result} — and stores it
 * verbatim in {@code session.step_results.result}. Everything else in the body is ignored.
 * A payload sent flat would therefore be recorded as an empty result, and the saved
 * answers that a resumed customer is supposed to find prefilled would be gone.
 *
 * <p>This is the single choke point every step submission passes through, so the
 * wrapping is done once, here, rather than in each step's own form. The OTP module
 * writes a shaped result the same way ({@code phoneBound}, {@code channel},
 * {@code masked}, {@code hash}), so a resumed customer sees the OTP step's shape and the
 * form steps' shape side by side.
 *
 * <p><strong>WHY AN ALREADY-WRAPPED PAYLOAD IS LEFT ALONE.</strong> A caller that has
 * already put its answer under {@code result} knows what it is doing; wrapping again
 * would bury it one level too deep.
 */
function withResultEnvelope(payload: Record<string, unknown>): Record<string, unknown> {
  if ('result' in payload) {
    return payload;
  }
  return { result: payload };
}

/**
 * The step hook.
 *
 * <p><strong>What it knows and what it does not.</strong> It knows ONE step — the one it
 * was asked about — and it submits to the server's generic step endpoint. It does not know
 * what comes next, whether the step is legal, or whether the customer has already done it.
 * The server's step registry decides all of that, and the client asks.
 *
 * <p><strong>Why the client does not check the prerequisites.</strong> A client-side
 * prerequisite check would be a SECOND copy of the server's rules, and the two would drift.
 * The client would then be enforcing rules that are subtly different from the ones that
 * actually matter, and a customer blocked by the stale copy would see a dead end the server
 * would have allowed.
 */
export interface UseStepResult {
  /** The step, as the server described it. */
  step: ServerStep | null;
  /** The step's configuration — what the UI needs to render it. */
  config: Record<string, unknown> | undefined;
  /** The steps that must be completed before this one. */
  prerequisites: string[];
  /** Whether the step has been completed. */
  completed: boolean;
  /** Whether a submission is in flight. */
  isSubmitting: boolean;
  /** The error from the last submission, if it failed. */
  error: ApiError | null;
  /**
   * The error message to show the customer, in their language.
   *
   * <p>The server's code is mapped to a catalogue entry. The server's own message is the
   * fallback — it is written for logs and may name internals, so it is the second choice
   * and not the first.
   */
  errorMessage: string | null;
  /** The server's hint about what happens next. */
  nextStepHint: string | undefined;
  /**
   * Whether the last submission was a RESUME rather than a fresh attempt.
   *
   * <p><strong>WHY THE CUSTOMER IS TOLD.</strong> The server's "this step is already
   * completed" is not a failure and not something the customer did wrong. But the
   * customer's code was accepted and the screen changed without a word, and a customer
   * who cannot explain what the app just did will assume it broke. So the step says
   * what happened.
   */
  resumed: boolean;
  /**
   * Whether the application has already been SUBMITTED.
   *
   * <p><strong>WHY THIS IS NOT AN ERROR THE CUSTOMER CAN FIX.</strong> A submitted
   * application cannot be changed — the bank is reviewing it. So the customer is shown
   * the confirmation rather than an error, because there is nothing for them to do.
   */
  isSubmitted: boolean;
  /**
   * Submits the step.
   *
   * <p>Returns the server's response, or null when the submission was rejected.
   */
  submit: (payload?: Record<string, unknown>) => Promise<StepSubmissionResponse | null>;
  /** The next step the server named, from the last submission. */
  nextStep: ServerStep | null;
}

/**
 * Reads and submits one step.
 *
 * @param stepType the step's type, e.g. {@code PHONE_OTP}
 */
export function useStep(stepType: string): UseStepResult {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<StepSubmissionResponse | null>(null);
  const [resumed, setResumed] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const { locale } = useTranslation();

  const steps = useFlowStore((state) => state.steps);
  const setAnswer = useFlowStore((state) => state.setAnswer);
  const setViewingIndex = useFlowStore((state) => state.setViewingIndex);
  const setServerNextIndex = useFlowStore((state) => state.setServerNextIndex);
  const markStepCompleted = useSessionStore((state) => state.markStepCompleted);
  const setCurrentStep = useSessionStore((state) => state.setCurrentStep);

  /**
   * Whether a submission is already in flight.
   *
   * <p><strong>Why this matters here more than anywhere else.</strong> A customer on a slow
   * phone double-taps. Two submissions of the same OTP is not merely untidy — the server
   * counts attempts, and the second submission of a correct code can be counted as a second
   * attempt against a limit. A ref is used rather than the state because state updates are
   * asynchronous: two taps in the same tick would both read the old {@code isSubmitting}
   * value and both proceed.
   */
  const inFlight = useRef(false);

  const step = useMemo<ServerStep | null>(
    () => steps.find((candidate) => candidate.type === stepType) ?? null,
    [steps, stepType],
  );

  const submit = useCallback(
    async (payload: Record<string, unknown> = {}) => {
      // The guard is first, before any state change. A second tap on a slow phone lands
      // here while the first request is still in flight, and it returns immediately.
      if (inFlight.current) {
        return null;
      }
      inFlight.current = true;
      setIsSubmitting(true);
      setError(null);
      setResumed(false);

      try {
        const response = await submitStep(stepType, withResultEnvelope(payload));

        setResult(response);

        // THE SERVER SAID THE STEP WAS ALREADY DONE, AND ACCEPTED IT. The customer's
        // code was right; the step was simply finished already.
        if (response.alreadyCompleted === true) {
          setResumed(true);
        }

        // THE NUMBER ALREADY HAS A LIVE JOURNEY AT THIS BANK, AND THE PLATFORM MOVED
        // THE CUSTOMER TO IT.
        //
        // <p><strong>THIS IS THE ONE-KYC-PER-BANK RULE REACHING THE SCREEN.</strong> The
        // customer arrived through a fresh dashboard link and proved a number that
        // already had an unfinished journey at this bank. The platform did not start a
        // second one — it marked the empty shell SUPERSEDED and handed the customer the
        // journey that holds their answers, with a fresh credential.
        //
        // <p><strong>SO THE CLIENT PUTS ITSELF IN STEP WITH THAT JOURNEY.</strong> The
        // fresh credential replaces the one in memory, and the session state is re-read
        // from the server — which is now the live journey. The pointer moves to the first
        // step the customer has NOT completed, and their saved answers are prefilled,
        // because the re-read carries them.
        if (response.existingSessionId != null && response.existingSessionToken != null) {
          setSessionToken(response.existingSessionToken);

          const synced = await syncFromServer();

          return {
            ...response,
            nextStep: synced.nextStep,
            completedSteps: synced.state.completedSteps,
          };
        }

        // THE ANSWER IS RECORDED ONLY AFTER THE SERVER ACCEPTED IT.
        //
        // The answer used to be recorded BEFORE the error check, so a submission the
        // server REFUSED still left its answer in the local store — and the next
        // prefill of that step would show the customer a value the platform never
        // accepted. The local store is a copy of what the server holds, so it is
        // written when the server agrees, and not before.
        setAnswer(stepType, payload);

        // A step that was already completed is not a failure. The customer may have
        // submitted it on another tab, or the button was double-tapped before the guard
        // was in place. Either way the customer's intent was clear and the server has
        // already accepted the payload, so the journey moves on.
        if (response.alreadyCompleted === true || response.passed) {
          markStepCompleted(stepType);

          if (response.nextStep !== null) {
            // THE POINTER GOES TO THE RESPONSE'S NEXT STEP — ALWAYS.
            //
            // The server's response is the authority on where the customer is now. The
            // client must not keep them on the step they just submitted: the customer's
            // intent was to MOVE ON, and staying put is the bug this replaces.
            setServerNextIndex(response.nextStep.index);
            setViewingIndex(response.nextStep.index);

            setCurrentStep({
              currentStep: response.nextStep.type,
              currentStepIndex: response.nextStep.index,
              stepType: response.nextStep.type,
            });
          }
        }

        return response;
      } catch (caught) {
        const apiError =
          caught instanceof ApiError
            ? caught
            : new ApiError('client.unknown_error', 'the step could not be submitted', {}, '', null);

        // THE APPLICATION WAS ALREADY SUBMITTED.
        //
        // <p><strong>THIS IS NOT A STEP PROBLEM — IT IS THE END OF THE JOURNEY.</strong>
        // The server refuses to change the steps of a submitted application, and it
        // names the status in the error's details. The customer is told what the
        // application is and what state it is in, and the journey is not reopened.
        if (apiError.is('session.step_application_submitted')) {
          setError(apiError);
          setIsSubmitted(true);
          return null;
        }

        // THE SERVER SAID "THIS STEP IS ALREADY DONE" — AS AN ERROR CODE.
        //
        // <p><strong>THIS IS A RESUME SIGNAL, NOT A FAILURE.</strong> The customer
        // verified their phone, closed the page and came back; the server holds the
        // completed step, and its answer to a repeat submission is this code. Showing
        // the customer an error for it would be a lie — their code WAS right, and their
        // journey is NOT broken. So the client reads the server's session, follows the
        // pointer to the first incomplete step, and reports a SUCCESS.
        //
        // <p>The server now returns {@code alreadyCompleted: true} on a successful
        // repeat, so this path is the fallback for a server that has not been
        // redeployed — and it is also the path for a step the server refuses for a
        // genuine reason, where the client must not claim success on its own.
        if (apiError.is('STEP_ALREADY_COMPLETED')) {
          markStepCompleted(stepType);
          setResumed(true);

          try {
            const synced = await syncFromServer();

            const resumed: StepSubmissionResponse = {
              stepType,
              passed: true,
              alreadyCompleted: true,
              nextStep: synced.nextStep,
              completedSteps: synced.state.completedSteps,
              savedData: {},
            };

            setResult(resumed);

            return resumed;
          } catch {
            // The server could not be read. The customer is told the truth — the step
            // is done — but the client does NOT pretend to know where the journey
            // continues, because it does not.
            setError(apiError);
            return null;
          }
        }

        setError(apiError);
        return null;
      } finally {
        inFlight.current = false;
        setIsSubmitting(false);
      }
    },
    [
      stepType,
      setAnswer,
      markStepCompleted,
      setCurrentStep,
      setViewingIndex,
      setServerNextIndex,
    ],
  );

  return {
    step,
    config: step?.config,
    prerequisites: step?.prerequisites ?? [],
    completed: step?.completed === true,
    isSubmitting,
    error,
    errorMessage:
      error === null
        ? null
        : translateErrorCode(error.code, locale, error.message, errorParams(error)),
    nextStepHint: result?.nextStepHint,
    resumed,
    isSubmitted,
    submit,
    nextStep: result?.nextStep ?? null,
  };
}

/**
 * The values to interpolate into the error's message.
 *
 * <p><strong>WHY THE STATUS IS INTERPOLATED.</strong> "Your application has already been
 * submitted" leaves the customer asking "submitted to whom, and what happens now?" — the
 * status is the second half of the answer, and the server sends it in the error's
 * details. So it is read out of there and put into the message.
 *
 * <p><strong>AND THE ONE-KYC-PER-BANK REFUSAL CARRIES A STATUS TOO.</strong> It says the
 * customer may not apply again at this bank, and "your application exists" is only half
 * of that answer — the other half is what state it is in, and the server sends that in
 * the same details member.
 */
function errorParams(error: ApiError): Record<string, string | number> | undefined {
  const carriesStatus =
    error.is('session.step_application_submitted') ||
    error.is('session.kyc_already_completed');

  if (!carriesStatus) {
    return undefined;
  }

  const status = error.details['status'];

  return typeof status === 'string' ? { status } : undefined;
}
