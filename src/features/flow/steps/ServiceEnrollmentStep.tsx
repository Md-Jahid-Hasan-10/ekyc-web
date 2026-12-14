import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { readFieldErrors, readServices, type FormValues } from './accountSteps';
import { StepHasNoFields } from './StepHasNoFields';

/**
 * The {@code SERVICE_ENROLLMENT} step — the services the customer wants on the account.
 *
 * <p><strong>WHY THE SERVICES ARE A YES OR A NO EACH.</strong> A customer may want
 * internet banking but not a debit card, and the bank offers both. A list of boxes with
 * nothing ticked in them would not record that, so each service is answered either way.
 *
 * <p><strong>AND WHY EVERY SERVICE MUST BE ANSWERED.</strong> The server requires each
 * one, so a service left unanswered is a service the platform does not know about — and
 * an unenrolled customer with a banking service on their account is a customer the bank
 * cannot reach. The client refuses to submit an unanswered service, and the server
 * refuses it too.
 *
 * <p><strong>AND NOTHING IS PRE-SELECTED.</strong> A radio group with a choice already
 * ticked in it records the customer's answer without the customer giving it. So the
 * group starts empty, and the customer answers it.
 *
 * <p><strong>AND THERE ARE NO TERMS.</strong> The terms box and the mobile banking,
 * SMS banking and e-statement services were removed from this step. The step asks three
 * questions — internet banking, a debit card and a cheque — and the platform does not
 * ask the rest.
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

  const savedAnswer = useFlowStore((state) => state.answers['SERVICE_ENROLLMENT']);

  /**
   * The saved answers for the services the step still asks about.
   *
   * <p><strong>THE REMOVED SERVICES ARE NOT RESTORED, AND NOT SUBMITTED.</strong> An
   * application answered before the removal still carries the old values — that is the
   * bank's record of what the customer said then, and nothing is deleted. But the step
   * does not ask those questions now, so the platform must not record them as answers
   * the customer gave this time.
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

    const response = await submit(payload);
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  const hasSaved = Object.keys(initialValues).length > 0;

  // THE STEP HAS NO QUESTIONS AT ALL, AND THE CUSTOMER IS TOLD SO.
  //
  // A step whose configuration names no services renders its title and its sentence and
  // no radios — a page that looks broken rather than a page that is asking the customer
  // nothing. The customer is told the step is unavailable and given a way back, and the
  // server's log says which tenant and which step.
  if (services.length === 0) {
    return (
      <StepHasNoFields
        stepType="SERVICE_ENROLLMENT"
        index={index}
        total={total}
        onBack={onBack}
        onCancel={onCancel}
      />
    );
  }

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
