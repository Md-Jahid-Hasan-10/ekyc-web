import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useCaptureStore } from '@/stores/captureStore';
import { useFlowStore } from '@/stores/flowStore';
import { StepShell } from '../StepShell';

/**
 * The {@code ID_VERIFICATION} step.
 *
 * <p><strong>Why the capture is not uploaded from here.</strong> The camera capture and
 * the quality gate are task 8.16's {@code useCaptureQuality} and this step's sibling. This
 * component renders what the capture produced; it does not own the camera.
 *
 * <p><strong>Why the OCR correction keeps the original.</strong> The original value is
 * what the document said, and it is a regulatory record. The correction is what the
 * customer says it said. They are different facts, and the difference is what an auditor
 * asks about — so the original is never overwritten. See {@code flowStore}.
 */
export function DocumentStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: {
  index: number;
  total: number;
  onPassed: () => void;
  onBack?: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const { submit, isSubmitting, errorMessage } = useStep('ID_VERIFICATION');

  const image = useCaptureStore((state) => state.image);
  const quality = useCaptureStore((state) => state.quality);
  const metadata = useCaptureStore((state) => state.metadata);

  const ocrFields = useFlowStore((state) => state.ocrFields);

  const [corrections, setCorrections] = useState<Record<string, string>>({});


  const qualityReason =
    quality?.reason === 'BLURRY'
      ? t('flow.document.blurry')
      : quality?.reason === 'GLARE'
        ? t('flow.document.glare')
        : quality?.reason === 'POOR_EXPOSURE'
          ? t('flow.document.poorExposure')
          : null;

  const submitDocument = async () => {
    const response = await submit({
      captureMeta: metadata ?? null,
      corrections,
    });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  if (image === null) {
    return (
      <StepShell stepType="ID_VERIFICATION" index={index} total={total}>
        <p>{t('flow.document.noDocument')}</p>
      </StepShell>
    );
  }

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
