import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, Link } from 'react-router-dom';
import { setPassword } from '@/api/authApi';
import { ApiError, setStaffEmail, setStaffRefreshToken, storeToken } from '@/api/client';
import { useTranslation } from '@/i18n';
import { AuthCard } from '@/layout/AppShell';
import { useStaffStore } from '@/stores/staffStore';
import { landingFor } from './landingFor';
import { PasswordStrengthMeter } from './PasswordStrength';

/**
 * The password-set page — the tenant administrator's sign-up.
 *
 * <p><strong>Who this is for.</strong> Somebody who has been invited to a bank and has never
 * signed in. They have an invitation token from their administrator, and this page turns it
 * into a password of their own choosing AND a session they can use.
 *
 * <p><strong>WHY THE ACCEPTANCE RETURNS A SESSION.</strong> It used to return nothing. So
 * the invitee was left holding an account they could not enter: they had to go and type
 * their email and the password they had just chosen into the sign-in form, and the response
 * could not say who they were, so the client could not route them. A bank administrator who
 * had just accepted their own invitation arrived at a sign-in page with no idea which of
 * the three consoles to ask for.
 *
 * <p>So the acceptance issues the token pair, and the invitee lands in the console their
 * role opens — the SAME map the login page uses, so the two cannot disagree.
 *
 * <p><strong>WHY THE INVITATION TOKEN IS THE ONLY FIELD BESIDE THE NEW PASSWORD.</strong>
 * There is no temporary password. The invitation carries a token and the invitee chooses
 * their own password here, on a device they control — so there is no bank-generated secret
 * that had to be written down and handed over, and no password the invitee did not choose.
 */
interface PasswordSetForm {
  invitationToken: string;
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
    defaultValues: { invitationToken: '', newPassword: '', confirmPassword: '' },
  });

  const newPassword = watch('newPassword');

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const response = await setPassword({
        invitationToken: values.invitationToken,
        password: values.newPassword,
      });

      storeToken('staff', response.accessToken);

      // THE REFRESH TOKEN IS HELD TOO, because it is the only credential the server can
      // actually REVOKE. An invitee who never got one would have a session they could
      // not sign out of.
      setStaffRefreshToken(response.refreshToken ?? null);

      // The address is stored durably too — the server's refresh response does not repeat
      // it, and a session restored after a reload needs it.
      setStaffEmail(response.email ?? '');

      // THE ROLE DECIDES THE DESTINATION. The admin console has two tiers and the
      // reviewer queue is a third, and the same map serves both this page and the login
      // page — so a user who signs in and a user who signs up land in the same place.
      useStaffStore.getState().signIn({
        email: response.email ?? '',
        roles: response.roles,
      });

      if (response.mustChangePassword) {
        navigate('/auth/password-change', { replace: true });
        return;
      }

      navigate(landingFor(response.roles), { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError) {
        // THE CODE THE SERVER ACTUALLY SENDS.
        //
        // The API answers a refused invitation with `auth.invalid_credentials` — the same
        // code it uses for a wrong password, and the same code its filters use. That is
        // deliberate on the server's part: a message saying "this invitation is invalid"
        // would be an oracle, because an unknown token, a used token and an expired token
        // all mean "go and ask for a new one", and saying which of them it was would tell
        // an attacker whether a token they made up was well-formed.
        //
        // So the page checks for the code the server sends. It used to check for
        // `auth.invalid_invitation`, which the server has never sent — so the branch was
        // dead, and a refused invitation showed the raw English server message on a
        // Bangla page.
        setServerError(
          caught.is('auth.invalid_credentials') || caught.is('auth.invalid_invitation')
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
          <label className="field__label" htmlFor="invitationToken">
            {t('auth.passwordSet.invitationCode')}
          </label>
          <input
            id="invitationToken"
            className="field__control"
            type="text"
            autoComplete="one-time-code"
            aria-invalid={errors.invitationToken ? 'true' : 'false'}
            aria-describedby={
              errors.invitationToken ? 'invitationToken-error' : undefined
            }
            {...register('invitationToken', {
              required: t('auth.passwordSet.invitationCodeRequired'),
            })}
          />
          {errors.invitationToken ? (
            <p className="field__error" id="invitationToken-error" role="alert">
              {errors.invitationToken.message}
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

      {/*
       * THE TWO WAYS OUT, BOTH OF THEM REAL LINKS.
       *
       * <p><strong>WHY BACK TO SIGNING IN.</strong> Somebody who already has a password can
       * land on this page by mistake — a stale link, a bookmark, a colleague's invitation
       * email. Without a way out they are stuck: the form refuses a code they do not
       * have, and the page never mentions that signing in is the other thing one can do
       * here.
       *
       * <p><strong>AND WHY TO THE BANK-ADMINISTRATOR PAGE.</strong> The platform
       * administrator types a bank administrator's address when the bank is created —
       * there is no code for that person at all. So a bank administrator who guessed
       * wrong and landed here would be stuck, because the code they need does not exist.
       * Their page is one link away.
       */}
      <div className="mt-5 flex flex-col items-center gap-2 text-center text-sm text-ink-600">
        <Link to="/auth/login" className="font-semibold text-brand-800 underline">
          {t('auth.passwordSet.signInLink')}
        </Link>
        <Link to="/auth/tenant-signup" className="font-semibold text-brand-800 underline">
          {t('auth.passwordSet.tenantAdminLink')}
        </Link>
      </div>
    </AuthCard>
  );
}
