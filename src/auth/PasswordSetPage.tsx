import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { setPassword } from '@/api/authApi';
import { ApiError, storeToken } from '@/api/client';
import { useTranslation } from '@/i18n';
import { AuthCard } from '@/layout/AppShell';
import { PasswordStrengthMeter } from './PasswordStrength';

/**
 * The password-set page.
 *
 * <p><strong>Who this is for.</strong> A staff member who has been invited but has never
 * signed in. They have an invitation code from their email and a temporary password. This
 * page turns those into a password of their own choosing.
 *
 * <p><strong>Why the temporary password is a field.</strong> It is not asked for. The
 * server matches the invitation code against the temporary password it issued, and a page
 * that asked for both would be asking the user to type a secret they were told to throw
 * away. The page asks for the code and the NEW password only.
 */
interface PasswordSetForm {
  invitationCode: string;
  newPassword: string;
  confirmPassword: string;
}

export function PasswordSetPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PasswordSetForm>({
    mode: 'onBlur',
    defaultValues: { invitationCode: '', newPassword: '', confirmPassword: '' },
  });

  const newPassword = watch('newPassword');

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const response = await setPassword({
        invitationCode: values.invitationCode,
        newPassword: values.newPassword,
      });

      storeToken('staff', response.accessToken);

      if (response.mustChangePassword) {
        navigate('/auth/password-change', { replace: true });
        return;
      }

      navigate('/review', { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError) {
        setServerError(
          caught.is('auth.invalid_invitation')
            ? t('auth.passwordSet.invalidInvitation')
            : caught.message,
        );
        return;
      }
      setServerError(t('common.unknownError'));
    }
  });

  return (
    <AuthCard>
      <h1 className="text-2xl font-bold text-ink-900">{t('auth.passwordSet.title')}</h1>
      <p className="mt-1 text-sm text-ink-600">{t('auth.passwordSet.description')}</p>

      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-5">
        <div className="field">
          <label className="field__label" htmlFor="invitationCode">
            {t('auth.passwordSet.invitationCode')}
          </label>
          <input
            id="invitationCode"
            className="field__control"
            type="text"
            autoComplete="one-time-code"
            aria-invalid={errors.invitationCode ? 'true' : 'false'}
            aria-describedby={
              errors.invitationCode ? 'invitationCode-error' : undefined
            }
            {...register('invitationCode', {
              required: t('auth.passwordSet.invitationCodeRequired'),
            })}
          />
          {errors.invitationCode ? (
            <p className="field__error" id="invitationCode-error" role="alert">
              {errors.invitationCode.message}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="newPassword">
            {t('auth.passwordSet.newPassword')}
          </label>
          <input
            id="newPassword"
            className="field__control"
            type="password"
            autoComplete="new-password"
            aria-invalid={errors.newPassword ? 'true' : 'false'}
            aria-describedby={errors.newPassword ? 'newPassword-error' : undefined}
            {...register('newPassword', {
              required: t('auth.passwordSet.newPasswordRequired'),
              minLength: {
                value: 12,
                message: t('auth.passwordStrength.hint'),
              },
            })}
          />
          {errors.newPassword ? (
            <p className="field__error" id="newPassword-error" role="alert">
              {errors.newPassword.message}
            </p>
          ) : null}
          <PasswordStrengthMeter password={newPassword} />
        </div>

        <div className="field">
          <label className="field__label" htmlFor="confirmPassword">
            {t('auth.passwordSet.confirmPassword')}
          </label>
          <input
            id="confirmPassword"
            className="field__control"
            type="password"
            autoComplete="new-password"
            aria-invalid={errors.confirmPassword ? 'true' : 'false'}
            aria-describedby={
              errors.confirmPassword ? 'confirmPassword-error' : undefined
            }
            {...register('confirmPassword', {
              required: t('auth.passwordSet.confirmPasswordRequired'),
              validate: (value) =>
                value === newPassword || t('auth.passwordSet.mismatch'),
            })}
          />
          {errors.confirmPassword ? (
            <p className="field__error" id="confirmPassword-error" role="alert">
              {errors.confirmPassword.message}
            </p>
          ) : null}
        </div>

        {serverError ? (
          <div className="notice notice--danger" role="alert">
            <p className="notice__body mt-0">{serverError}</p>
          </div>
        ) : null}

        <button type="submit" className="btn btn--primary btn--block" disabled={isSubmitting}>
          {isSubmitting ? t('app.loading') : t('auth.passwordSet.submit')}
        </button>
      </form>
    </AuthCard>
  );
}
