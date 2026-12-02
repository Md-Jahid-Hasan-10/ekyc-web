import { useCallback, useMemo, useRef, useState } from 'react';
import { submitStep, type ServerStep, type StepSubmissionResponse } from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useTranslation } from '@/i18n';
import { translateErrorCode } from '@/i18n/errorMessages';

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

  const { locale } = useTranslation();

  const steps = useFlowStore((state) => state.steps);
  const setAnswer = useFlowStore((state) => state.setAnswer);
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

      try {
        const response = await submitStep(stepType, payload);

        setResult(response);
        setAnswer(stepType, payload);

        // A step that was already completed is not a failure. The customer may have
        // submitted it on another tab, or the button was double-tapped before the guard
        // was in place. Either way the customer's intent was clear and the server has
        // already accepted the payload, so the journey moves on.
        if (response.alreadyCompleted === true || response.passed) {
          markStepCompleted(stepType);

          if (response.nextStep !== null) {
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

        // The step was already completed and the server says so as an ERROR code. The
        // customer should move on, not see a failure. The server tells us this with
        // {@code alreadyCompleted}; a bare error code means it genuinely failed.
        if (apiError.is('STEP_ALREADY_COMPLETED')) {
          markStepCompleted(stepType);
        }

        setError(apiError);
        return null;
      } finally {
        inFlight.current = false;
        setIsSubmitting(false);
      }
    },
    [stepType, setAnswer, markStepCompleted, setCurrentStep],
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
        : translateErrorCode(error.code, locale, error.message),
    nextStepHint: result?.nextStepHint,
    submit,
    nextStep: result?.nextStep ?? null,
  };
}
