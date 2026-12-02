import { useCallback, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSession } from '@/hooks/useSession';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useTranslation } from '@/i18n';
import { ResumePanel } from './ResumePanel';
import { PhoneOtpStep } from './steps/PhoneOtpStep';
import { DocumentStep } from './steps/DocumentStep';
import { LivenessStep } from './steps/LivenessStep';
import { FaceMatchStep } from './steps/FaceMatchStep';
import { QuestionnaireStep } from './steps/QuestionnaireStep';
import { EmailOtpStep } from './steps/EmailOtpStep';
import { BranchStep } from './steps/BranchStep';
import { UnsupportedStep } from './steps/UnsupportedStep';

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
 * written longhand, and it grows a branch per step.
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

  switch (activeStep.type) {
    case 'PHONE_OTP':
      return <PhoneOtpStep index={index} total={total} onPassed={onPassed} onBack={onBack} onCancel={onCancel} />;
    case 'ID_VERIFICATION':
      return <DocumentStep index={index} total={total} onPassed={onPassed} onBack={onBack} onCancel={onCancel} />;
    case 'LIVENESS':
      return <LivenessStep index={index} total={total} onPassed={onPassed} onBack={onBack} onCancel={onCancel} />;
    case 'FACE_MATCH':
      return <FaceMatchStep index={index} total={total} onPassed={onPassed} onBack={onBack} onCancel={onCancel} />;
    case 'QUESTIONNAIRE':
      return <QuestionnaireStep index={index} total={total} onPassed={onPassed} onBack={onBack} onCancel={onCancel} />;
    case 'EMAIL_OTP':
      return <EmailOtpStep index={index} total={total} onPassed={onPassed} onBack={onBack} onCancel={onCancel} />;
    case 'BRANCH_DETAILS':
      return <BranchStep index={index} total={total} onPassed={onPassed} onBack={onBack} onCancel={onCancel} />;
    case 'PROOF_OF_ADDRESS':
    case 'E_SIGNATURE':
      // Stubs in V1. The server has them in its enum and a tenant may enable them, but
      // V1 does not implement them — so the customer is told, rather than shown a blank
      // screen or a progress indicator that silently skips a step.
      return <UnsupportedStep stepType={activeStep.type} index={index} total={total} />;
    default:
      // A step the client does not know about at all. It is named, not blank — the
      // customer sees what the server asked for rather than an empty screen.
      return (
        <section className="step">
          <p className="step__progress">
            {t('common.step')} {index + 1} {t('common.of')} {total}
          </p>
          <h2 className="step__title">{t(`flow.steps.${activeStep.type}`)}</h2>
          <p>{t('app.loading')}</p>
        </section>
      );
  }
}

export default FlowContainer;
