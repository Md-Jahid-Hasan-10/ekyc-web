import { useCallback, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSession } from '@/hooks/useSession';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useTranslation } from '@/i18n';
import { ResumePanel } from './ResumePanel';
import { stepComponentFor } from './stepRegistry';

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

  /**
   * The step the server says is next.
   *
   * <p>When the server has not named one, the local index is used — but only as a
   * fallback. The server's word is the authority; the local index exists so that a
   * session whose state has not loaded yet renders something rather than nothing.
   */
  const activeStep =
    session?.nextStep ?? steps[currentStepIndex] ?? null;

  const onPassed = useCallback(() => {
    void refresh();
  }, [refresh]);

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
      <p role="status" aria-live="polite">
        {t('app.loading')}
      </p>
    );
  }

  // The session is gone. The customer resumes — they are NOT sent to a login page they
  // have no credentials for. That dead end is a failed customer.
  if (needsResume) {
    return <ResumePanel onResumed={() => void refresh()} />;
  }

  if (error !== null && session === null) {
    return (
      <div role="alert">
        <p>{t('common.error')}</p>
        <button type="button" onClick={() => void refresh()}>
          {t('app.retry')}
        </button>
      </div>
    );
  }

  if (activeStep === null) {
    return (
      <div>
        <p>{t('flow.submit.success')}</p>
      </div>
    );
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
