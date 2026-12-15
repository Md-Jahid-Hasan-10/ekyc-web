import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { changePassword } from '@/api/authApi';
import { ApiError } from '@/api/client';
import { PasswordField } from '@/components/PasswordField';
import { PasswordStrengthMeter } from '@/auth/PasswordStrength';
import { useStaffStore } from '@/stores/staffStore';

/**
 * THE SETTINGS PAGE.
 *
 * <p><strong>ONE PAGE, AND IT IS THE SAME PAGE FOR EVERY ROLE.</strong> The four staff
 * roles — platform administrator, tenant administrator, maker and checker — all have the
 * same ONE thing to change about themselves, and it is their own password. The platform
 * administrator's page is not the tenant administrator's page with a different heading:
 * there is nothing else a person can change about their own account, so the page is the
 * same page.
 *
 * <p><strong>AND IT IS AT THE ROOT, NOT UNDER THE ADMIN CONSOLE.</strong> The admin
 * console bounces a maker or a checker to the review queue — a maker has no admin console
 * at all — so a settings page under {@code /admin} would be unreachable for two of the
 * four roles this page is for. So the route is at {@code /settings}, beside the review
 * queue rather than inside the console.
 *
 * <p><strong>THE PASSWORD FIELDS ARE THE SHARED COMPONENT, NOT THREE COPIES.</strong>
 * All three fields use {@link PasswordField}, which gives them the show/hide toggle, the
 * refusal of pasted text, the masked default, and the value that survives a toggle. Three
 * copies of that markup is how one of them ends up with the toggle and the other two
 * without it.
 *
 * <p><strong>THE CONFIRMATION IS CHECKED TWICE, AND THAT IS NOT REDUNDANT.</strong> The
 * form compares the two fields so a mistyped password is caught AT THE FIELD. The server
 * compares them too, because the form is the client and the client is not the security
 * boundary. The form's check is a kindness; the server's is the rule.
 */
interface ChangePasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

/**
 * The settings page.
 */
export function SettingsPage() {
  const { t } = useTranslation();
  const roles = useStaffStore((state) => state.roles);
  const email = useStaffStore((state) => state.email);
  const roleLabel = useStaffStore((state) => state.roleLabel);

  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordForm>({
    mode: 'onBlur',
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const newPassword = watch('newPassword');

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    setSaved(false);
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
      });

      /*
       * THE FIELDS ARE CLEARED AFTER A SUCCESS, AND THE SUCCESS IS SHOWN.
       *
       * <p>The new password must not sit in the form after it has been set: the form
       * would be holding a live credential in plain text in the DOM, on a shared branch
       * machine, in a tab the user is about to navigate away from. And the user needs to
       * know that it WORKED — a form that clears itself with no message reads as a form
       * that failed.
       */
      reset();
      setSaved(true);
    } catch (caught) {
      if (caught instanceof ApiError) {
        setServerError(
          /*
           * THE DEDICATED CODE, AND THEN THE OLD ONE.
           *
           * <p>The server answers a wrong current password with
           * `auth.wrong_current_password` — its own code, because the caller has already
           * proved who they are and the two failures need different remedies. The generic
           * `auth.invalid_credentials` is still handled, because a revoked token lands
           * there too, and for that one the global 401 handler takes the user to the
           * login page.
           */
          caught.is('auth.wrong_current_password')
            ? t('settings.password.wrongCurrent')
            : caught.is('auth.password_confirmation_mismatch')
              ? t('settings.password.mismatch')
              : caught.is('auth.weak_password')
                ? /*
                 * THE POLICY VIOLATION, WITH THE SERVER'S OWN WORDS.
                 *
                 * <p>The server reports WHAT is wrong — "at least 12 characters", "not a
                 * single repeated character" — and it is the server that decides, so its
                 * words are shown rather than the client's guess at them.
                 */
                typeof caught.details.violation === 'string'
                ? caught.details.violation
                : t('settings.password.policy')
                : caught.message,
        );
        return;
      }
      setServerError(t('common.unknownError'));
    }
  });

  return (
    <div className="mx-auto w-full max-w-2xl">
      <h1 className="text-2xl font-bold text-ink-900">{t('settings.title')}</h1>
      <p className="mt-1 text-sm text-ink-600">{t('settings.description')}</p>

      {/*
        THE ACCOUNT SUMMARY.
        <p><strong>WHAT IS KNOWN IS SHOWN, AND WHAT IS NOT KNOWN IS NOT INVENTED.</p>
        The address is the login response's, and the role label is the current-user
        endpoint's. A platform administrator works for every bank, so there is no bank
        name to name here — so none is drawn.
      */}
      <section
        className="mt-6 rounded-2xl border border-ink-200 bg-white p-5 shadow-sm"
        aria-labelledby="settings-account-heading"
      >
        <h2
          id="settings-account-heading"
          className="text-base font-semibold text-ink-900"
        >
          {t('settings.account.title')}
        </h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-ink-600">{t('settings.account.email')}</dt>
          <dd className="font-medium text-ink-900">
            {email ?? t('settings.account.unknown')}
          </dd>
          <dt className="text-ink-600">{t('settings.account.role')}</dt>
          <dd className="font-medium text-ink-900">
            {roleLabel ?? (roles.length > 0 ? roles.join(', ') : t('settings.account.unknown'))}
          </dd>
        </dl>
      </section>

      {/*
        THE CHANGE-PASSWORD SECTION.
        <p><strong>THE SECTION IS ITS OWN CARD, BECAUSE IT IS ITS OWN JOB.</strong> The
        account summary above is a read; this is a write, and the two do not belong in the
        same form.
      */}
      <section
        className="mt-6 rounded-2xl border border-ink-200 bg-white p-5 shadow-sm"
        aria-labelledby="settings-password-heading"
      >
        <h2
          id="settings-password-heading"
          className="text-base font-semibold text-ink-900"
        >
          {t('settings.password.title')}
        </h2>
        <p className="mt-1 text-sm text-ink-600">{t('settings.password.description')}</p>

        {/*
          THE SUCCESS NOTICE.
          <p><strong>IT IS A LIVE REGION, BECAUSE IT IS CONFIRMATION RATHER THAN
          DECORATION.</strong> A person who has just pressed the button is looking at the
          button, not at the top of the form; the message has to be announced, not merely
          drawn.
        */}
        {saved ? (
          <div className="notice notice--success mt-4" role="status" aria-live="polite">
            <p className="notice__body mt-0">{t('settings.password.success')}</p>
          </div>
        ) : null}

        <form onSubmit={onSubmit} noValidate className="mt-5 flex flex-col gap-5">
          <div className="field">
            <label className="field__label" htmlFor="currentPassword">
              {t('settings.password.currentPassword')}
            </label>
            <PasswordField
              id="currentPassword"
              autoComplete="current-password"
              aria-invalid={errors.currentPassword ? 'true' : 'false'}
              aria-describedby={errors.currentPassword ? 'currentPassword-error' : undefined}
              blockPaste
              registration={register('currentPassword', {
                required: t('settings.password.currentPasswordRequired'),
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
              {t('settings.password.newPassword')}
            </label>
            <PasswordField
              id="newPassword"
              autoComplete="new-password"
              aria-invalid={errors.newPassword ? 'true' : 'false'}
              aria-describedby={errors.newPassword ? 'newPassword-error' : undefined}
              blockPaste
              registration={register('newPassword', {
                required: t('settings.password.newPasswordRequired'),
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
              {t('settings.password.confirmPassword')}
            </label>
            <PasswordField
              id="confirmPassword"
              autoComplete="new-password"
              aria-invalid={errors.confirmPassword ? 'true' : 'false'}
              aria-describedby={errors.confirmPassword ? 'confirmPassword-error' : undefined}
              blockPaste
              registration={register('confirmPassword', {
                required: t('settings.password.confirmPasswordRequired'),
                validate: (value) => value === newPassword || t('settings.password.mismatch'),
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

          <div>
            <button type="submit" className="btn btn--primary" disabled={isSubmitting}>
              {isSubmitting ? t('app.loading') : t('settings.password.submit')}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default SettingsPage;
