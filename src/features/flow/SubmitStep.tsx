import { useCallback, useRef, useState } from 'react';
import { useTranslation } from '@/i18n';
import { submitApplication } from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import { translateErrorCode } from '@/i18n/errorMessages';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';

/**
 * The submit step — the review and the submission.
 *
 * <p><strong>WHY THIS IS NOT IN THE STEP REGISTRY.</strong> The registry is keyed on the
 * server's step types, and the server has no {@code SUBMIT} step type — the contract's
 * {@code StepType} enum has none, and the submission is its own endpoint
 * ({@code POST /verify/v1/submit}), not a step submission. So this screen is not a step
 * and must not pretend to be one: putting it in the registry would mean the client
 * invented a step type the server has never heard of, and a tenant who enabled a step
 * list would get a screen the server cannot verify.
 *
 * <p>Instead, the server says there is no next step. That IS the signal that the
 * customer has finished the journey and may now submit.
 *
 * <p><strong>WHY THE REVIEW SHOWS THE STEPS AND NOT THE ANSWERS.</strong> The customer
 * is being asked to confirm that the journey is complete, and the list of steps they
 * completed is the thing they can actually judge — "I verified my phone, I photographed
 * my ID, I picked a branch" is something they recognise. Their answers are a
 * questionnaire's worth of radio buttons and a document's worth of OCR fields, and
 * showing them back would be a wall of text on a phone screen, with the risk that the
 * customer sees something they did not expect and has to read it all before they can
 * find the submit button.
 *
 * <p><strong>WHY THE SUBMIT CANNOT HAPPEN TWICE.</strong> A double-tap on a slow
 * connection would send two submissions. The server would refuse the second — the
 * journey is already submitted — but the customer would see an error on a screen they
 * had already completed. The guard is a ref, not the state, because state updates are
 * asynchronous: two taps in the same tick would both read the old value.
 */
export interface SubmitStepProps {
  /** Called when the submission succeeds. */
  onSubmitted: () => void;
  /** Called when the customer abandons the journey. */
  onCancel?: () => void;
}

/**
 * The submit step — the review and the submission.
 */
export function SubmitStep({ onSubmitted, onCancel }: SubmitStepProps) {
  const { t, locale } = useTranslation();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const steps = useFlowStore((state) => state.steps);
  const customerReference = useSessionStore((state) => state.customerReference);

  /**
   * Whether a submission is already in flight.
   *
   * <p><strong>Why a ref and not the state.</strong> State updates are asynchronous — the
   * state does not change until the next render — so two taps in the same tick would
   * both read {@code false} and both proceed. A ref is updated synchronously, so the
   * second tap sees it immediately. This is the difference between one submission and
   * two.
   */
  const inFlight = useRef(false);

  /**
   * Whether a submission has already SUCCEEDED.
   *
   * <p><strong>WHY THIS IS SEPARATE FROM {@code inFlight}.</strong> The in-flight guard
   * stops a second tap while the first request is out. It is cleared when the request
   * finishes — including when it finished successfully. So without this second flag, a
   * customer who taps the button again a second later sends a SECOND submission of an
   * application that already exists. The server refuses it, and the customer is shown
   * an error on a screen they had already completed, which reads as a failure of
   * something that in fact succeeded.
   *
   * <p>This flag is never cleared. Once the application is submitted, this screen has
   * nothing left to do, and the container swaps it for the confirmation.
   */
  const hasSubmitted = useRef(false);

  /**
   * The steps the customer has completed.
   *
   * <p>The order is the server's — the step list arrives in journey order, and the
   * completed flag says which of them are done. The review therefore reads top to bottom
   * in the order the customer actually did them.
   */
  const completedSteps = steps.filter((step) => step.completed);

  const submit = useCallback(async () => {
    // Two guards, and they answer two different questions. "Is a request out?" stops
    // the double-tap. "Has one already succeeded?" stops a second submission of an
    // application that already exists.
    if (inFlight.current || hasSubmitted.current) {
      return;
    }
    inFlight.current = true;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await submitApplication();
      hasSubmitted.current = true;
      onSubmitted();
    } catch (caught) {
      const apiError =
        caught instanceof ApiError
          ? caught
          : new ApiError('client.unknown_error', 'the submission failed', {}, '', null);

      setErrorMessage(translateErrorCode(apiError.code, locale, apiError.message));
    } finally {
      inFlight.current = false;
      setIsSubmitting(false);
    }
  }, [locale, onSubmitted]);

  return (
    <section className="mx-auto flex w-full max-w-lg flex-col gap-5" aria-labelledby="step-submit-title">
      <h2 className="text-xl font-bold text-ink-900" id="step-submit-title">
        {t('flow.submit.title')}
      </h2>

      {/*
        The error area is ALWAYS rendered, even when there is no error — a live region
        that is inserted into the DOM at the moment the error appears is often NOT
        announced by a screen reader.
      */}
      <p className="min-h-5 text-sm text-danger-700" role="alert" aria-live="assertive">
        {errorMessage ?? ''}
      </p>

      <div className="flex flex-col gap-4">
        <p className="text-ink-700">{t('flow.submit.description')}</p>

        {/*
          The customer's reference. It is the one thing about them that the app is
          allowed to show them — it is theirs, it is not sensitive, and it lets them
          quote it to the bank.
        */}
        {customerReference !== null ? (
          <p className="rounded-xl bg-ink-100 px-4 py-3 text-sm text-ink-700">
            <span className="font-semibold text-ink-900">{t('common.reference')}:</span>{' '}
            <span className="font-mono">{customerReference}</span>
          </p>
        ) : null}

        {completedSteps.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {completedSteps.map((step) => (
              <li
                key={step.type}
                className="flex items-center gap-3 rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm text-ink-800"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-100 text-xs font-bold text-success-700">
                  ✓
                </span>
                {t(`flow.steps.${step.type}`)}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <button
          type="button"
          className="btn btn--primary btn--block"
          onClick={() => void submit()}
          disabled={isSubmitting}
        >
          {isSubmitting ? t('app.loading') : t('app.submit')}
        </button>
      </div>

      {onCancel !== undefined ? (
        <button type="button" className="btn btn--ghost btn--block" onClick={onCancel}>
          {t('app.cancel')}
        </button>
      ) : null}
    </section>
  );
}

export default SubmitStep;
