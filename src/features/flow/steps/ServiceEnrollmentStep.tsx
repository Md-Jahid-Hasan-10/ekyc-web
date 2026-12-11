import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { readFieldErrors, readServices, readTermsLabel, type FormValues } from './accountSteps';

/**
 * The {@code SERVICE_ENROLLMENT} step — the services the customer wants on the account,
 * and their acceptance of the terms.
 *
 * <p><strong>WHY THE SERVICES ARE A YES OR A NO EACH.</strong> A customer may want
 * internet banking but not a debit card, and the bank offers both. A list of boxes with
 * nothing ticked in them would not record that, so each service is answered either way.
 *
 * <p><strong>AND WHY EVERY SERVICE MUST BE ANSWERED.</strong> The server requires all
 * five, so a service left unanswered is a service the platform does not know about —
 * and an unenrolled customer with a mobile-banking service on their account is a
 * customer the bank cannot reach. The client refuses to submit an unanswered service,
 * and the server refuses it too.
 *
 * <p><strong>WHY THE TERMS BOX STARTS UNCHECKED AND CANNOT BE PRE-TICKED.</strong> A
 * pre-ticked box is not an agreement. The customer has to do it, so the box is not set
 * from a saved answer and is not set from a default.
 */
export function ServiceEnrollmentStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t, locale } = useTranslation();
  const { config, submit, isSubmitting, error, errorMessage } = useStep('SERVICE_ENROLLMENT');

  const services = useMemo(() => readServices(config, locale), [config, locale]);
  const termsLabel = useMemo(() => readTermsLabel(config, locale), [config, locale]);

  const savedAnswer = useFlowStore((state) => state.answers['SERVICE_ENROLLMENT']);

  /**
   * The saved answers, minus the terms.
   *
   * <p><strong>WHY THE TERMS ARE NOT RESTORED FROM THE SAVED ANSWER.</strong> The
   * customer agreed to the terms once. They are agreeing again now, and an agreement
   * that is carried over from a previous visit is not an agreement made now. So the
   * terms box always starts empty, and the customer has to tick it.
   */
  const initialValues = useMemo<FormValues>(() => {
    const saved = (savedAnswer ?? {}) as Record<string, unknown>;

    const values: FormValues = {};
    for (const service of services) {
      const value = saved[service.name];
      if (value === true || value === false) {
        values[service.name] = value;
      }
    }
    return values;
  }, [savedAnswer, services]);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: initialValues,
    mode: 'onChange',
    shouldUnregister: true,
  });

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  const serverErrors = readFieldErrors(error?.details);

  const submitEnrollment = async (validated: FormValues) => {
    const payload: Record<string, unknown> = { ...validated };

    // THE TERMS ARE SENT AS A BOOLEAN, AND ONLY AS TRUE.
    //
    // The client refuses to submit without them, so the only value that can arrive
    // here is true — but the server checks it anyway, because the server is the
    // authority and a client-side check is a convenience.
    payload['termsAccepted'] = validated['termsAccepted'] === true;

    const response = await submit(payload);
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  const hasSaved = Object.keys(initialValues).length > 0;

  return (
    <StepShell
      stepType="SERVICE_ENROLLMENT"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.account.next')}
      busy={isSubmitting}
      onSubmit={handleSubmit(submitEnrollment)}
    >
      <p>{t('flow.account.serviceEnrollment.description')}</p>

      {hasSaved ? (
        <div className="notice notice--info" role="status" aria-live="polite">
          <div className="flex-1">
            <p className="notice__body">{t('flow.navigation.savedAnswerRestored')}</p>
          </div>
        </div>
      ) : null}

      {services.map((service) => (
        <ServiceChoice
          key={service.name}
          name={service.name}
          label={service.label}
          control={control}
          errors={errors}
          serverError={serverErrors[service.name]}
          t={t}
        />
      ))}

      {/*
        THE TERMS.

        The box is required, and the client's own rule asks the right question for a
        required boolean: has the customer answered either way? A stock "required" rule
        would report "no" as unanswered, and the customer could never satisfy it.
      */}
      {termsLabel !== null ? (
        <div className="field" data-field-name="termsAccepted">
          <Controller
            name="termsAccepted"
            control={control}
            rules={{
              validate: (value: unknown) =>
                value === true ? true : t('flow.account.termsRequired'),
            }}
            render={({ field: controlled }) => (
              <label className="field__checkbox">
                <input
                  id="field-termsAccepted"
                  name={controlled.name}
                  type="checkbox"
                  checked={controlled.value === true}
                  onChange={(event) => controlled.onChange(event.target.checked)}
                  onBlur={controlled.onBlur}
                  ref={controlled.ref}
                />
                {termsLabel}
              </label>
            )}
          />
          {serverErrors['termsAccepted'] !== undefined ? (
            <p className="field__error" role="alert">
              {serverErrors['termsAccepted']}
            </p>
          ) : errors['termsAccepted']?.message !== undefined ? (
            <p className="field__error" role="alert">
              {errors['termsAccepted'].message}</p>
          ) : null}
        </div>
      ) : null}
    </StepShell>
  );
}

/**
 * The props one service's choice needs.
 */
interface ServiceChoiceProps {
  /** The service's name — the key in the submitted payload. */
  name: string;
  /** The service's label. */
  label: string;
  /** The form the choice belongs to. */
  control: ReturnType<typeof useForm<FormValues>>['control'];
  /** The form's errors. */
  errors: ReturnType<typeof useForm<FormValues>>['formState']['errors'];
  /** The server's message for this service, if it refused the payload. */
  serverError: string | undefined;
  /** The translation function. */
  t: (key: string) => string;
}

/**
 * One service, and whether the customer wants it.
 */
function ServiceChoice({
  name,
  label,
  control,
  errors,
  serverError,
  t,
}: ServiceChoiceProps) {
  const error = errors[name];

  return (
    <fieldset className="field" data-field-name={name}>
      <legend className="field__label">{label}</legend>

      <Controller
        name={name}
        control={control}
        rules={{
          validate: (value: unknown) =>
            value === true || value === false ? true : t('flow.account.required'),
        }}
        render={({ field: controlled }) => (
          <div className="flex flex-col gap-2">
            <label className="field__radio">
              <input
                id={`field-${name}`}
                name={controlled.name}
                type="radio"
                value="true"
                checked={controlled.value === true}
                onChange={() => controlled.onChange(true)}
                onBlur={controlled.onBlur}
                ref={controlled.ref}
              />
              {t('flow.account.yes')}
            </label>
            <label className="field__radio">
              <input
                id={`field-${name}-no`}
                name={controlled.name}
                type="radio"
                value="false"
                checked={controlled.value === false}
                onChange={() => controlled.onChange(false)}
              />
              {t('flow.account.no')}
            </label>
          </div>
        )}
      />

      {serverError !== undefined ? (
        <p className="field__error" role="alert">
          {serverError}
        </p>
      ) : error?.message !== undefined ? (
        <p className="field__error" role="alert">
          {error.message}</p>
      ) : null}
    </fieldset>
  );
}
