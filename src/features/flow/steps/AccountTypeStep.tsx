import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { accountTypeLabel, readAccountTypes, readFieldErrors } from './accountSteps';

/**
 * The {@code ACCOUNT_TYPE} step — which kind of account the customer is opening.
 *
 * <p><strong>WHY THE LIST COMES FROM THE CONFIGURATION.</strong> The account types are
 * the bank's, and a bank that offers two of them must not have its customers offered the
 * other three. The client renders the list it is given and the server validates against
 * the same list — one definition, on the bank's side, and the client follows it.
 *
 * <p><strong>WHY THE LABEL IS THE BANK'S AND NOT THE RAW VALUE.</strong> "SAVINGS" is
 * an internal identifier. The customer reads a label, and the bank sent one for each
 * type in the same configuration.
 */
export function AccountTypeStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t, locale } = useTranslation();
  const { config, submit, isSubmitting, error, errorMessage } = useStep('ACCOUNT_TYPE');

  const accountTypes = useMemo(() => readAccountTypes(config), [config]);

  const savedAnswer = useFlowStore((state) => state.answers['ACCOUNT_TYPE']);

  const savedType = useMemo(() => {
    const saved = (savedAnswer ?? {}) as Record<string, unknown>;
    const value = saved['accountType'];
    return typeof value === 'string' && value !== '' ? value : undefined;
  }, [savedAnswer]);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<{ accountType?: string }>({
    defaultValues: { accountType: savedType },
    mode: 'onChange',
  });

  useEffect(() => {
    reset({ accountType: savedType });
  }, [savedType, reset]);

  const serverErrors = readFieldErrors(error?.details);

  const submitChoice = async (validated: { accountType?: string }) => {
    const response = await submit({ accountType: validated.accountType ?? '' });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  const errorMessageForField = serverErrors['accountType'];

  return (
    <StepShell
      stepType="ACCOUNT_TYPE"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.account.next')}
      busy={isSubmitting}
      onSubmit={handleSubmit(submitChoice)}
    >
      <p>{t('flow.account.accountType.description')}</p>

      {savedType !== undefined ? (
        <div className="notice notice--info" role="status" aria-live="polite">
          <div className="flex-1">
            <p className="notice__body">{t('flow.navigation.savedAnswerRestored')}</p>
          </div>
        </div>
      ) : null}

      <fieldset className="field">
        <legend className="field__label">
          {t('flow.account.accountType.label')}
          <span aria-hidden="true"> *</span>
        </legend>

        <Controller
          name="accountType"
          control={control}
          rules={{
            required: t('flow.account.required'),
            validate: (value: unknown) =>
              value === undefined || value === null || value === ''
                ? t('flow.account.required')
                : true,
          }}
          render={({ field: controlled }) => (
            <div className="flex flex-col gap-2">
              {accountTypes.map((accountType) => (
                <label className="field__radio" key={accountType}>
                  <input
                    id={`account-type-${accountType}`}
                    name={controlled.name}
                    type="radio"
                    value={accountType}
                    checked={controlled.value === accountType}
                    onChange={() => controlled.onChange(accountType)}
                    onBlur={controlled.onBlur}
                    ref={accountType === accountTypes[0] ? controlled.ref : undefined}
                  />
                  {accountTypeLabel(config, accountType, locale)}
                </label>
              ))}
            </div>
          )}
        />

        {errorMessageForField !== undefined ? (
          <p className="field__error" role="alert">
            {errorMessageForField}
          </p>
        ) : errors.accountType?.message !== undefined ? (
          <p className="field__error" role="alert">
            {errors.accountType.message}</p>
        ) : null}
      </fieldset>
    </StepShell>
  );
}
