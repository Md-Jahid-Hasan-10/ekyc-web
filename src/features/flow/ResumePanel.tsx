import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { translateErrorCode } from '@/i18n/errorMessages';
import { useSession } from '@/hooks/useSession';
import { useContinueJourney } from '@/hooks/useContinueJourney';
import { DismissibleNotice } from '@/components/DismissibleNotice';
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
 * <p><strong>Why there are three modes.</strong> A phone number gets a resume LINK, which
 * the customer opens and continues with. An OTP resumes the session directly, without the
 * customer leaving the page. And a phone number plus an OTP picks the journey back up
 * where it was left — the "come back later" path, which is the one a customer who
 * abandoned a journey actually takes.
 *
 * <p><strong>WHY THE LINK MODE AND THE OTP MODE ARE DIFFERENT SHAPES OF REQUEST.</strong> The
 * link mode sends the number and the customer follows a link the platform sent them. The
 * code mode sends the number AND the code together, because the code is what proves the
 * number is theirs — and the platform will not say anything about a journey behind a
 * number until the customer has proved they own it.
 *
 * <p>All three are offered because a link can fail to arrive — an SMS can be delayed or
 * filtered — and a customer with no working SMS and no link cannot continue at all.
 */
export function ResumePanel({ onResumed }: { onResumed: () => void }) {
  const { t } = useTranslation();
  const { resume, isResuming } = useSession();

  const [mode, setMode] = useState<'link' | 'otp' | 'continue'>('link');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const requestLink = async () => {
    setMessage(null);
    try {
      const response = await resume({ phone });
      if (response.linkSent) {
        setSent(true);
        setMessage(t('flow.resumeSent'));
      }
    } catch {
      setMessage(t('common.error'));
    }
  };

  const resumeWithOtp = async () => {
    setMessage(null);
    try {
      const response = await resume({ otp });
      if (response.otpSent) {
        onResumed();
      }
    } catch {
      setMessage(t('common.error'));
    }
  };

  return (
    <section className="mx-auto flex w-full max-w-lg flex-col gap-5" aria-labelledby="resume-title">
      <h2 id="resume-title" className="text-xl font-bold text-ink-900">
        {t('flow.resume')}
      </h2>

      {/*
        The three modes are tabs. They are tabs because they are ways of doing the SAME
        thing — resume the journey — and a customer who picked the wrong one needs to be
        able to switch without losing what they typed. The role=tablist with
        aria-selected is what tells a screen reader which one is showing.
      */}
      <div
        className="flex gap-1 rounded-xl bg-ink-100 p-1"
        role="tablist"
        aria-label={t('flow.resume')}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'link'}
          className={`btn btn--sm flex-1 ${
            mode === 'link' ? 'btn--primary' : 'btn--ghost'
          }`}
          onClick={() => setMode('link')}
        >
          {t('flow.resume')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'otp'}
          className={`btn btn--sm flex-1 ${
            mode === 'otp' ? 'btn--primary' : 'btn--ghost'
          }`}
          onClick={() => setMode('otp')}
        >
          {t('flow.otp.code')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'continue'}
          className={`btn btn--sm flex-1 ${
            mode === 'continue' ? 'btn--primary' : 'btn--ghost'
          }`}
          onClick={() => setMode('continue')}
        >
          {t('flow.resumeContinue.continue')}
        </button>
      </div>

      {mode === 'link' ? (
        <div className="field">
          <label className="field__label" htmlFor="resumePhone">
            {t('common.phone')}
          </label>
          <input
            id="resumePhone"
            className="field__control"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
          <button
            type="button"
            className="btn btn--secondary btn--block mt-3"
            disabled={isResuming}
            onClick={() => void requestLink()}
          >
            {t('flow.otp.resend')}
          </button>
        </div>
      ) : null}

      {mode === 'otp' ? (
        <div className="field">
          <label className="field__label" htmlFor="resumeOtp">
            {t('flow.otp.code')}
          </label>
          <input
            id="resumeOtp"
            className="field__control"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otp}
            onChange={(event) => setOtp(event.target.value)}
          />
          <button
            type="button"
            className="btn btn--secondary btn--block mt-3"
            disabled={isResuming}
            onClick={() => void resumeWithOtp()}
          >
            {t('flow.otp.verify')}
          </button>
        </div>
      ) : null}

      {mode === 'continue' ? (
        <ContinueForm onResumed={onResumed} />
      ) : null}

      {sent ? (
        <DismissibleNotice tone="info">{message}</DismissibleNotice>
      ) : null}
      {message !== null && !sent ? (
        <p className="text-sm text-danger-700" role="alert">
          {message}
        </p>
      ) : null}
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
  const [submittedStatus, setSubmittedStatus] = useState<string | null>(null);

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
        const status = caught.details['status'];
        // THE SERVER HAS SAID THE APPLICATION IS WITH THE BANK, AND THAT IS THE FACT
        // THE SCREEN IS ABOUT. THE STATUS IS A SECOND FACT, AND IT MAY BE ABSENT.
        //
        // <p><strong>WHY THE STATUS IS NOT WHAT TURNS THE SCREEN ON.</strong> Gating the
        // thank-you on the status string meant that a server which named the code but
        // carried no status fell back to the resume FORM — so a customer whose
        // application was sitting with the bank was shown "Continue your verification"
        // again, which is the opposite of what happened. The code alone says the
        // application cannot be reopened, and that is enough to replace the form.
        //
        // <p><strong>AND WHY THE STATUS IS STILL SHOWN WHEN IT IS THERE.</strong> It
        // answers "and what happens now?", and it is the server's own name for the
        // application's state, because the customer may quote it back to the bank.
        setSubmittedStatus(typeof status === 'string' ? status : '');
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
  // <p><strong>AND WHY THE STATUS IS SHOWN.</strong> "Thank you. The bank will contact
  // you." leaves the customer asking "and what happens now?" — the status is the
  // second half of the answer, and the server sends it.
  //
  // <p><strong>AND WHY IT IS THE SAME COPY AS THE POST-SUBMIT THANK-YOU.</strong> A
  // customer who submits and then comes back must see the SAME screen, not a similar
  // one. The application is in the same state, so the message is the same message — and
  // a customer who sees two different confirmations for one application concludes that
  // one of them is wrong.
  //
  // <p><strong>AND WHY THE STATUS-LESS VARIANT EXISTS.</strong> The server names the
  // status when it knows one. When it does not, the customer still gets the thank-you
  // — the fact that the bank has their application is the answer, and the status is
  // the extra. Showing the form instead would say the opposite of what the server said.
  if (submittedStatus !== null) {
    const hasStatus = submittedStatus !== '';

    return (
      <div className="notice notice--success" role="status" aria-live="polite">
        <div>
          <p className="notice__title">
            {hasStatus
              ? t('flow.submit.successWithStatus', { status: submittedStatus })
              : t('flow.submit.success')}
          </p>
          {hasStatus ? (
            <p className="notice__body">
              {t('flow.resumeContinue.alreadySubmitted', { status: submittedStatus })}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  if (!codeSent) {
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

        <button
          type="button"
          className="btn btn--primary btn--block"
          disabled={isRequestingCode || phone.trim() === ''}
          onClick={() => void askForCode()}
        >
          {t('flow.otp.send')}
        </button>

        {error !== null ? (
          <p className="text-sm text-danger-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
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
