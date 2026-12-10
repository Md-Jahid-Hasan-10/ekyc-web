import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { isCritical, needsReview, type ReviewField } from '../fieldReview';
import { FieldCorrection } from './FieldCorrection';

/**
 * The field review — what the OCR read, and what the customer says it said.
 *
 * <p><strong>WHY REACT HOOK FORM AND NOT LOCAL STATE.</strong> Task 8.18 asks for it
 * explicitly, and the reason it is the right library here is that the FIELDS ARE NOT
 * KNOWN AT BUILD TIME. They arrive with the OCR's reading, and how many there are and
 * what they are called depends on the document and on the engine's extractor. A form
 * library that assumes a fixed set of fields cannot express "these six fields, in this
 * order, with these rules" — and the shape is genuinely not known until the server
 * answers.
 *
 * <p><strong>WHY THE FORM'S VALUES ARE THE CORRECTED VALUES AND NOT THE READINGS.</strong>
 * The input a customer types into holds what they BELIEVE the document says. The
 * reading is the platform's record and is shown beside the input, never inside it. If
 * the reading were the input's value, the customer's untouched fields would be
 * submitted as corrections — every field would look edited — and the platform would
 * flag a case for corrections the customer never made. The risk module reads the
 * ORIGINAL, and a correction the customer did not make is not a correction.
 *
 * <p><strong>WHY THE SUBMIT CARRIES BOTH VALUES.</strong> Task 8.18 says the corrections
 * go "to the dual-field API (task 8.12) — the server preserves the original OCR value.
 * The client must not pretend the original was overwritten." So each correction is sent
 * with the field's name, the original the OCR read, and the value the customer typed.
 * The original is included because the server's correction record is written against
 * it, and a correction that cannot say what it corrected is not an auditable
 * correction.
 */

/**
 * One correction, as it goes to the server.
 */
export interface FieldCorrectionPayload {
  /** The field's name. */
  readonly field: string;
  /** What the OCR read — sent so the server can record what was corrected. */
  readonly originalValue: string;
  /** What the customer says it said. */
  readonly correctedValue: string;
}

/**
 * The form's values — the customer's corrections, keyed by field name.
 */
type Corrections = Record<string, string>;

/**
 * The props the field review needs.
 */
export interface FieldReviewProps {
  /** The fields the OCR read. */
  readonly fields: readonly ReviewField[];
  /**
   * Called with the customer's corrections, once the form has validated.
   *
   * <p>Only the fields the customer ACTUALLY CHANGED are included. A field the
   * customer left alone is not a correction, and sending it as one would raise the
   * case's risk for a field nobody touched.
   */
  readonly onSubmit: (corrections: FieldCorrectionPayload[]) => void;
  /** Whether a submission is in flight. */
  readonly busy?: boolean;
}

/**
 * The field review form.
 */
export function FieldReview({ fields, onSubmit, busy = false }: FieldReviewProps) {
  const { t } = useTranslation();

  /**
   * The form's default values — the readings, because that is what the input shows
   * until the customer types over it.
   *
   * <p><strong>WHY THE DEFAULT IS THE READING AND THE VALUE IS THE CORRECTION.</strong>
   * The customer sees the reading in the box, which is what a customer expects when a
   * form is pre-filled from a document. react-hook-form compares the current value to
   * this default to decide whether the field is DIRTY, and that comparison is the
   * mechanism that distinguishes "the customer corrected this" from "the customer
   * accepted this" — and only the first is a correction.
   */
  const defaultValues = useMemo<Corrections>(() => {
    const values: Corrections = {};
    for (const field of fields) {
      values[field.field] = field.ocrValue;
    }
    return values;
  }, [fields]);

  const {
    control,
    handleSubmit,
    formState: { errors, dirtyFields },
  } = useForm<Corrections>({
    defaultValues,
    mode: 'onChange',
  });

  /**
   * Submits the corrections.
   *
   * <p><strong>WHY ONLY THE DIRTY FIELDS GO.</strong> A field the customer did not
   * touch is not a correction. Sending every field would mark every field as
   * corrected on the server, and a correction to a critical field raises the case's
   * risk — so submitting an untouched journey would flag every customer whose OCR read
   * well, which is both a wrong risk grade and a false record of corrections.
   */
  const submitCorrections = (values: Corrections) => {
    const corrections: FieldCorrectionPayload[] = [];

    for (const field of fields) {
      if (dirtyFields[field.field] !== true) {
        continue;
      }

      const correctedValue = values[field.field];
      if (typeof correctedValue !== 'string') {
        continue;
      }

      corrections.push({
        field: field.field,
        originalValue: field.ocrValue,
        correctedValue: correctedValue.trim(),
      });
    }

    onSubmit(corrections);
  };

  /**
   * Whether the customer has changed anything at all.
   *
   * <p>This drives the summary notice. A customer who has not corrected anything does
   * not need to be warned about critical fields, because correcting nothing raises
   * nothing.
   */
  const hasCorrections = Object.keys(dirtyFields).length > 0;

  /**
   * Whether any correction is to a CRITICAL field.
   */
  const hasCriticalCorrection = fields.some(
    (field) => dirtyFields[field.field] === true && isCritical(field),
  );

  /**
   * Whether any field needs the customer's eye.
   */
  const hasFieldsToCheck = fields.some((field) => needsReview(field));

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-lg font-bold text-ink-900">{t('flow.fieldReview.title')}</h3>
      <p className="text-ink-700">{t('flow.fieldReview.description')}</p>

      {/*
        The summary of the High-risk consequence. It appears as soon as the customer
        corrects a critical field, and it says what the correction WILL do — because a
        customer told plainly can decide whether to correct the field at all, and one
        told later cannot.
      */}
      {hasCriticalCorrection ? (
        <p className="field__error" role="alert" data-high-risk-summary="true">
          {t('flow.fieldReview.highRiskNotice')}
        </p>
      ) : null}

      {/*
        The list of the fields that need checking. It is a summary rather than a
        per-field flag alone, because a customer who is shown eight fields and told
        which three to look at knows where to start.
      */}
      {hasFieldsToCheck ? (
        <p className="field__note" data-review-summary="true">
          {t('flow.fieldReview.summary')}
        </p>
      ) : null}

      {fields.map((field) => (
        <FieldCorrection
          key={field.field}
          field={field}
          control={control}
          error={errors[field.field]}
          isDirty={dirtyFields[field.field] === true}
        />
      ))}

      <button
        type="button"
        className="btn btn--primary btn--block"
        disabled={busy || !hasCorrections}
        onClick={handleSubmit(submitCorrections)}
      >
        {t('flow.fieldReview.submit')}
      </button>

      {/*
        The reasons a correction was refused, spelled out once. The per-field errors are
        the operative ones — they sit beside the field they are about — but this states
        the rules so a customer can satisfy them rather than guess at them.
      */}
      <details className="rounded-xl border border-ink-200 bg-white p-4 text-sm text-ink-700">
        <summary className="cursor-pointer font-semibold text-ink-800">
          {t('flow.fieldReview.rulesTitle')}
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>{t('flow.fieldReview.ruleNotEmpty')}</li>
          <li>{t('flow.fieldReview.ruleDate')}</li>
          <li>{t('flow.fieldReview.ruleDocumentNumber')}</li>
        </ul>
      </details>
    </div>
  );
}
