import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from '@/i18n';
import { submitApplication } from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import { translateErrorCode } from '@/i18n/errorMessages';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';
import { groupByPlace, readBranches } from '@/features/flow/branchSelection';
import type { FlowStep } from '@/stores/flowStore';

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
  const answers = useFlowStore((state) => state.answers);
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

  /**
   * The branch the customer chose, as it should be read back to them.
   *
   * <p><strong>WHY THE BRANCH IS SHOWN HERE AT ALL.</strong> The review shows the steps
   * the customer completed and not their answers, because a questionnaire's worth of
   * radio buttons is a wall of text on a phone. The branch is the one exception: it is
   * the one answer the customer chose by NAMING something, and it decides where their
   * application is filed — so a customer who cannot see which branch they picked cannot
   * tell whether they picked the right one before they submit.
   *
   * <p><strong>AND IT IS READ BACK AS A NAME, NOT AS AN ID.</strong> The answer holds
   * the branch's id and the codes of the place it is in. An id is the bank's own
   * identifier and means nothing to the customer; the name, the district and the thana
   * are what they saw on their own screen, so those are what they are shown.
   *
   * <p><strong>AND IT IS READ FROM THE STEP'S OWN BRANCH LIST.</strong> The list the
   * step was rendered from is the bank's own list of branches — the same list the
   * customer chose out of — so the name is read from the same place the answer came
   * from, and no second request is made on a screen the customer is trying to finish.
   */
  const chosenBranch = useMemo(() => {
    const answer = answers['BRANCH_DETAILS'];
    if (answer === undefined) {
      return null;
    }

    const branchId = answer['branchId'];
    if (typeof branchId !== 'string' || branchId === '') {
      return null;
    }

    const step = steps.find((entry) => entry.type === 'BRANCH_DETAILS');
    const branches = readBranches(step?.config);

    const branch = branches.find((entry) => entry.id === branchId);
    if (branch === undefined) {
      // THE BRANCH IS NOT IN THE LIST THE STEP WAS RENDERED FROM. The bank closed it,
      // or the list changed under the customer. Nothing is shown rather than something
      // wrong — the branch step itself is where a closed branch is reported.
      return null;
    }

    const districtCode = answer['districtCode'];
    const thanaCode = answer['thanaCode'];

    return {
      name: branch.name,
      district:
        typeof districtCode === 'string' && districtCode !== ''
          ? districtNameOf(steps, districtCode)
          : branch.district ?? null,
      thana:
        typeof thanaCode === 'string' && thanaCode !== ''
          ? thanaNameOf(steps, thanaCode)
          : branch.thana ?? null,
    };
  }, [answers, steps]);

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

        {/*
          THE BRANCH, AS THE CUSTOMER CHOSE IT.

          <p><strong>IT IS THE ONE ANSWER THAT IS SHOWN.</strong> The steps are a list of
          what was done; the branch is where the application is filed, and the customer
          chose it by name. So it is read back by name, with the place it is in — the
          same three things they saw on the branch step.
        */}
        {chosenBranch !== null ? (
          <div className="rounded-xl border border-ink-200 bg-white px-4 py-3 text-sm text-ink-800">
            <p className="font-semibold text-ink-900">{t('flow.branch.branch')}</p>
            <p>{chosenBranch.name}</p>
            {chosenBranch.district !== null ? (
              <p className="text-ink-600">
                {t('flow.branch.district')}: {chosenBranch.district}
              </p>
            ) : null}
            {chosenBranch.thana !== null ? (
              <p className="text-ink-600">
                {t('flow.branch.thana')}: {chosenBranch.thana}
              </p>
            ) : null}
          </div>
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

/**
 * The name of the district with a given code.
 *
 * <p><strong>WHY IT IS READ OUT OF THE STEP'S OWN BRANCH LIST.</strong> The codes in the
 * answer are the bank's codes, and the names that go with them are in the step's
 * configuration — the same configuration the district dropdown was rendered from. So
 * the name is looked up where it already is, rather than fetched again.
 *
 * @param steps the customer's steps
 * @param code the district's code
 * @returns the district's name, or null when the code names no district in the list
 */
function districtNameOf(steps: FlowStep[], code: string): string | null {
  const step = steps.find((entry) => entry.type === 'BRANCH_DETAILS');
  const districts = groupByPlace(readBranches(step?.config));
  return districts.find((entry) => entry.code === code)?.name ?? null;
}

/**
 * The name of the thana with a given code.
 *
 * @param steps the customer's steps
 * @param code the thana's code
 * @returns the thana's name, or null when the code names no thana in the list
 */
function thanaNameOf(steps: FlowStep[], code: string): string | null {
  const step = steps.find((entry) => entry.type === 'BRANCH_DETAILS');
  const districts = groupByPlace(readBranches(step?.config));
  for (const district of districts) {
    const thana = district.thanas.find((entry) => entry.code === code);
    if (thana !== undefined) {
      return thana.name;
    }
  }
  return null;
}
