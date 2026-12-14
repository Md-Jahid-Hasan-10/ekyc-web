import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSession } from '@/hooks/useSession';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useTranslation } from '@/i18n';
import { isConnectionError } from '@/api/connectionError';
import { ResumePhoneStep } from './ResumeSteps';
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
  const viewingIndex = useFlowStore((state) => state.viewingIndex);
  const setViewingIndex = useFlowStore((state) => state.setViewingIndex);
  const clearSession = useSessionStore((state) => state.clear);
  const frameAncestors = useSessionStore((state) => state.frameAncestors);

  /**
   * The step the customer is LOOKING AT.
   *
   * <p><strong>WHY THIS IS THE POINTER AND NOT THE SERVER'S NEXT STEP.</strong> The
   * server's next step says where the customer IS in the journey. The pointer says what
   * is ON SCREEN. They are the same thing only until the customer presses Back — and
   * then they are not. Reading the server's next step here made the Back button inert:
   * the customer went back, the pointer moved, and the very next render put them
   * straight back on the server's step. The button did nothing, and it did nothing
   * SILENTLY.
   *
   * <p><strong>AND WHY THE SERVER'S "NO NEXT STEP" STILL WINS.</strong> The server names
   * no next step in one situation that is not a matter of opinion: the customer has
   * finished every step, or has submitted. That is the end of the journey, and it must
   * not be overridden by a pointer — otherwise a customer who completed everything would
   * be shown the last step again, forever, and could never reach the submit screen.
   * That was a real defect once, and the fix was the nullish-coalescing operator.
   *
   * <p>So the two are reconciled: the server decides WHETHER there is a step, and the
   * pointer decides WHICH one. When the server has named a step, the pointer chooses
   * within the journey; when the server has named none, the journey is over.
   */
  const activeStep =
    session !== null && session.nextStep === null
      ? null
      : (steps[viewingIndex] ?? null);

  /**
   * Whether there is a previous step to go back to.
   *
   * <p><strong>WHY THE BUTTON IS ABSENT AT THE FIRST STEP AND NOT DISABLED.</strong> A
   * button that is shown must work. A disabled Back button on the first step is a
   * promise the app cannot keep, and a customer who presses it gets nothing — no
   * movement, no message. So the button is not rendered at all when there is nowhere to
   * go back to.
   */
  const canGoBack = viewingIndex > 0;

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

    if (
      session.status === 'PENDING_MAKER' ||
      session.status === 'PENDING_CHECKER' ||
      session.status === 'ACCEPTED' ||
      session.status === 'REJECTED'
    ) {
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
   * <p><strong>WHY THE COMPLETED-STEP GUARD IS GONE.</strong> The guard said "do not go
   * back to a step the customer has completed", and it was the reason the Back button
   * did nothing. The phone step IS completed — the customer verified their phone — so
   * from the very first step after the phone, Back was refused, and the button was a
   * decoration. The server now accepts a revisit: the OTP steps are re-verified against
   * the code, and a form step's answer is overwritten. So there is no reason left to
   * refuse, and the button either works or is not shown.
   *
   * <p>The step is REMOUNTED when the pointer moves, because the registry renders a
   * different component per step type. So the phone page comes back showing its
   * send-code screen, and a form comes back with its saved answer prefilled.
   */
  const onBack = useCallback(() => {
    if (viewingIndex <= 0) {
      return;
    }
    setViewingIndex(viewingIndex - 1);
  }, [viewingIndex, setViewingIndex]);

  /**
   * Abandons the journey.
   *
   * <p>The session is NOT deleted — the server keeps it so the customer can resume. The
   * client just stops presenting it, and the customer can come back through their resume
   * link or OTP.
   *
   * <p><strong>WHY THE CUSTOMER GOES TO THE RESUME PAGE AND NOT TO THE ROOT.</strong>
   * The root sends an unauthenticated visitor to the staff login page, and a customer
   * has no credentials for that page — so sending them there turned "cancel" into a
   * dead end. The resume page is the customer's own way back in: their phone number,
   * their code, and their journey continues where they left it.
   */
  const onCancel = useCallback(() => {
    clearSession();
    navigate('/resume');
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
  //
  // <p><strong>WHY IT IS THE PHONE SCREEN AND NOT THE WHOLE PANEL.</strong> The resume
  // path is two screens — the number, then the code — and the code is asked for on
  // {@code /resume/verify}. So the expired-session case sends the customer to the same
  // first screen the resume page shows, and the second screen is reached the same way
  // from both: by the route. The customer who was mid-journey and the customer who
  // cancelled are on the same path, and they see the same screens.
  if (needsResume) {
    return (
      <section className="mx-auto flex w-full max-w-lg flex-col gap-5">
        <ResumePhoneStep
          onCodeSent={() => {
            navigate('/resume/verify');
          }}
        />
      </section>
    );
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
   *
   * <p><strong>AND EVERY DECIDED STATE COUNTS, NOT JUST THE TWO PENDING ONES.</strong> A
   * session that has been accepted or rejected has also been submitted, and the customer
   * coming back to it must see the thank-you with the current status — not the review
   * screen with a Submit button on it. A Submit button on a decided application is a
   * button that leads to a refusal, and a customer who presses it is told their
   * application failed when it did not.
   *
   * <p>The set is the session table's own vocabulary: everything that is not
   * {@code IN_PROGRESS}, {@code FAILED} or {@code ABANDONED} is an application the bank
   * holds. {@code FAILED} and {@code ABANDONED} are NOT submitted — nothing was submitted,
   * so there is no application to thank them for.
   */
  const SUBMITTED_SESSION_STATUSES = ['PENDING_MAKER', 'PENDING_CHECKER', 'ACCEPTED', 'REJECTED'];
  const isSubmitted =
    session !== null && SUBMITTED_SESSION_STATUSES.includes(session.status);

  if (activeStep === null) {
    // Already submitted — the confirmation. Nothing more to do, and no button that
    // could submit a second time.
    //
    // THE STATUS IS NOT SHOWN, AND THAT IS THE POINT.
    //
    // This used to read "Thank you. The bank will contact you. Its status is
    // PENDING_MAKER." The status is the bank's INTERNAL workflow — who is looking at the
    // application, and which of the bank's own staff still have it. The customer asked to
    // open a bank account, not to watch the bank's queue. Telling them "it is waiting
    // for the maker" teaches them the bank's internal vocabulary, hands them a term they
    // will quote back at a branch counter, and makes the bank's own staffing an
    // observable part of the customer's experience.
    //
    // The thank-you answers the only question the customer actually has: did this work,
    // and what happens now. "The bank will contact you" is the answer, and it is true
    // whether the bank is at the maker stage, the checker stage, or has already decided.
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
    <>
      {/*
        THE LOAD ERROR, WHEN THE SESSION IS STILL THERE.

        <p><strong>WHY THIS CASE IS NOT THE FAILED-LOAD CASE ABOVE.</strong> The
        failed-load case is when the session could not be read AT ALL — there is nothing
        to show but the error. This case is different: the session WAS read, the
        customer's journey is on screen, and a LATER call failed — a refresh that could
        not reach the server, a step submission the server refused. Showing nothing
        would leave the customer pressing a button that appears to do nothing, which is
        the silent failure this app must not have.

        <p>So the error is shown ABOVE the step, non-blocking: the customer keeps their
        place in the journey and is told what went wrong.
      */}
      {error !== null && session !== null ? (
        <div className="mx-auto w-full max-w-lg">
          <div className="notice notice--danger" role="alert" aria-live="assertive">
            <div className="flex-1">
              <p className="notice__title">{t('common.error')}</p>
              <p className="notice__body">{t('common.unknownError')}</p>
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
      ) : null}

      <Step
        stepType={activeStep.type}
        index={index}
        total={total}
        onPassed={onPassed}
        onBack={canGoBack ? onBack : undefined}
        onCancel={onCancel}
      />
    </>
  );
}

export default FlowContainer;
