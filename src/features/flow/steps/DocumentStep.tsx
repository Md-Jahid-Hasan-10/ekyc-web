import { useCallback } from 'react';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useCaptureStore } from '@/stores/captureStore';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { DocumentCaptureStep } from './DocumentCaptureStep';
import { FieldReview } from './FieldReview';
import { qualityReasonMessage } from './qualityReasonMessage';

/**
 * The {@code ID_VERIFICATION} step — the capture and the field review.
 *
 * <p><strong>Why this step has two halves.</strong> Task 8.17 names a
 * {@code DocumentCaptureStep} — "ID capture, upload, OCR, and the field review" — and
 * task 8.18 names the field review as its own piece of work. So the step type
 * {@code ID_VERIFICATION} covers both: the customer photographs their document, the
 * server reads it, and then the customer checks what was read. The two halves are
 * separate components, because they are separate jobs with separate failure modes — one
 * is about getting a good photo, the other is about getting the customer to correct a
 * field — and a customer must never be asked to correct a field before they have a
 * photo.
 *
 * <p><strong>WHY THE ROUTING IS BY THE FIELDS AND NOT BY THE IMAGE.</strong> The review
 * screen shows the fields the server read. A customer who has a photo but no fields has
 * a document the server could not read — showing them an empty review form would be
 * showing them a form with nothing in it, and there is nothing for them to correct. So
 * the capture half is shown until there are fields to review, and the review half is
 * shown once there are. The image alone is not enough: it says the customer has a
 * picture, not that the picture was READ.
 *
 * <p><strong>WHY THE "SENT BUT READ NOTHING" CASE IS ITS OWN SCREEN.</strong> A document
 * the server could not read produces no fields, and a document that has not been sent
 * yet also produces no fields. They are different facts and the customer must be told
 * the right one: the first needs another photo, the second needs a send. So the flow
 * store carries a flag for "the document has been sent", and the routing is on the
 * flag — not on the emptiness of the field list.
 */
export function DocumentStep(props: StepComponentProps) {
  const ocrFields = useFlowStore((state) => state.ocrFields);
  const documentSubmitted = useFlowStore((state) => state.documentSubmitted);

  if (ocrFields.length === 0 && !documentSubmitted) {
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
  const clearCapture = useCaptureStore((state) => state.clearCapture);

  const ocrFields = useFlowStore((state) => state.ocrFields);
  const setOcrFields = useFlowStore((state) => state.setOcrFields);
  const discardDocument = useFlowStore((state) => state.discardDocument);

  const qualityReason = qualityReasonMessage(quality?.reason, t);

  /**
   * Throws the photo away and starts again.
   *
   * <p><strong>WHY THE RETAKE BUTTON CLEARS EVERYTHING.</strong> The customer is saying
   * "this is the wrong photo" or "the platform read this wrongly and I want a cleaner
   * one". Either way the document, the fields that were read from it, and the fact that
   * it was sent are all about a photo the customer has rejected — so all three go. If
   * only the image were cleared, the step would still believe the document had been
   * sent, and the customer would be told the platform could not read a document they
   * were about to replace.
   */
  const retake = useCallback(() => {
    clearCapture();
    discardDocument();
  }, [clearCapture, discardDocument]);

  /**
   * Submits the document step with the customer's corrections.
   *
   * <p><strong>WHY THE CORRECTIONS GO IN THE DUAL-FIELD SHAPE.</strong> Task 8.12 makes
   * the server keep the original OCR value in its own column and write the correction
   * to another one, and task 8.18 says the client must not pretend the original was
   * overwritten. So each correction carries the field, the original reading, and the
   * corrected value — and the client never sends a bare map of field to new value,
   * because a bare map says "this is now the value" and says nothing about what it
   * replaced.
   */
  const submitCorrections = async (corrections: {
    field: string;
    originalValue: string;
    correctedValue: string;
  }[]) => {
    const response = await submit({
      captureMeta: metadata ?? null,
      corrections,
    });

    // The server's response carries the fields it now holds. A correction CHANGES a
    // field's value on the server, so the fields the client holds are replaced by the
    // ones the server now has — otherwise a customer who went back would be shown their
    // own pre-correction reading as the original, which is not the original.
    if (response !== null && response.ocrFields !== undefined) {
      setOcrFields(
        response.ocrFields.map((field) => ({
          field: field.field,
          ocrValue: field.value,
          correctedValue: null,
          confidence: field.confidence,
          critical: field.critical,
        })),
      );
    }

    // THIS is where the step is completed — not when the document was uploaded. The
    // customer has now been shown what was read and given the chance to correct it,
    // which is what the step is for.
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
      // The review has its OWN submit button — the one inside the form, which is
      // disabled until the customer has changed something. This shell's button would be
      // a second button that submits the same thing, and the customer would not know
      // which one the corrections went with.
      onSubmit={undefined}
      footer={
        <button type="button" className="step__link" onClick={retake}>
          {t('flow.document.retake')}
        </button>
      }
    >
      <p className="text-lg font-semibold text-ink-900">{t('flow.document.uploadTitle')}</p>
      <p className="text-ink-700">{t('flow.document.uploadDescription')}</p>

      {ocrFields.length > 0 ? (
        <FieldReview
          fields={ocrFields}
          onSubmit={(corrections) => void submitCorrections(corrections)}
          busy={isSubmitting}
        />
      ) : (
        <p className="field__note">{t('flow.fieldReview.noFields')}</p>
      )}
    </StepShell>
  );
}
