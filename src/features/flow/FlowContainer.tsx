import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSession } from '@/hooks/useSession';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useTranslation } from '@/i18n';
import { isConnectionError } from '@/api/connectionError';
import { ResumePanel } from './ResumePanel';
import { stepComponentFor } from './stepRegistry';
import { SubmitStep } from './SubmitStep';
import { postStatusToParent, type FlowStatus } from './parentMessaging';

/**
 * The flow container.
 *
 * <p><strong>Why the step list is the server's.</strong> The tenant configures which
 * steps their customers go through and in what order, and the server's step registry
 * enforces the order. The client renders whatever the server says is next. A hardcoded
 * list here would be a second, competing definition of the journey — and because the
 * client renders it, the CLIENT's would be the one the customer actually sees.
 *
 * <p><strong>Why there is a dispatch table and not a switch.</strong> A table maps a step
 * type to a component, and the lookup is a single expression. A switch is the same thing
 * written longhand, and it grows a branch per step. See {@code stepRegistry}.
 */
export function FlowContainer() {
  const { t } = useTranslation();
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const { session, isLoading, error, refresh, needsResume } = useSession(sessionId);

  const steps = useFlowStore((state) => state.steps);
  const currentStepIndex = useFlowStore((state) => state.currentStepIndex);
  const setCurrentStepIndex = useFlowStore((state) => state.setCurrentStepIndex);
  const clearSession = useSessionStore((state) => state.clear);
  const frameAncestors = useSessionStore((state) => state.frameAncestors);

  /**
   * The step the server says is next.
   *
   * <p><strong>WHY THIS IS NOT {@code session?.nextStep ?? steps[currentStepIndex]}.</strong>
   * The nullish-coalescing operator treats the server's {@code null} next step the same
   * as "the server has not answered yet" — but they mean opposite things. A null next
   * step is the server saying <em>the journey is finished</em>; the local index is only a
   * fallback for a session whose state has not loaded yet. With {@code ??}, a customer
   * who finished every step fell back to the stale local list and was shown the last
   * step again, forever — the submit screen never appeared and the customer could not
   * submit at all.
   *
   * <p>So the server's word is read literally: if the server has loaded, its next step
   * IS the answer, and a null one means there is no next step. Only before the server has
   * answered does the local index stand in, so that a session whose state has not loaded
   * renders something rather than nothing.
   */
  const activeStep =
    session === null
      ? (steps[currentStepIndex] ?? null)
      : session.nextStep;

  const onPassed = useCallback(() => {
    void refresh();
  }, [refresh]);

  /**
   * The customer has submitted. The session is refetched so the screen becomes the
   * confirmation.
   *
   * <p><strong>WHY THE SESSION IS REFETCHED RATHER THAN SWAPPED LOCALLY.</strong> The
   * server's status is the authority on whether the application exists. The client could
   * set a local flag, but then the flag would be a second source of truth about a fact
   * only the server has — and a reload would lose it, showing the review screen again to
   * a customer who has already submitted. The refetch asks the server what happened.
   */
  const onSubmitted = useCallback(() => {
    void refresh();
  }, [refresh]);

  /**
   * The last status posted to the parent.
   *
   * <p><strong>WHY THE REPORT IS NOT POSTED FROM THE RENDER.</strong> A render is not a
   * side effect, and React may render without committing. The report is posted from an
   * effect, and this ref records what was already posted so that a re-render with the
   * same step does not post a second time — the bank should get one message per step,
   * not one per render.
   */
  const lastPosted = useRef<string | null>(null);

  /**
   * The status of the journey, as the parent is told about it.
   *
   * <p>Three shapes, and nothing else: which step the customer is on, that the journey
   * is done, or that it failed. The payload never carries the customer's reference,
   * their phone, or their document — see {@code parentMessaging}.
   *
   * <p><strong>WHY "DONE" IS READ FROM THE SESSION AND NOT FROM A MISSING STEP.</strong> A
   * missing step looks the same before the session loads and after the last step passes.
   * Deriving "the journey is complete" from that would tell the bank the customer
   * finished before they had started. The session's own status is the authority — it is
   * the server's word on where the customer is — and while the session is still loading
   * there is no status to report, so none is.
   *
   * <p><strong>WHY THE SUBMITTED STATUS IS THE CONTRACT'S {@code PENDING_MAKER}.</strong> A
   * submitted application is one waiting for a maker to review it. That is the contract's
   * name for it, and the client uses the contract's names rather than inventing a
   * friendlier one — a name that is not in the enum is a name the server will never send
   * and the check will never pass.
   */
  const status: FlowStatus | null = useMemo(() => {
    if (session === null) {
      return null;
    }

    if (session.status === 'PENDING_MAKER' || session.status === 'PENDING_CHECKER') {
      return { type: 'completed' };
    }

    if (session.status === 'FAILED') {
      return {
        type: 'failed',
        stepType: session.failedAtStep ?? 'UNKNOWN',
      };
    }

    if (activeStep === null) {
      return null;
    }

    return { type: 'step', stepType: activeStep.type, index: activeStep.index };
  }, [session, activeStep]);

  useEffect(() => {
    if (status === null) {
      return;
    }

    // The key is what the bank would act on. For a step, that is the step itself; for
    // the end of the journey, it is the end. A repeated key means the bank has already
    // been told, so the message is not repeated.
    const key =
      status.type === 'step' ? `step:${status.stepType}:${status.index}` : status.type;

    if (lastPosted.current === key) {
      return;
    }
    lastPosted.current = key;

    postStatusToParent(status, frameAncestors);
  }, [status, frameAncestors]);

  /**
   * Goes back to the previous step.
   *
   * <p>Only ever moves BACKWARDS, to a step the customer has not completed. A completed
   * step cannot be revisited — the server has recorded it, and resubmitting it is a
   * replay that the server refuses.
   */
  const onBack = useCallback(() => {
    const previous = steps[currentStepIndex - 1];
    if (previous !== undefined && !previous.completed) {
      setCurrentStepIndex(currentStepIndex - 1);
    }
  }, [steps, currentStepIndex, setCurrentStepIndex]);

  /**
   * Abandons the journey.
   *
   * <p>The session is NOT deleted — the server keeps it so the customer can resume. The
   * client just stops presenting it, and the customer can come back through their resume
   * link or OTP.
   */
  const onCancel = useCallback(() => {
    clearSession();
    navigate('/');
  }, [clearSession, navigate]);

  useEffect(() => {
    document.title = t('flow.title');
  }, [t]);

  if (isLoading && session === null) {
    return (
      <p className="text-ink-600" role="status" aria-live="polite">
        {t('app.loading')}
      </p>
    );
  }

  // The session is gone. The customer resumes — they are NOT sent to a login page they
  // have no credentials for. That dead end is a failed customer.
  if (needsResume) {
    return <ResumePanel onResumed={() => void refresh()} />;
  }

  /*
    THE FAILED LOAD.

    <p><strong>WHY THE CONNECTION CASE IS ITS OWN STATE.</strong> A network failure and a
    server refusal need different things from the customer. A network failure needs them
    to check their connection; a server refusal needs them to try again. Showing "something
    went wrong" for both leaves the customer guessing, and a customer who does not know
    whether to check their network or to wait will simply reload — which, on a mobile
    connection, is usually what they do anyway. So the two are told apart here, and the
    connection case says what to do.
  */
  if (error !== null && session === null) {
    const connectionLost = isConnectionError(error);

    return (
      <div className="mx-auto w-full max-w-lg">
        <div className="notice notice--danger" role="alert" aria-live="assertive">
          <div className="flex-1">
            <p className="notice__title">
              {connectionLost ? t('common.networkError') : t('common.error')}
            </p>
            <p className="notice__body">
              {connectionLost ? t('common.networkError') : t('common.unknownError')}
            </p>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm shrink-0"
            onClick={() => void refresh()}
          >
            {t('app.retry')}
          </button>
        </div>
      </div>
    );
  }

  /**
   * Whether the journey has been submitted.
   *
   * <p><strong>WHY "NO NEXT STEP" IS NOT "SUBMITTED".</strong> The server names no next
   * step in two situations: the customer has finished every step and may now submit, or
   * the customer has already submitted. Telling a customer who has merely finished
   * "your application has been submitted" would be a lie — nothing was submitted, and the
   * bank has no application to review. The session's status tells the two apart.
   */
  const isSubmitted =
    session?.status === 'PENDING_MAKER' || session?.status === 'PENDING_CHECKER';

  if (activeStep === null) {
    // Already submitted — the confirmation. Nothing more to do, and no button that
    // could submit a second time.
    if (isSubmitted) {
      return (
        <div className="mx-auto w-full max-w-lg">
          <div className="notice notice--success" role="status" aria-live="polite">
            <div>
              <p className="notice__title">{t('flow.submit.success')}</p>
            </div>
          </div>
        </div>
      );
    }

    // Every step is done and the customer may submit. This is the review screen.
    return <SubmitStep onSubmitted={onSubmitted} onCancel={onCancel} />;
  }

  const index = activeStep.index;
  const total = steps.length;

  // The registry decides which component draws the step. A step type the client does
  // not know resolves to a named fallback rather than to a blank screen — see
  // stepRegistry.
  const Step = stepComponentFor(activeStep.type);

  return (
    <Step
      stepType={activeStep.type}
      index={index}
      total={total}
      onPassed={onPassed}
      onBack={onBack}
      onCancel={onCancel}
    />
  );
}

export default FlowContainer;
