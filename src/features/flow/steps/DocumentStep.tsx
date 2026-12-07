import { useState } from 'react';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useCaptureStore } from '@/stores/captureStore';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { DocumentCaptureStep } from './DocumentCaptureStep';
import { qualityReasonMessage } from './qualityReasonMessage';

/**
 * The {@code ID_VERIFICATION} step — the capture and the field review.
 *
 * <p><strong>Why this step has two halves.</strong> Task 8.17 names a
 * {@code DocumentCaptureStep} — "ID capture, upload, OCR, and the field review" — and
 * task 8.18 names the field review as its own piece of work. So the step type
 * {@code ID_VERIFICATION} covers both: the customer photographs their document, and then
 * checks what the OCR read. The two halves are separate components, because they are
 * separate jobs with separate failure modes — one is about getting a good photo, the
 * other is about getting the customer to correct a field — and a customer must never be
 * asked to correct a field before they have a photo.
 *
 * <p><strong>Why the capture half decides which half is shown.</strong> The capture
 * store holds the image. While it is empty, the customer has no photo and the review
 * screen would show them an empty form — so the capture half is shown. Once there is an
 * image, the review half is shown. That is a fact about the customer, not about the
 * step, so it is read from the store rather than from a local flag that could drift.
 *
 * <p><strong>Why the OCR correction keeps the original.</strong> The original value is
 * what the document said, and it is a regulatory record. The correction is what the
 * customer says it said. They are different facts, and the difference is what an auditor
 * asks about — so the original is never overwritten. See {@code flowStore}.
 */
export function DocumentStep(props: StepComponentProps) {
  const image = useCaptureStore((state) => state.image);

  if (image === null) {
    return <DocumentCaptureStep {...props} />;
  }

  return <DocumentReviewStep {...props} />;
}

/**
 * The review half — what the OCR read, and what the customer says it said.
 */
function DocumentReviewStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t } = useTranslation();
  const { submit, isSubmitting, errorMessage } = useStep('ID_VERIFICATION');

  const quality = useCaptureStore((state) => state.quality);
  const metadata = useCaptureStore((state) => state.metadata);

  const ocrFields = useFlowStore((state) => state.ocrFields);

  const [corrections, setCorrections] = useState<Record<string, string>>({});

  const qualityReason = qualityReasonMessage(quality?.reason, t);

  const submitDocument = async () => {
    const response = await submit({
      captureMeta: metadata ?? null,
      corrections,
    });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  if (quality !== null && !quality.passed) {
    return (
      <StepShell
        stepType="ID_VERIFICATION"
        index={index}
        total={total}
        error={qualityReason ?? t('flow.document.qualityFailed')}
      >
        <p>{t('flow.document.qualityFailed')}</p>
      </StepShell>
    );
  }

  return (
    <StepShell
      stepType="ID_VERIFICATION"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.document.usePhoto')}
      busy={isSubmitting}
      onSubmit={() => void submitDocument()}
      footer={
        <button type="button" className="step__link">
          {t('flow.document.retake')}
        </button>
      }
    >
      <p>{t('flow.document.uploadTitle')}</p>
      <p>{t('flow.document.uploadDescription')}</p>

      {ocrFields.length > 0 ? (
        <>
          <h3>{t('flow.document.reviewTitle')}</h3>
          {ocrFields.map((field) => (
            <div className="field" key={field.field}>
              <label htmlFor={`ocr-${field.field}`}>{field.field}</label>
              <input
                id={`ocr-${field.field}`}
                type="text"
                defaultValue={corrections[field.field] ?? field.ocrValue}
                onChange={(event) =>
                  setCorrections((current) => ({
                    ...current,
                    [field.field]: event.target.value,
                  }))
                }
              />
              {/*
                The correction is a SEPARATE value from the OCR's original. The original
                is a regulatory record and is never overwritten — see flowStore. The
                button label says so, because a customer who "corrected" a field and
                then saw the original still displayed would reasonably think the
                correction was lost.
              */}
              <p className="field__note">
                {t('flow.document.correctField')}: {field.ocrValue}
              </p>
              {field.correctedValue !== null ? (
                <p className="field__note">{t('flow.document.correctedNotice')}</p>
              ) : null}
            </div>
          ))}
        </>
      ) : null}
    </StepShell>
  );
}
