import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { readCurrencies, readFieldErrors, readOptions, type FormValues } from './accountSteps';
import { StepHasNoFields } from './StepHasNoFields';

/**
 * The {@code ACCOUNT_INFORMATION} step — the money side of the account.
 *
 * <p><strong>WHY THE CURRENCY, THE OPERATING MODE AND THE STATEMENT PREFERENCE ARE
 * CHOICES AND THE DEPOSIT IS A NUMBER.</strong> They are different kinds of fact and
 * they are entered in different ways. The client's job is to render each one the way the
 * bank configured it, and the server's job is to decide whether the value is acceptable.
 *
 * <p><strong>WHY THE DEPOSIT'S LIMIT IS THE BANK'S.</strong> The configuration carries
 * the maximum the bank will accept, and the client shows it — a customer who types a
 * deposit the bank will refuse should be told before they submit, not after.
 */
export function AccountInformationStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t, numeral } = useTranslation();
  const { config, submit, isSubmitting, error, errorMessage } = useStep('ACCOUNT_INFORMATION');

  const currencies = useMemo(() => readCurrencies(config), [config]);

  /**
   * The choices, WITH THE PLATFORM'S DEFAULTS UNDERNEATH THE BANK'S.
   *
   * <p><strong>WHY A STEP WITH NO OPTIONS IS A DEAD END.</strong> A radio group with
   * no options renders as an empty box, the customer cannot answer it, and the step
   * cannot be completed — a form the bank configured by omission is a journey the
   * customer cannot finish. So the platform's own choices stand when the bank named
   * none, and the bank's list replaces them when it named some.
   *
   * <p><strong>AND THESE ARE THE SAME CHOICES THE SERVER ACCEPTS.</strong> The server's
   * validator has its own constants, and they are the same list — so a customer who
   * picks one of the defaults cannot be refused for it.
   */
  const modesOfOperation = useMemo(() => {
    const configured = readOptions(config, 'modeOfOperation');
    return configured.length > 0 ? configured : ['SINGLE', 'JOINT'];
  }, [config]);

  const defaultCurrency = useMemo(() => {
    const currency = config?.['currency'];
    return typeof currency === 'string' && currency !== '' ? currency : 'BDT';
  }, [config]);

  const maximumDeposit = useMemo(() => {
    const value = config?.['maximumInitialDeposit'];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }, [config]);

  const savedAnswer = useFlowStore((state) => state.answers['ACCOUNT_INFORMATION']);

  const initialValues = useMemo<FormValues>(() => {
    const saved = (savedAnswer ?? {}) as Record<string, unknown>;

    const values: FormValues = {
      currency: defaultCurrency,
      initialDeposit: '',
      modeOfOperation: '',
    };

    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined || value === null) {
        continue;
      }
      values[key] = value as string | number | boolean;
    }

    // THE BANK'S DEFAULT CURRENCY STANDS UNLESS THE CUSTOMER CHOSE ONE.
    if (values['currency'] === undefined || values['currency'] === '') {
      values['currency'] = defaultCurrency;
    }

    // THE REMOVED QUESTIONS ARE NOT SHOWN, AND THEIR OLD ANSWERS ARE NOT SUBMITTED.
    //
    // <p><strong>THE STATEMENT PREFERENCE AND THE SMS ALERT ARE NOT ASKED ANY MORE.</strong>
    // They were removed from the step, so a customer completing it today is not asked
    // them. But an application that was ANSWERED before the removal still carries the
    // old values — and a resumed customer must not have them silently re-submitted,
    // because the platform would record an answer the customer did not give this time.
    //
    // <p><strong>AND THE SAVED ANSWERS STAY ON THE SERVER.</strong> Nothing is deleted.
    // The old application still loads, and the dashboard still shows what it holds —
    // that is the bank's record of what the customer said then, and it is not the
    // platform's business to erase it.
    delete values['statementPreference'];
    delete values['smsAlert'];

    return values;
  }, [savedAnswer, defaultCurrency]);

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

  const submitDetails = async (validated: FormValues) => {
    const payload: Record<string, unknown> = { ...validated };

    // THE DEPOSIT IS SENT AS A NUMBER, NOT AS WHAT THE CUSTOMER TYPED.
    //
    // A customer typing "5000" and a customer typing "5,000" mean the same thing, and
    // the server's range check needs a number to check. The client parses it, and a
    // value that is not a number is left alone so the server's own message is the one
    // the customer reads.
    const deposit = payload['initialDeposit'];
    if (typeof deposit === 'string' && deposit.trim() !== '') {
      const parsed = Number(deposit);
      if (Number.isFinite(parsed)) {
        payload['initialDeposit'] = parsed;
      }
    }

    // THE REMOVED QUESTIONS ARE NOT SUBMITTED, EVEN IF A SAVED ANSWER STILL HOLDS THEM.
    //
    // The step no longer asks for them, so the platform must not record them as answers
    // the customer gave. The old answers stay where they are — on the application the
    // bank already holds — and this submission says only what the customer was asked.
    delete payload['statementPreference'];
    delete payload['smsAlert'];

    const response = await submit(payload);
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  const hasSaved = Object.keys(initialValues).length > 0;

  // THE STEP HAS NOTHING TO ASK, AND THE CUSTOMER IS TOLD SO.
  //
  // A step whose configuration names nothing renders its title and its sentence and no
  // inputs — a page that looks broken rather than a page that is asking the customer
  // nothing. The customer is told the step is unavailable and given a way back, and the
  // server's log says which tenant and which step.
  if (currencies.length === 0) {
    return (
      <StepHasNoFields
        stepType="ACCOUNT_INFORMATION"
        index={index}
        total={total}
        onBack={onBack}
        onCancel={onCancel}
      />
    );
  }

  return (
    <StepShell
      stepType="ACCOUNT_INFORMATION"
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
      <p>{t('flow.account.accountInformation.description')}</p>

      {hasSaved ? (
        <div className="notice notice--info" role="status" aria-live="polite">
          <div className="flex-1">
            <p className="notice__body">{t('flow.navigation.savedAnswerRestored')}</p>
          </div>
        </div>
      ) : null}

      {/*
        THE CURRENCY.
      */}
      <div className="field" data-field-name="currency">
        <label className="field__label" htmlFor="field-currency">
          {t('flow.account.accountInformation.currency')}
        </label>
        <Controller
          name="currency"
          control={control}
          render={({ field: controlled }) => (
            <select
              id="field-currency"
              name={controlled.name}
              className="field__control"
              value={String(controlled.value ?? defaultCurrency)}
              onChange={(event) => controlled.onChange(event.target.value)}
              onBlur={controlled.onBlur}
              ref={controlled.ref}
            >
              {currencies.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          )}
        />
      </div>

      {/*
        THE OPENING DEPOSIT.
      */}
      <div className="field" data-field-name="initialDeposit">
        <label className="field__label" htmlFor="field-initialDeposit">
          {t('flow.account.accountInformation.initialDeposit')}
          <span aria-hidden="true"> *</span>
        </label>
        <Controller
          name="initialDeposit"
          control={control}
          rules={{
            validate: (value: unknown) => {
              if (value === undefined || value === null || value === '') {
                return t('flow.account.required');
              }
              if (!Number.isFinite(Number(value))) {
                return t('flow.account.invalid');
              }
              return true;
            },
          }}
          render={({ field: controlled }) => (
            <input
              id="field-initialDeposit"
              name={controlled.name}
              type="number"
              inputMode="decimal"
              min={0}
              max={maximumDeposit ?? undefined}
              className="field__control"
              aria-invalid={serverErrors['initialDeposit'] !== undefined}
              value={controlled.value === undefined ? '' : String(controlled.value)}
              onChange={(event) => controlled.onChange(event.target.value)}
              onBlur={controlled.onBlur}
              ref={controlled.ref}
            />
          )}
        />
        {maximumDeposit !== null ? (
          <p className="field__note">
            {/*
              THE LIMIT IS WRITTEN THE WAY THE CUSTOMER'S LANGUAGE WRITES NUMBERS.
              A deposit of one million shown as "1000000" is hard to read at a glance on
              a phone, and the customer is being asked to judge whether their deposit is
              under it.
            */}
            {t('flow.account.accountInformation.maximum', { maximum: numeral(maximumDeposit) })}
          </p>
        ) : null}
        {serverErrors['initialDeposit'] !== undefined ? (
          <p className="field__error" role="alert">
            {serverErrors['initialDeposit']}
          </p>
        ) : errors['initialDeposit']?.message !== undefined ? (
          <p className="field__error" role="alert">
            {errors['initialDeposit'].message}</p>
        ) : null}
      </div>

      {/*
        THE OPERATING MODE — a radio group, and the customer must answer it.
      */}
      <RadioGroup
        name="modeOfOperation"
        legend={t('flow.account.accountInformation.modeOfOperation')}
        options={modesOfOperation}
        control={control}
        error={serverErrors['modeOfOperation']}
        required
        requiredMessage={t('flow.account.required')}
      />
    </StepShell>
  );
}

/**
 * The props a radio group needs.
 */
interface RadioGroupProps {
  /** The field's name. */
  name: string;
  /** The group's label. */
  legend: string;
  /** The options. */
  options: string[];
  /** The form the group belongs to. */
  control: ReturnType<typeof useForm<FormValues>>['control'];
  /** The server's message for this field, if it refused the payload. */
  error: string | undefined;
  /** Whether the customer must choose one. */
  required: boolean;
  /** The message shown when the choice has not been made. */
  requiredMessage: string;
}

/**
 * A group of radio buttons.
 */
function RadioGroup({
  name,
  legend,
  options,
  control,
  error,
  required,
  requiredMessage,
}: RadioGroupProps) {
  return (
    <fieldset className="field" data-field-name={name}>
      <legend className="field__label">
        {legend}
        {required ? <span aria-hidden="true"> *</span> : null}
      </legend>
      <Controller
        name={name}
        control={control}
        rules={{
          validate: (value: unknown) =>
            value === undefined || value === null || value === ''
              ? requiredMessage
              : true,
        }}
        render={({ field: controlled }) => (
          <div className="flex flex-col gap-2">
            {options.map((option) => (
              <label className="field__radio" key={option}>
                <input
                  id={`field-${name}-${option}`}
                  name={controlled.name}
                  type="radio"
                  value={option}
                  checked={controlled.value === option}
                  onChange={() => controlled.onChange(option)}
                  onBlur={controlled.onBlur}
                  ref={option === options[0] ? controlled.ref : undefined}
                />
                {option}
              </label>
            ))}
          </div>
        )}
      />
      {error !== undefined ? (
        <p className="field__error" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
