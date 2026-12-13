import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { tenantSignUp } from '@/api/authApi';
import { ApiError, setStaffEmail, setStaffRefreshToken, storeToken } from '@/api/client';
import { useTranslation } from '@/i18n';
import { AuthCard } from '@/layout/AppShell';
import { useStaffStore } from '@/stores/staffStore';
import { landingFor } from './landingFor';
import { PasswordStrengthMeter } from './PasswordStrength';

/**
 * The bank administrator's sign-up page — an address and a password, and no code.
 *
 * <p><strong>WHO THIS PAGE IS FOR, AND WHO IT IS NOT FOR.</strong> This is the page for
 * the administrator of a bank that the platform has just created. The platform
 * administrator typed their address when the bank was created, and that registration is
 * the whole proof — so the address identifies the bank, and the administrator proves they
 * own it by choosing a password.
 *
 * <p>It is NOT the page for a maker or a checker. Those are added by the bank's own
 * administrator, by invitation, and they carry a token that names their tenant. A second
 * page for them, with a code, is on {@code /auth/password-set}.
 *
 * <p><strong>WHY THE CODE-FREE ROUTE EXISTS AND IS NOT THE INVITATION ROUTE.</strong> The
 * two populations have genuinely different proofs: a staff invitation's TOKEN is what
 * names the tenant, while a bank administrator's ADDRESS is. One route that served both
 * would have to work out which case it was from the shape of the request — and a page
 * that served both would ask a bank administrator to carry a code between two screens,
 * which is one more secret between them and their own bank.
 *
 * <p><strong>THE REFUSAL IS DELIBERATELY VAGUE, AND THAT IS THE SERVER'S DECISION, NOT
 * OURS.</strong> The server answers an address that is not a pending administrator, and
 * one that is pending at two banks, with the SAME generic error a wrong password
 * produces. So this page shows the same message for all three. It could not do better
 * anyway: the server does not say which case it was, and a page that guessed would be
 * telling the user something the server deliberately withheld — which addresses
 * administer which banks.
 *
 * <p><strong>AND THE PAGE DOES NOT ASK WHICH BANK.</strong> The administrator is not told
 * which bank they administer; they are told their own address. Asking them for a bank
 * code as well would be asking them to know something the platform already knows.
 */
interface TenantSignUpForm {
  email: string;
  newPassword: string;
  confirmPassword: string;
}

export function TenantSignUpPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<TenantSignUpForm>({
    mode: 'onBlur',
    defaultValues: { email: '', newPassword: '', confirmPassword: '' },
  });

  const newPassword = watch('newPassword');

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const response = await tenantSignUp({
        email: values.email,
        password: values.newPassword,
      });

      storeToken('staff', response.accessToken);

      // THE REFRESH TOKEN IS HELD TOO, because it is the only credential the server can
      // actually REVOKE. An administrator without one would have a session they could
      // not sign out of.
      setStaffRefreshToken(response.refreshToken ?? null);

      // The address is stored durably too — the server's refresh response does not repeat
      // it, and a session restored after a reload needs it.
      setStaffEmail(response.email ?? values.email);

      // THE ROLE DECIDES THE DESTINATION, and the server is the one that says it — the
      // request has no role field, so there is nothing for the client to argue with.
      useStaffStore.getState().signIn({
        email: response.email ?? values.email,
        roles: response.roles ?? [],
      });

      if (response.mustChangePassword) {
        navigate('/auth/password-change', { replace: true });
        return;
      }

      navigate(landingFor(response.roles ?? []), { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError) {
        // THE SAME GENERIC MESSAGE FOR EVERY REFUSAL. The server sends
        // `auth.invalid_credentials` for an address that is not a pending administrator,
        // for one that is pending at two banks, and for a weak password's sibling — and
        // it does not distinguish them. So neither does this page. A page that said
        // "that address is not a bank administrator" would be an enumeration oracle
        // wearing a helpful hat.
        setServerError(
          caught.is('auth.invalid_credentials')
            ? t('auth.tenantSignUp.refused')
            : caught.message,
        );
        return;
      }
      setServerError(t('common.unknownError'));
    }
  });

  return (
    <AuthCard>
      <h1 className="text-2xl font-bold text-ink-900">{t('auth.tenantSignUp.title')}</h1>
      <p className="mt-1 text-sm text-ink-600">{t('auth.tenantSignUp.description')}</p>

      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-5">
        <div className="field">
          <label className="field__label" htmlFor="email">
            {t('auth.tenantSignUp.email')}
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
              required: t('auth.tenantSignUp.emailRequired'),
            })}
          />
          {errors.email ? (
            <p className="field__error" id="email-error" role="alert">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="newPassword">
            {t('auth.tenantSignUp.newPassword')}
          </label>
          <input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            className="field__control"
            aria-invalid={errors.newPassword ? 'true' : 'false'}
            aria-describedby={errors.newPassword ? 'newPassword-error' : undefined}
            {...register('newPassword', {
              required: t('auth.tenantSignUp.newPasswordRequired'),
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
            {t('auth.tenantSignUp.confirmPassword')}
          </label>
          <input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            className="field__control"
            aria-invalid={errors.confirmPassword ? 'true' : 'false'}
            aria-describedby={
              errors.confirmPassword ? 'confirmPassword-error' : undefined
            }
            {...register('confirmPassword', {
              required: t('auth.tenantSignUp.confirmPasswordRequired'),
              validate: (value) =>
                value === newPassword || t('auth.tenantSignUp.mismatch'),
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
          {isSubmitting ? t('app.loading') : t('auth.tenantSignUp.submit')}
        </button>
      </form>

      {/*
       * THE TWO WAYS OUT, BOTH OF THEM REAL LINKS.
       *
       * <p><strong>WHY BACK TO SIGNING IN.</strong> A person who has been working at the
       * bank for a year can land here by mistake — a stale bookmark, a colleague's link.
       * Without a way out they are stuck on a form that will refuse them, and the page
       * never mentions that signing in is the other thing one can do here.
       *
       * <p><strong>AND WHY TO THE INVITATION PAGE.</strong> A MAKER or a CHECKER invited
       * by the bank administrator arrives with a code, not with a registered address —
       * and this page would refuse them, because their address is not a pending
       * administrator. They need the other door, so this page points at it.
       *
       * <p><strong>AND THEY ARE LINKS, NOT BUTTONS.</strong> A link points at a route, so
       * it can be opened in a new tab, shared, and reached by the browser's back button —
       * none of which a button that navigates with JavaScript can do.
       */}
      <div className="mt-5 flex flex-col items-center gap-2 text-center text-sm text-ink-600">
        <Link to="/auth/login" className="font-semibold text-brand-800 underline">
          {t('auth.tenantSignUp.signInLink')}
        </Link>
        <Link to="/auth/password-set" className="font-semibold text-brand-800 underline">
          {t('auth.tenantSignUp.invitationLink')}
        </Link>
      </div>
    </AuthCard>
  );
}
