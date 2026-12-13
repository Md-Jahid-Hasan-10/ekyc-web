import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { translateErrorCode } from '@/i18n/errorMessages';
import { useContinueJourney } from '@/hooks/useContinueJourney';
import { ApiError } from '@/api/client';

/**
 * The resume panel.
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
 */
export function ResumePanel({ onResumed }: { onResumed: () => void }) {
  const { t } = useTranslation();

  return (
    <section className="mx-auto flex w-full max-w-lg flex-col gap-5" aria-labelledby="resume-title">
      <h2 id="resume-title" className="text-xl font-bold text-ink-900">
        {t('flow.resumeContinue.continue')}
      </h2>

      <ContinueForm onResumed={onResumed} />
    </section>
  );
}

/**
 * The "come back later" form — a phone number, then a code.
 *
 * <p><strong>WHY THIS IS TWO STEPS AND NOT ONE FORM WITH BOTH FIELDS.</strong> The code
 * does not exist until the platform has sent it, and the platform sends it only when the
 * customer gives the number. So the number comes first, the code is asked for, and only
 * then can the customer type the code. A single form with both fields would let a
 * customer type a code they have not been sent — and then refuse it, and tell them it was
 * wrong, when the real problem was that it had never been sent.
 *
 * <p><strong>WHY IT IS ITS OWN COMPONENT AND NOT A THIRD BRANCH OF THE PANEL.</strong> It
 * carries its own step, its own in-flight state and its own error handling, and the panel
 * above carries none of that. Folding it in would mean every branch of the panel grew a
 * second phone field and a second code field, and the branch that uses neither would carry
 * them anyway.
 */
function ContinueForm({ onResumed }: { onResumed: () => void }) {
  const { t, locale } = useTranslation();
  const { requestCode, continueJourney, isContinuing, isRequestingCode } =
    useContinueJourney();

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Whether the bank ALREADY HOLDS this application. A boolean, and not the status
  // string — see the note where it is set.
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  /**
   * Sends the code to the number the customer typed.
   *
   * <p><strong>WHY THE CODE IS REQUESTED EXPLICITLY RATHER THAN AUTOMATICALLY.</strong> The
   * customer typed a number and a code, and they are going to press ONE button. Asking for
   * the code behind that button — silently, on the first press — would make the customer
   * wait for an SMS they did not ask for, and would make the button do two things. So the
   * code is sent by its own button, and the RESUME button is the one that resumes.
   */
  const askForCode = async () => {
    setError(null);
    try {
      await requestCode(phone);
      setCodeSent(true);
    } catch {
      setError(t('common.error'));
    }
  };

  const submit = async () => {
    setError(null);
    try {
      await continueJourney(phone, code);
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
  // customer left staring at a phone field they may not use would keep typing into it.
  //
  // <p><strong>AND WHY THERE IS NO STATUS ON IT.</strong> The server's status is the
  // bank's internal workflow — whether it is at the maker stage or the checker stage. The
  // customer is told the bank has their application and will contact them, and that is
  // the whole of what they need to know. Showing "PENDING_MAKER" would put the bank's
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
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-600">{t('flow.resumeContinue.continueHint')}</p>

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

      {/*
        THE CODE REQUEST. It is a button of its own, and it is always there — the
        customer's code may not have arrived, or they may have cleared the screen.

        <p><strong>WHY IT IS NOT THE RESUME BUTTON.</strong> The Resume button's job is to
        pick the journey up, and it is the only button that does that. Folding the code
        request into it would mean the button's meaning depended on whether a code
        happened to be typed.
      */}
      <button
        type="button"
        className="btn btn--secondary btn--block"
        disabled={isRequestingCode || phone.trim() === ''}
        onClick={() => void askForCode()}
      >
        {codeSent ? t('flow.otp.resend') : t('flow.otp.send')}
      </button>

      <button
        type="button"
        className="btn btn--primary btn--block"
        disabled={isContinuing || code.trim() === ''}
        onClick={() => void submit()}
      >
        {t('flow.resumeContinue.continue')}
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
