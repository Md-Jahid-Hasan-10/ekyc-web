import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { translateErrorCode } from '@/i18n/errorMessages';
import { useContinueJourney } from '@/hooks/useContinueJourney';
import { ApiError } from '@/api/client';
import { clearPendingResumePhone, setPendingResumePhone } from './resumePhone';

/**
 * The resume steps — the "come back later" path.
 *
 * <p><strong>Why this exists at all.</strong> A customer's session expires when they take
 * too long, when their network drops, or when they close the tab. The alternatives are
 * "log in again" — which they cannot, because they never logged in — and "start over",
 * which throws away the work they have already done. The resume path is the answer, and
 * it works on the phone number the bank already knows.
 *
 * <p><strong>WHY THERE IS ONE WAY IN, AND NOT THREE.</strong> The panel used to offer a
 * resume LINK ("Continue your verification"), an OTP on its own ("Verification code"), and
 * a phone number plus an OTP ("Resume application"). Measured against the running API,
 * the first two never worked: the client sent {@code {phone}} and {@code {otp}} to
 * {@code POST /verify/v1/resume}, and the server wants {@code {phoneNumber}} — so both
 * answers 400 with "phoneNumber is required". The OTP path was also pointed at a route
 * the server does not have; the server's own OTP route is
 * {@code POST /verify/v1/resume/verify}, and nothing called it.
 *
 * <p>So the two dead options were removed rather than repaired. The third one works, and
 * it works for the reason the others did not: it calls the routes the server actually
 * has ({@code /verify/v1/resume/continue/code} and {@code /verify/v1/resume/continue}),
 * and it sends the field names the server wants.
 *
 * <p><strong>AND THE HANDOFF LINK IS NOT THIS PANEL.</strong> The bank's handoff URL
 * ({@code /flow/{sessionId}?code=...}) is a different route — see
 * {@code HandoffPage} — and it is untouched by this change.
 *
 * <p><strong>WHY THE PATH IS TWO SCREENS AND NOT ONE FORM WITH BOTH FIELDS.</strong> The
 * code does not exist until the platform has sent it, and the platform sends it only when
 * the customer gives the number. So the number comes first, on its own screen; the code is
 * asked for on the next one. A single form with both fields would let a customer type a
 * code nobody sent them — and then refuse it, and tell them it was wrong, when the real
 * problem was that it had never been sent. The two screens are
 * {@link ResumePhoneStep} and {@link ResumeOtpStep}.
 */

/**
 * The first screen: the phone number, and the button that sends the code.
 *
 * <p><strong>WHY THE CODE IS SENT BY ITS OWN BUTTON AND NOT BY THE RESUME BUTTON.</strong>
 * The customer is going to press ONE button, and asking for the code behind it — silently,
 * on the first press — would make them wait for an SMS they did not ask for, and would
 * make the button do two things. So the send is its own action, and the customer decides
 * when it happens.
 *
 * <p><strong>AND WHY THIS SCREEN DOES NOT RESUME ANYTHING.</strong> There is no journey
 * to pick up until the code has been verified, and the code cannot be verified until it
 * has been sent. So this screen's only outcome is "the code has been sent", and the
 * customer is handed to the next screen — where the journey is picked up.
 *
 * @param onCodeSent called once the code has been sent, with the number it went to
 */
export function ResumePhoneStep({
  onCodeSent,
}: {
  onCodeSent?: (phone: string) => void;
}) {
  const { t } = useTranslation();
  const { requestCode, isRequestingCode } = useContinueJourney();

  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);

  /**
   * Sends the code to the number the customer typed.
   *
   * <p><strong>WHY THE NUMBER IS REMEMBERED HERE AND NOT ON THE SECOND SCREEN.</strong>
   * The second screen needs the number to verify the code against. It cannot be carried
   * in the URL and it must not be written to disk — see {@code resumePhone} for the
   * whole argument. So the number is held in memory between the two screens, and it is
   * cleared as soon as the journey is picked up.
   */
  const sendCode = async () => {
    setError(null);
    try {
      await requestCode(phone);
      setPendingResumePhone(phone);
      onCodeSent?.(phone.trim());
    } catch {
      setError(t('common.error'));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-bold text-ink-900">{t('flow.resumeContinue.phoneTitle')}</h2>

      <p className="text-sm text-ink-600">{t('flow.resumeContinue.phoneHint')}</p>

      <div className="field">
        <label className="field__label" htmlFor="continuePhone">
          {t('common.phone')}
        </label>
        <input
          id="continuePhone"
          className="field__control"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
      </div>

      <button
        type="button"
        className="btn btn--primary btn--block"
        disabled={isRequestingCode || phone.trim() === ''}
        onClick={() => void sendCode()}
      >
        {t('flow.resumeContinue.sendOtp')}
      </button>

      {error !== null ? (
        <p className="text-sm text-danger-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The second screen: the code, and the button that picks the journey back up.
 *
 * <p><strong>WHY IT IS ITS OWN COMPONENT AND NOT A BRANCH OF THE PANEL.</strong> It
 * carries its own step, its own in-flight state and its own error handling, and the
 * panel above carries none of that. Folding it in would mean every branch of the panel
 * grew a second phone field and a second code field, and the branch that uses neither
 * would carry them anyway.
 *
 * <p><strong>AND WHY THE NUMBER IS NOT A FIELD ON THIS SCREEN.</strong> The customer
 * has already given it, and the code was sent to it. Asking again would be a second
 * chance to mistype the number — and a customer who mistypes it here is told their code
 * is wrong when the real fault is the number. So the number is read from memory and
 * shown as a reminder, not asked for.
 *
 * <p><strong>AND WHY THERE IS A WAY BACK TO THE NUMBER.</strong> The number may have
 * been mistyped on the first screen — and the code then never arrives, and the customer
 * is left waiting for an SMS that was sent to a number that is not theirs. Without a way
 * back, that customer has no recovery short of clearing their browser and starting over.
 * So there is a link that takes them back to the number screen.
 *
 * @param phone the number the code was sent to, if the caller knows it
 * @param onResumed called once the journey has been picked up
 * @param onBack called when the customer asks to change the number
 */
export function ResumeOtpStep({
  phone,
  onResumed,
  onBack,
}: {
  phone?: string;
  onResumed: () => void;
  onBack?: () => void;
}) {
  const { t, locale, numeral } = useTranslation();
  const { continueJourney, isContinuing } = useContinueJourney();

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Whether the bank ALREADY HOLDS this application. A boolean, and not the status
  // string — see the note where it is set.
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  /**
   * The number the code was sent to.
   *
   * <p><strong>WHY IT IS FALL BACK TO THE CALLER'S.</strong> The in-memory holder is
   * empty when the customer arrives straight at this screen — a reload, or a bookmarked
   * URL — and the caller may know the number from elsewhere. Neither is a reason to
   * refuse the customer a way in: the server will refuse a code sent to a different
   * number anyway, and it says so clearly.
   */
  const target = phone?.trim() ?? '';

  const submit = async () => {
    setError(null);
    try {
      await continueJourney(target, code);
      // The number has done its work. It is not held any longer than it needs to be.
      clearPendingResumePhone();
      onResumed();
    } catch (caught) {
      // AN ALREADY-SUBMITTED APPLICATION IS NOT AN ERROR. It is a FACT about the
      // customer's journey, and the fact is that the bank has their application and the
      // customer may not change it.
      //
      // So it is shown as the CONFIRMATION — the same thank-you the customer saw when
      // they submitted — carrying the status, and the journey is NOT reopened. Showing
      // it as a red error would tell a customer their application had failed, when it
      // has not failed at all: it is sitting with the bank.
      if (caught instanceof ApiError && caught.is('session.resume_already_submitted')) {
        // THE SERVER HAS SAID THE APPLICATION IS WITH THE BANK, AND THAT IS THE FACT
        // THE SCREEN IS ABOUT. The STATUS IS NOT SHOWN.
        //
        // <p><strong>WHY THE STATUS IS NOT WHAT TURNS THE SCREEN ON.</strong> Gating the
        // thank-you on the status string meant that a server which named the code but
        // carried no status fell back to the resume FORM — so a customer whose
        // application was sitting with the bank was shown "Continue your verification"
        // again, which is the opposite of what happened. The CODE alone says the
        // application cannot be reopened, and that is enough to replace the form.
        //
        // <p><strong>AND WHY THE STATUS IS NOT SHOWN AT ALL.</strong> It is the bank's
        // internal workflow — which of its own staff currently hold the application. The
        // customer asked to open an account, not to watch the bank's queue, and the
        // status teaches them the bank's vocabulary for something that is none of their
        // business. So the flag is a boolean: the bank has it, and the customer is told
        // the bank will contact them.
        setAlreadySubmitted(true);
        return;
      }

      setError(
        caught instanceof ApiError
          ? translateResumeError(caught, locale, t)
          : t('common.error'),
      );
    }
  };

  // THE THANK-YOU, FOR AN APPLICATION THE BANK ALREADY HOLDS.
  //
  // <p><strong>WHY IT REPLACES THE FORM RATHER THAN SITTING ABOVE IT.</strong> The
  // form's only purpose is to open a journey, and this journey cannot be opened. A
  // customer left staring at a code field they may not use would keep typing into it.
  //
  // <p><strong>AND WHY THERE IS NO STATUS ON IT.</strong> The server's status is the
  // bank's internal workflow — whether it is at the maker stage or the checker stage. The
  // customer is told the bank has their application and will contact them, and that is the
  // whole of what they need to know. Showing "PENDING_MAKER" would put the bank's
  // staffing pipeline in front of a customer who has no business knowing it.
  //
  // <p><strong>AND WHY IT IS THE SAME COPY AS THE POST-SUBMIT THANK-YOU.</strong> A
  // customer who submits and then comes back must see the SAME screen, not a similar
  // one. The application is in the same state, so the message is the same message — and
  // a customer who sees two different confirmations for one application concludes that
  // one of them is wrong.
  if (alreadySubmitted) {
    return (
      <div className="notice notice--success" role="status" aria-live="polite">
        <div>
          <p className="notice__title">{t('flow.submit.success')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-bold text-ink-900">{t('flow.resumeContinue.verifyTitle')}</h2>

      <p className="text-sm text-ink-600">
        {t('flow.resumeContinue.verifyHint', { length: numeral(6) })}
      </p>

      <div className="field">
        <label className="field__label" htmlFor="continueCode">
          {t('flow.otp.code')}
        </label>
        <input
          id="continueCode"
          className="field__control"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </div>

      <button
        type="button"
        className="btn btn--primary btn--block"
        disabled={isContinuing || code.trim() === ''}
        onClick={() => void submit()}
      >
        {t('flow.resumeContinue.verifyOtp')}
      </button>

      {/*
        THE WAY BACK TO THE NUMBER.

        <p><strong>WHY IT IS A GHOST BUTTON AND NOT A LINK.</strong> A link navigates the
        browser, and the number is held in memory — so a plain anchor would leave the
        page, lose the number, and land on a screen with no number in it. A button runs
        the app's own navigation, and the number survives the round trip.
      */}
      {onBack !== undefined ? (
        <button type="button" className="btn btn--ghost btn--block" onClick={onBack}>
          {t('flow.resumeContinue.backToPhone')}
        </button>
      ) : null}

      {error !== null ? (
        <p className="text-sm text-danger-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Turns a refusal into a message the customer can act on.
 *
 * <p><strong>WHY THE SERVER'S CODE IS READ HERE AND NOT GENERICALLY.</strong> "Your
 * application has already been submitted" and "This code is not correct" are different
 * facts and need different actions: one ends the journey, the other asks for a retype.
 * A single generic message for both would send a customer round a loop of guessing codes
 * for an application that is already with the bank.
 *
 * <p><strong>AND THE STATUS IS PUT INTO THE MESSAGE.</strong> "It has already been
 * submitted" leaves the customer asking "submitted to whom, and what happens now?" — the
 * status is the second half of the answer, and the server sends it in the error's
 * details. So it is read out of there and interpolated.
 */
function translateResumeError(
  error: ApiError,
  locale: Parameters<typeof translateErrorCode>[1],
  t: (key: string) => string,
): string {
  if (
    error.is('session.resume_already_submitted') ||
    error.is('session.resume_not_resumable') ||
    error.is('session.resume_expired') ||
    error.is('session.resume_otp_invalid') ||
    error.is('session.resume_otp_locked') ||
    error.is('session.resume_otp_resend_limit') ||
    error.is('session.resume_invalid_contact')
  ) {
    const status = error.details['status'];

    return translateErrorCode(
      error.code,
      locale,
      error.message,
      typeof status === 'string' ? { status } : undefined,
    );
  }
  return t('common.error');
}
