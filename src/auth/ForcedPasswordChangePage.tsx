import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { changePassword } from '@/api/authApi';
import { ApiError } from '@/api/client';
import { useTranslation } from '@/i18n';
import { AuthCard } from '@/layout/AppShell';
import { PasswordField } from '@/components/PasswordField';
import { useStaffStore } from '@/stores/staffStore';
import { landingFor } from './landingFor';
import { PasswordStrengthMeter } from './PasswordStrength';

/**
 * The forced password-change page.
 *
 * <p><strong>Why this page exists at all.</strong> A staff user whose
 * {@code mustChangePassword} flag is set may reach THIS route and nothing else. The router
 * redirects every other route back here. The user is signed in — they have a valid access
 * token — but the account is not usable until the password is changed.
 *
 * <p><strong>Why the page does not let the user out.</strong> There is no "skip" and no
 * sign-out link. The page is the whole world for this user, and that is deliberate: every
 * route away from it is blocked anyway, and a link that goes nowhere is a broken promise.
 */
interface PasswordChangeForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export function ForcedPasswordChangePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const roles = useStaffStore((state) => state.roles);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PasswordChangeForm>({
    mode: 'onBlur',
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const newPassword = watch('newPassword');

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        // THE CONFIRMATION GOES TOO. The form already refuses a mismatch, but the form
        // is the CLIENT and the client is not the security boundary — the server
        // compares the pair as well.
        confirmPassword: values.confirmPassword,
      });

      // The flag is cleared server-side. The staff token is still valid — the server does
      // not invalidate it — so the user goes straight to the console their role opens.
      //
      // THE ROLE DECIDES, NOT A HARD-CODED PATH. A platform administrator who changes
      // their password must land on the platform console, not on the reviewer queue —
      // which they are not allowed to open, and which would bounce them again.
      navigate(landingFor(roles), { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError) {
        setServerError(
          // THE DEDICATED CODE FIRST, AND THE OLD ONE STILL.
          //
          // <p>The server now answers a wrong current password with
          // `auth.wrong_current_password`, because the caller has already proved who
          // they are and the two failures need different remedies. The generic
          // `auth.invalid_credentials` is still checked, because a revoked or expired
          // token also lands here — and for that one the user genuinely has to sign in
          // again, which the global 401 handler takes care of.
          caught.is('auth.wrong_current_password') ||
            caught.is('auth.invalid_credentials')
            ? t('auth.passwordChange.wrongCurrent')
            : caught.message,
        );
        return;
      }
      setServerError(t('common.unknownError'));
    }
  });

  return (
    <AuthCard>
      <h1 className="text-2xl font-bold text-ink-900">{t('auth.passwordChange.title')}</h1>
      <p className="mt-1 text-sm text-ink-600">{t('auth.passwordChange.description')}</p>

      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-5">
        <div className="field">
          <label className="field__label" htmlFor="currentPassword">
            {t('auth.passwordChange.currentPassword')}
          </label>
          <PasswordField
            id="currentPassword"
            autoComplete="current-password"
            aria-invalid={errors.currentPassword ? 'true' : 'false'}
            aria-describedby={
              errors.currentPassword ? 'currentPassword-error' : undefined
            }
            blockPaste
            registration={register('currentPassword', {
              required: t('auth.passwordChange.currentPasswordRequired'),
            })}
          />
          {errors.currentPassword ? (
            <p className="field__error" id="currentPassword-error" role="alert">
              {errors.currentPassword.message}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="newPassword">
            {t('auth.passwordChange.newPassword')}
          </label>
          <PasswordField
            id="newPassword"
            autoComplete="new-password"
            aria-invalid={errors.newPassword ? 'true' : 'false'}
            aria-describedby={errors.newPassword ? 'newPassword-error' : undefined}
            blockPaste
            registration={register('newPassword', {
              required: t('auth.passwordChange.newPasswordRequired'),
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
            {t('auth.passwordChange.confirmPassword')}
          </label>
          <PasswordField
            id="confirmPassword"
            autoComplete="new-password"
            aria-invalid={errors.confirmPassword ? 'true' : 'false'}
            aria-describedby={
              errors.confirmPassword ? 'confirmPassword-error' : undefined
            }
            blockPaste
            registration={register('confirmPassword', {
              required: t('auth.passwordChange.confirmPasswordRequired'),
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
          {isSubmitting ? t('app.loading') : t('auth.passwordChange.submit')}
        </button>
      </form>
    </AuthCard>
  );
}
