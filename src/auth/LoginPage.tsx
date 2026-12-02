import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { login } from '@/api/authApi';
import { ApiError } from '@/api/client';
import { storeToken } from '@/api/client';
import { useTranslation } from '@/i18n';
import { AuthCard } from '@/layout/AppShell';

/**
 * The staff sign-in page.
 *
 * <p><strong>Why the page does not decide where to send the user.</strong> The server
 * returns {@code mustChangePassword}, and THAT is what decides. A client-side guess — "this
 * user has never logged in, so send them to password-set" — would be a second copy of a
 * rule the server owns, and it would be wrong for the users who have been invited but not
 * yet accepted, and for the ones whose flag was set by an administrator.
 */
interface LoginForm {
  username: string;
  password: string;
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    mode: 'onBlur',
    defaultValues: { username: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const response = await login({
        username: values.username,
        password: values.password,
      });

      storeToken('staff', response.accessToken);

      if (response.mustChangePassword) {
        // The password-change route is the ONLY route this user may reach. The router
        // sends them back here if they try anything else.
        navigate('/auth/password-change', { replace: true });
        return;
      }

      navigate('/review', { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError) {
        // The message is for humans and may change; the CODE is the stable identifier.
        // The login failure message is deliberately generic — telling a caller whether
        // the username or the password was wrong tells an attacker which half to guess.
        setServerError(
          caught.is('auth.invalid_credentials') ? t('auth.login.failed') : caught.message,
        );
        return;
      }
      setServerError(t('common.unknownError'));
    }
  });

  return (
    <AuthCard>
      <h1>{t('auth.login.title')}</h1>
      <p className="auth-card__note">{t('auth.login.staffOnly')}</p>

      <form onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="username">{t('auth.login.username')}</label>
          <input
            id="username"
            type="text"
            autoComplete="username"
            aria-invalid={errors.username ? 'true' : 'false'}
            aria-describedby={errors.username ? 'username-error' : undefined}
            {...register('username', {
              required: t('auth.login.usernameRequired'),
            })}
          />
          {errors.username ? (
            <p className="field__error" id="username-error" role="alert">
              {errors.username.message}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="password">{t('auth.login.password')}</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={errors.password ? 'true' : 'false'}
            aria-describedby={errors.password ? 'password-error' : undefined}
            {...register('password', {
              required: t('auth.login.passwordRequired'),
            })}
          />
          {errors.password ? (
            <p className="field__error" id="password-error" role="alert">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        {serverError ? (
          <p className="form-error" role="alert">
            {serverError}
          </p>
        ) : null}

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('app.loading') : t('auth.login.submit')}
        </button>
      </form>
    </AuthCard>
  );
}
