import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { ConfiguredFieldInput } from './ConfiguredFieldInput';
import { StepHasNoFields } from './StepHasNoFields';
import { readFields, readFieldErrors, type FormValues } from './accountSteps';

/**
 * The {@code CUSTOMER_INFORMATION} step — the customer's own particulars.
 *
 * <p><strong>WHY THE FIELDS COME FROM THE CONFIGURATION.</strong> The fields are the
 * bank's. A bank that asks for a profession but not a spouse's name must not be made to
 * ask for both, and a bank that adds a field must not need a client release to collect
 * it. So the client renders the field list it is given.
 *
 * <p><strong>WHY THE PREFILL IS FROM THE NID RESULT AND ONLY FROM THE NID RESULT.</strong>
 * The identity check is what reads the customer's name, their parents and their date of
 * birth off their card. Asking the customer to type them again is asking them to
 * mistype a fact the platform already holds, and it is how a form ends up with a
 * customer's name spelled two ways — once on the NID record and once on the account
 * application. So the prefill exists.
 *
 * <p><strong>AND WHY A BYPASSED NID LEAVES THE FIELDS EMPTY.</strong> The dev bypass
 * submits the same capture metadata a real photograph would, but no fields were read
 * from it — there was no card. Prefilling from a bypassed result would fill the form
 * with values nobody read off anything, which is worse than an empty form: the customer
 * would see facts about themselves that the platform invented. So the bypass marker is
 * what decides, and without it the fields stay empty.
 */
export function CustomerInformationStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t, locale } = useTranslation();
  const { config, submit, isSubmitting, error, errorMessage } = useStep('CUSTOMER_INFORMATION');

  const fields = useMemo(() => readFields(config, locale), [config, locale]);

  /**
   * The customer's saved answer, if they gave one before.
   *
   * <p>The selector returns the STORED REFERENCE, not a rebuilt object — a Zustand
   * selector that builds a new object returns a different reference on every call, and
   * the store then believes the state changed on every render, which ends in React's
   * "Maximum update depth exceeded".
   */
  const savedAnswer = useFlowStore((state) => state.answers['CUSTOMER_INFORMATION']);

  /**
   * The identity check's result — the source of the prefill.
   */
  const nidAnswer = useFlowStore((state) => state.answers['NID_VERIFICATION']);

  /**
   * The values to start the form with.
   *
   * <p><strong>THE SAVED ANSWER WINS OVER THE PREFILL.</strong> The customer may have
   * corrected a value the identity check read — a middle name spelled differently, an
   * address the customer knows better than a card does. Their own answer is the
   * authority, and the prefill is only there for a field they have not filled in.
   */
  const initialValues = useMemo<FormValues>(() => {
    const values: FormValues = {};

    const prefill = prefillValues(nidAnswer);
    for (const field of fields) {
      if (field.prefilledFrom !== null) {
        const fromNid = prefill[field.prefilledFrom];
        if (fromNid !== undefined) {
          values[field.name] = fromNid;
        }
      }
    }

    const saved = (savedAnswer ?? {}) as Record<string, unknown>;
    for (const field of fields) {
      const value = saved[field.name];
      if (value !== undefined && value !== null) {
        values[field.name] = value as string | number | boolean;
      }
    }

    return values;
  }, [fields, nidAnswer, savedAnswer]);

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: initialValues,
    mode: 'onChange',
    shouldUnregister: true,
  });

  /**
   * The form is RE-SEEDED when the saved answers change.
   *
   * <p>The customer pressed Back, or the server's answers arrived after the form was
   * created. A form's default values are read ONCE, when the form is created, so a
   * default read before the answers arrived would be empty and the form would keep it.
   */
  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  /**
   * The "same as present" box, and the permanent address it stands in for.
   *
   * <p><strong>WHY THE PERMANENT ADDRESS IS COPIED AND NOT LEFT EMPTY.</strong> The
   * customer has ticked "the permanent address is the same as the present one" — so the
   * permanent address IS the present address. Sending a null there would have the
   * server refuse a form the customer has already answered, because the server cannot
   * know what the customer meant. So the value is copied.
   */
  const sameAsPresent = watch('sameAsPresent') === true;

  const onBooleanChange = (name: string, value: boolean) => {
    if (name !== 'sameAsPresent' || !value) {
      return;
    }
    const present = watch('presentAddress');
    if (typeof present === 'string' && present !== '') {
      setValue('permanentAddress', present);
    }
  };

  /**
   * The server's field errors.
   */
  const serverErrors = readFieldErrors(error?.details);

  /**
   * Submits the particulars.
   */
  const submitDetails = async (validated: FormValues) => {
    const payload: Record<string, unknown> = { ...validated };

    // THE "SAME AS PRESENT" BOX IS SENT AS THE BOX AND AS THE ADDRESS.
    //
    // The box is the customer's instruction; the address is the fact. The server
    // validates the address, and a customer who ticked the box has already given it.
    if (payload['sameAsPresent'] === true) {
      const present = payload['presentAddress'];
      if (typeof present === 'string' && present !== '') {
        payload['permanentAddress'] = present;
      }
    }

    const response = await submit(payload);
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  const hasSaved = Object.keys(initialValues).length > 0;

  // THE STEP HAS NO FIELDS AT ALL, AND THE CUSTOMER IS TOLD SO.
  //
  // A step whose configuration names no fields renders its title and its sentence and
  // no inputs — a page that looks broken rather than a page that is asking the customer
  // nothing. The customer is told the step is unavailable and given a way back, and the
  // server's log says which tenant and which step.
  if (fields.length === 0) {
    return (
      <StepHasNoFields
        stepType="CUSTOMER_INFORMATION"
        index={index}
        total={total}
        onBack={onBack}
        onCancel={onCancel}
      />
    );
  }

  return (
    <StepShell
      stepType="CUSTOMER_INFORMATION"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.account.next')}
      busy={isSubmitting}
      onSubmit={handleSubmit(submitDetails)}
    >
      <p>{t('flow.account.customerInformation.description')}</p>

      {hasSaved ? (
        <div className="notice notice--info" role="status" aria-live="polite">
          <div className="flex-1">
            <p className="notice__body">{t('flow.navigation.savedAnswerRestored')}</p>
          </div>
        </div>
      ) : null}

      {fields.map((field) => (
        <ConfiguredFieldInput
          key={field.name}
          field={field}
          control={control}
          errors={errors}
          serverError={serverErrors[field.name]}
          required={field.required}
          requiredMessage={t('flow.account.required')}
          invalidMessage={t('flow.account.invalid')}
          yesLabel={t('flow.account.yes')}
          noLabel={t('flow.account.no')}
          onBooleanChange={onBooleanChange}
        />
      ))}

      {/*
        THE PERMANENT ADDRESS IS SHOWN ONLY WHEN IT IS NOT THE PRESENT ONE.

        A customer who ticked the box can see the address it copied, so they can tell it
        is right; a customer who did not needs the field.
      */}
      {!sameAsPresent ? null : (
        <p className="field__note" role="status">
          {t('flow.account.sameAsPresentApplied')}
        </p>
      )}
    </StepShell>
  );
}

/**
 * The values to prefill from the identity check's result.
 *
 * <p><strong>WHY A BYPASSED RESULT PREFILLS NOTHING.</strong> The dev bypass submits
 * the same capture metadata a photograph would, with no fields read from it. Prefilling
 * from it would fill the customer's form with facts the platform never read — and the
 * customer would be shown statements about themselves that nobody verified.
 *
 * @param nidAnswer the identity check's saved answer
 * @returns the values to prefill, keyed by field name
 */
function prefillValues(nidAnswer: Record<string, unknown> | undefined): Record<string, string> {
  if (nidAnswer === undefined) {
    return {};
  }

  // THE BYPASS MARKER IS THE WHOLE DECISION.
  if (nidAnswer['bypassed'] === true) {
    return {};
  }

  const fields = nidAnswer['fields'];
  if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) {
    return {};
  }

  const values: Record<string, string> = {};
  for (const [name, value] of Object.entries(fields as Record<string, unknown>)) {
    if (typeof value === 'string' && value !== '') {
      values[name] = value;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      values[name] = String(value);
    }
  }
  return values;
}
