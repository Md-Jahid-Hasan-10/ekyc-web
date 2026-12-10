import { Controller, type Control } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import {
  correctionRules,
  isCritical,
  labelKeyFor,
  needsReview,
  type ReviewField,
} from '../fieldReview';

/**
 * One field's correction row.
 *
 * <p><strong>WHY THE ORIGINAL IS SHOWN BESIDE THE FIELD, AND NOT INSTEAD OF IT.</strong>
 * Task 8.18 requires two things that pull in opposite directions: "the customer can edit
 * a field, with the original value shown alongside the corrected one while editing", and
 * "the corrections are submitted to the dual-field API — the server preserves the
 * original OCR value. The client must not pretend the original was overwritten."
 *
 * <p>So the input carries the CORRECTED value and the original is shown next to it. The
 * customer sees both, which is what lets them check their correction against what the
 * document says — and the platform keeps the original, which is what an auditor asks
 * about. Neither is a display of the other.
 *
 * <p><strong>WHY THE CONFIDENCE IS NEVER A NUMBER.</strong> The spec is explicit: "do
 * NOT show the customer a confidence score as a raw number — say 'we could not read this
 * clearly, please check it'". A customer cannot act on {@code 0.42}. They can act on
 * "we could not read this clearly". So the flag is a sentence, and the number never
 * leaves this module.
 *
 * <p><strong>WHY THE CRITICAL NOTICE IS ON THE FIELD AND NOT ONLY AT THE TOP.</strong>
 * A customer correcting their name needs to know what that correction will do at the
 * moment they type it. A notice at the top of a form of six fields is read once, before
 * any of them, and is then off the screen by the time the customer reaches the field
 * that matters. The notice on the field itself is the one that is still there.
 */

/**
 * The form's values — the customer's corrections, keyed by field name.
 */
type Corrections = Record<string, string>;

/**
 * The props the field correction needs.
 */
export interface FieldCorrectionProps {
  /** The field being corrected. */
  readonly field: ReviewField;
  /** The form's control. */
  readonly control: Control<Corrections>;
  /** The validation error for this field, if it has one. */
  readonly error: { message?: string } | undefined;
  /** Whether the customer has changed this field. */
  readonly isDirty: boolean;
}

/**
 * The correction row for one extracted field.
 */
export function FieldCorrection({
  field,
  control,
  error,
  isDirty,
}: FieldCorrectionProps) {
  const { t } = useTranslation();

  const critical = isCritical(field);
  const lowConfidence = needsReview(field);

  const labelKey = labelKeyFor(field.field);
  const label = labelKey === null ? field.field : t(labelKey);

  const inputId = `ocr-${field.field}`;

  return (
    <div
      className="field"
      data-field={field.field}
      data-critical={critical ? 'true' : 'false'}
      data-dirty={isDirty ? 'true' : 'false'}
    >
      <label className="field__label" htmlFor={inputId}>
        {label}
      </label>

      {critical ? (
        <p className="field__legend-hint" data-critical-marker="true">
          {t('flow.fieldReview.criticalField')}
        </p>
      ) : null}

      {lowConfidence ? (
        <p className="field__note" role="status" data-low-confidence="true">
          {t('flow.fieldReview.checkThisField')}
        </p>
      ) : null}

      <Controller
        name={field.field}
        control={control}
        rules={correctionRules(field, t)}
        render={({ field: controlled }) => (
          <input
            id={inputId}
            name={controlled.name}
            type="text"
            className="field__control"
            value={controlled.value ?? ''}
            onChange={controlled.onChange}
            onBlur={controlled.onBlur}
            ref={controlled.ref}
            aria-describedby={`${inputId}-original`}
            aria-invalid={error !== undefined}
          />
        )}
      />

      {/*
        The original, shown next to the field the customer is editing. It is the
        platform's record of what the document said, and it is what the customer checks
        their correction against. It is never replaced by the correction in this view,
        because the platform does not overwrite it — the server keeps both.
      */}
      <p className="field__note" id={`${inputId}-original`} data-original-value="true">
        {t('flow.fieldReview.originalValue')}: {field.ocrValue}
      </p>

      {error !== undefined && error.message !== undefined ? (
        <p className="field__error" role="alert" id={`${inputId}-error`}>
          {error.message}
        </p>
      ) : null}

      {/*
        The High-risk notice, and it is on the field rather than at the top of the form.
        A customer who is typing a corrected date of birth has to be told what that
        correction will do while they are doing it, and the server has already decided:
        a correction to a critical field flags the case High risk (scenario #15). The
        customer is told plainly rather than surprised later.
      */}
      {critical && isDirty ? (
        <p className="field__error" role="alert" data-high-risk-notice="true">
          {t('flow.fieldReview.highRiskNotice')}
        </p>
      ) : null}
    </div>
  );
}
