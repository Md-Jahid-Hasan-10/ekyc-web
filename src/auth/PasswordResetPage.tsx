import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { resetPassword } from '@/api/authApi';
import { ApiError } from '@/api/client';
import { useTranslation } from '@/i18n';
import { AuthCard } from '@/layout/AppShell';
import { PasswordField } from '@/components/PasswordField';
import { PasswordStrengthMeter } from './PasswordStrength';

/**
 * The password-reset page — the way back in for somebody who cannot sign in.
 *
 * <p><strong>THE RESET KEY IS THE CREDENTIAL, AND IT COMES FROM A PERSON, NOT FROM A
 * MAILBOX.</strong> The platform has no email provider yet, and the operational model is
 * that everybody is looked after by the tier above them: the platform administrator looks
 * after the banks, and a bank's administrator looks after its own makers and checkers. So
 * the key is issued by an administrator and handed over in person, and this page is where
 * it is spent.
 *
 * <p><strong>WHY THE INSTRUCTIONS ARE ROLE-SPECIFIC.</strong> The person who needs a key
 * knows who they are, and the two tiers ask different things of them: a tenant
 * administrator asks the platform, and a maker or a checker asks their own bank's
 * administrator. The page says both, because the page cannot ask the visitor which one
 * they are — there is no session, and asking would be asking for something that proves
 * nothing.
 *
 * <p><strong>AND WHY THE KEY FIELD IS NOT A PASSWORD FIELD.</strong> The key is not a
 * secret the person chose; it is a secret they were GIVEN, and they may well have it in a
 * message, in a note, or on a slip of paper. It is a plain text field with a paste
 * allowed, so a person who copied it can paste it. The two PASSWORD fields below it are
 * the person's own choice, and those refuse pasted text — they are the ones where a
 * pasted password is a sign of a password that is already written down somewhere.
 */
interface PasswordResetForm {
  resetToken: string;
  newPassword: string;
  confirmPassword: string;
}

export function PasswordResetPage() {
  const { t } = useTranslation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PasswordResetForm>({
    mode: 'onBlur',
    defaultValues: { resetToken: '', newPassword: '', confirmPassword: '' },
  });

  const newPassword = watch('newPassword');

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await resetPassword({
        resetToken: values.resetToken,
        newPassword: values.newPassword,
      });

      // The key is consumed by the reset — it can never be spent again. So the page
      // cannot offer "try another key" on this success: there is nothing to try.
      setResetDone(true);
    } catch (caught) {
      if (caught instanceof ApiError) {
        // THE CODE THE SERVER ACTUALLY SENDS.
        //
        // The API answers a refused key with `auth.invalid_credentials` — the same code
        // it uses for a wrong password. That is deliberate on the server's part: saying
        // "this key is unknown", "this key is expired" and "this key was already used"
        // would tell an attacker whether a key they made up was well-formed. So the page
        // cannot tell them apart either, and it says the one thing that is true of all
        // three: go and ask for a new one.
        setServerError(
          caught.is('auth.invalid_credentials')
            ? t('auth.passwordReset.invalidKey')
            : caught.message,
        );
        return;
      }
      setServerError(t('common.unknownError'));
    }
  });

  if (resetDone) {
    return (
      <AuthCard>
        <h1 className="text-2xl font-bold text-ink-900">
          {t('auth.passwordReset.doneTitle')}
        </h1>
        <p className="mt-1 text-sm text-ink-600">{t('auth.passwordReset.doneBody')}</p>

        {/*
          THE WAY TO SIGN IN.

          <p><strong>WHY IT IS HERE AND NOT A BUTTON.</strong> A real link can be opened in
          a new tab, bookmarked, and reached with the browser's back button — which a
          button that navigates with JavaScript cannot. And the person who has just reset
          their password wants to sign in, so signing in is the next thing.
        */}
        <p className="mt-5 text-center text-sm text-ink-600">
          <Link to="/auth/login" className="font-semibold text-brand-800 underline">
            {t('auth.passwordReset.signInLink')}
          </Link>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <h1 className="text-2xl font-bold text-ink-900">{t('auth.passwordReset.title')}</h1>
      <p className="mt-1 text-sm text-ink-600">{t('auth.passwordReset.description')}</p>

      {/*
        THE ROLE-SPECIFIC INSTRUCTIONS.

        <p><strong>WHY BOTH TIERS ARE NAMED.</strong> The page cannot ask who is asking,
        because there is no session and no address — the key alone is the credential, and
        asking for an address would be asking for something that proves nothing while
        making the page harder to use. So both instructions are shown, and the reader
        finds their own.
      */}
      <div className="mt-4 rounded-lg border border-ink-200 bg-ink-50 p-4 text-sm text-ink-700">
        <p className="font-semibold text-ink-900">
          {t('auth.passwordReset.whoHasTheKey')}
        </p>
        <ul className="mt-2 list-disc flex flex-col gap-1 pl-5">
          <li>{t('auth.passwordReset.tenantAdminInstruction')}</li>
          <li>{t('auth.passwordReset.staffInstruction')}</li>
        </ul>
      </div>

      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-5">
        <div className="field">
          <label className="field__label" htmlFor="resetToken">
            {t('auth.passwordReset.key')}
          </label>
          {/*
            THE KEY IS A PLAIN TEXT FIELD, AND PASTING IS ALLOWED.

            <p><strong>WHY THIS IS NOT A {@code PasswordField}.</strong> The key was given
            to this person by an administrator, so it is very likely sitting in a message
            or on a slip of paper, and the person will copy it rather than type it. A
            field that refused the paste would make the normal way of using this page
            impossible.

            <p>And the paste-blocking rule is about PASSWORDS, not about every secret:
            the point of refusing a pasted password is that a password which has been
            pasted somewhere is a password that has been written down. A reset key is
            already written down — the administrator wrote it down to hand it over.
          */}
          <input
            id="resetToken"
            className="field__control"
            type="text"
            autoComplete="one-time-code"
            spellCheck={false}
            autoCapitalize="none"
            aria-invalid={errors.resetToken ? 'true' : 'false'}
            aria-describedby={errors.resetToken ? 'resetToken-error' : undefined}
            {...register('resetToken', {
              required: t('auth.passwordReset.keyRequired'),
            })}
          />
          {errors.resetToken ? (
            <p className="field__error" id="resetToken-error" role="alert">
              {errors.resetToken.message}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="newPassword">
            {t('auth.passwordReset.newPassword')}
          </label>
          <PasswordField
            id="newPassword"
            autoComplete="new-password"
            aria-invalid={errors.newPassword ? 'true' : 'false'}
            aria-describedby={errors.newPassword ? 'newPassword-error' : undefined}
            blockPaste
            registration={register('newPassword', {
              required: t('auth.passwordReset.newPasswordRequired'),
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
            {t('auth.passwordReset.confirmPassword')}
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
              required: t('auth.passwordReset.confirmPasswordRequired'),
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
          {isSubmitting ? t('app.loading') : t('auth.passwordReset.submit')}
        </button>
      </form>

      <div className="mt-5 flex flex-col items-center gap-2 text-center text-sm text-ink-600">
        <Link to="/auth/login" className="font-semibold text-brand-800 underline">
          {t('auth.passwordReset.signInLink')}
        </Link>
      </div>
    </AuthCard>
  );
}
