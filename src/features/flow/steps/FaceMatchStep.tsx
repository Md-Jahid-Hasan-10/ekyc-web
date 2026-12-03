import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useCaptureStore } from '@/stores/captureStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';

/**
 * The {@code FACE_MATCH} step.
 *
 * <p><strong>Why the client posts a capture id and not an image.</strong> The live frame
 * is captured, uploaded once, and referred to by id from here on. Posting the image
 * again would send the customer's biometric data across the wire twice for no reason.
 */
export function FaceMatchStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t } = useTranslation();
  const { submit, isSubmitting, error, errorMessage } = useStep('FACE_MATCH');

  const metadata = useCaptureStore((state) => state.metadata);

  const [captureId, setCaptureId] = useState<string | null>(null);
  const [livenessId, setLivenessId] = useState<string | null>(null);


  const submitMatch = async () => {
    const response = await submit({
      captureId,
      livenessId,
      captureMeta: metadata ?? null,
    });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  return (
    <StepShell
      stepType="FACE_MATCH"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('app.submit')}
      busy={isSubmitting}
      onSubmit={() => void submitMatch()}
    >
      <p>{t('flow.face.description')}</p>

      {/*
        The face-match failure is the one error the customer must not be told about
        directly. MASTER.md 10.8: a customer told "your face did not match" is a
        customer-service incident and a potential discrimination complaint. So the
        message says the verification could not be completed and that the bank will be
        in touch. The reason code stays internal — it is matched here on the CODE, not
        on the translated message, so changing the wording can never silently break
        which error this branch handles.
      */}
      {error?.is('FACE_MISMATCH') === true ? (
        <p className="field__note">{t('flow.face.notMatched')}</p>
      ) : null}

      <div className="field">
        <label htmlFor="captureId">{t('flow.face.title')}</label>
        <input
          id="captureId"
          type="text"
          value={captureId ?? ''}
          onChange={(event) => setCaptureId(event.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="livenessId">{t('flow.face.livenessPrompt')}</label>
        <input
          id="livenessId"
          type="text"
          value={livenessId ?? ''}
          onChange={(event) => setLivenessId(event.target.value)}
        />
      </div>
    </StepShell>
  );
}
