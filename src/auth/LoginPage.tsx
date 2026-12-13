import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { login } from '@/api/authApi';
import { ApiError } from '@/api/client';
import { setStaffEmail, setStaffRefreshToken, storeToken } from '@/api/client';
import { useTranslation } from '@/i18n';
import { AuthCard } from '@/layout/AppShell';
import { landingFor, LANDINGS } from '@/auth/landingFor';
import { useStaffStore } from '@/stores/staffStore';

/**
 * The staff sign-in page.
 *
 * <p><strong>ONE PAGE, AND THE ROLE DECIDES WHERE THE USER LANDS.</strong> The platform
 * admin goes to the platform console, a tenant admin to the tenant console, and a maker or
 * checker to the reviewer queue. The map lives in {@link landingFor}, which the router's
 * guards also use — so the page and the guard can never disagree about who may open what.
 *
 * <p><strong>WHY THE PAGE DOES NOT DECIDE THE PASSWORD-CHANGE ROUTE.</strong> The server
 * returns {@code mustChangePassword}, and THAT is what decides. A client-side guess — "this
 * user has never logged in, so send them to password-set" — would be a second copy of a
 * rule the server owns, and it would be wrong for the users who have been invited but not
 * yet accepted, and for the ones whose flag was set by an administrator.
 *
 * <p><strong>WHY THERE IS NO TENANT FIELD.</strong> The API resolves the tenant from the
 * email address. Asking the user for it would be asking them to know something the platform
 * already knows — and the API would have to resolve the pair anyway.
 */
interface LoginForm {
  email: string;
  password: string;
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const signIn = useStaffStore((state) => state.signIn);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    mode: 'onBlur',
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const response = await login({
        email: values.email,
        password: values.password,
      });

      storeToken('staff', response.accessToken);

      // THE REFRESH TOKEN IS HELD TOO, because it is the only credential the server can
      // actually REVOKE. A sign-out that clears the browser but leaves the refresh token
      // alive is a sign-out that does not sign out.
      setStaffRefreshToken(response.refreshToken ?? null);

      // The address is stored durably too, because the server's REFRESH response does not
      // repeat it — and a session restored after a reload needs it to show who is signed
      // in. It is a display value, not a secret.
      setStaffEmail(response.email ?? values.email);

      // The identity is held in the store so the shell can draw the right navigation
      // without decoding the token. The ROLES are not a secret — the token is, and it
      // lives in the API client's own variable.
      signIn({ email: values.email, roles: response.roles ?? [] });

      if (response.mustChangePassword) {
        // The password-change route is the ONLY route this user may reach. The router
        // sends them back here if they try anything else.
        navigate(LANDINGS.passwordChange, { replace: true });
        return;
      }

      navigate(landingFor(response.roles ?? []), { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError) {
        // The message is for humans and may change; the CODE is the stable identifier.
        // The login failure message is deliberately generic — telling a caller whether
        // the email or the password was wrong tells an attacker which half to guess,
        // and an address that belongs to two banks is refused with the SAME message.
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
      <h1 className="text-2xl font-bold text-ink-900">{t('auth.login.title')}</h1>
      <p className="mt-1 text-sm text-ink-600">{t('auth.login.staffOnly')}</p>

      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-5">
        <div className="field">
          <label className="field__label" htmlFor="email">
            {t('auth.login.email')}
          </label>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            className="field__control"
            aria-invalid={errors.email ? 'true' : 'false'}
            aria-describedby={errors.email ? 'email-error' : undefined}
            {...register('email', {
              required: t('auth.login.emailRequired'),
            })}
          />
          {errors.email ? (
            <p className="field__error" id="email-error" role="alert">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="password">
            {t('auth.login.password')}
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            className="field__control"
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
          <div className="notice notice--danger" role="alert">
            <p className="notice__body mt-0">{serverError}</p>
          </div>
        ) : null}

        <button type="submit" className="btn btn--primary btn--block" disabled={isSubmitting}>
          {isSubmitting ? t('app.loading') : t('auth.login.submit')}
        </button>
      </form>

      {/*
       * THE WAY TO THE BANK-ADMINISTRATOR SIGN-UP PAGE.
       *
       * <p><strong>WHY THE ADMINISTRATOR NEEDS A LINK FROM HERE.</strong> The browser
       * starts everyone at the sign-in page, and a bank administrator has never signed in
       * — they have never had a password. Without this link their only route to the
       * sign-up page is a URL somebody has to tell them.
       *
       * <p><strong>AND IT POINTS AT THE ADMINISTRATOR'S PAGE, NOT THE INVITATION'S.</strong>
       * The administrator's proof is their ADDRESS — the platform registered it when the
       * bank was created — so their page asks for an address and a password and no code.
       * The invitation page is for a maker or a checker who was sent a token, and that
       * page links onward to the administrator's one.
       *
       * <p><strong>WHY IT IS BELOW THE FORM AND NOT BESIDE THE TITLE.</strong> It is the
       * secondary action on this page. A person who came here to sign in should see the
       * sign-in form first, and the alternative only if they recognise themselves in it.
       *
       * <p><strong>AND IT IS A REAL LINK.</strong> It points at a route, so it can be
       * opened in a new tab, shared, and reached by the browser's back button — which a
       * button that navigates with JavaScript cannot.
       */}
      <p className="mt-5 text-center text-sm text-ink-600">
        <Link to="/auth/tenant-signup" className="font-semibold text-brand-800 underline">
          {t('auth.login.signUpLink')}
        </Link>
      </p>
    </AuthCard>
  );
}
