import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useSessionStore } from '@/stores/sessionStore';
import { requestOtp } from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import { translateErrorCode } from '@/i18n/errorMessages';
import { ResendCountdown } from '@/components/ResendCountdown';
import { StepShell } from '../StepShell';
import type { OtpChannelSpec } from './otpChannels';

/**
 * The shared OTP step.
 *
 * <p><strong>WHY THERE IS ONE OF THIS AND NOT A PHONE ONE AND AN EMAIL ONE.</strong> The
 * two are the same step. Both ask for a contact detail, both send a code to it, both take
 * the code back, both allow a resend, both fail the same way. The only differences are
 * which field the payload carries, which input type the browser wants, and what the
 * customer is told the code went to. Those are three values, not a screen.
 *
 * <p>A forked implementation would be two copies of the same screen, and copies drift.
 * The copy that gets fixed is not the copy that has the bug, and the customer who
 * happens to be on the other channel gets the old behaviour. MASTER.md 8.17 says it
 * directly: "Do not fork the phone OTP into a separate email implementation."
 *
 * <p><strong>WHY THE CHANNEL IS A DESCRIBED THING AND NOT TWO BOOLEANS.</strong> Two
 * booleans — {@code isPhone}, {@code isEmail} — make four combinations, two of which are
 * nonsense. A channel is one value, and every channel is either valid or not. The
 * channels themselves are described in {@code otpChannels}.
 */

/**
 * The codes the server may answer a SEND with.
 *
 * <p><strong>THEY ARE NAMED HERE BECAUSE THEY ARE A CONTRACT, NOT AN ACCIDENT.</strong>
 * A send can fail for reasons a verification cannot: the contact may not be one the
 * platform can use, too many codes may already have gone to it, or the code may have
 * expired before the customer typed it. Each of those names the customer's action, and
 * each has a message in the catalogue — so the client asks for the message by code
 * rather than by matching on the server's English.
 *
 * <p>The list is here so that a new server code is a visible change in this file, and not
 * a silent fall-through to a raw message.
 */
const SEND_FAILURE_CODES = [
  'session.otp_invalid_contact',
  'session.otp_resend_limit',
  'session.otp_locked',
  'session.otp_invalid',
  'session.otp_expired',
  'session.otp_code_required',
] as const;

/**
 * The shared OTP step's props.
 */
export interface OtpStepProps {
  /** The channel's description — what differs between phone and email. */
  spec: OtpChannelSpec;
  /** The step's position, zero-based. */
  index: number;
  /** How many steps there are in total. */
  total: number;
  /** Called when the code is verified. */
  onPassed: () => void;
  /** Called when the customer asks to go back. */
  onBack?: () => void;
  /** Called when the customer abandons the journey. */
  onCancel?: () => void;
}

/**
 * The OTP step, for whichever channel.
 */
export function OtpStep({ spec, index, total, onPassed, onBack, onCancel }: OtpStepProps) {
  const { t, numeral, locale } = useTranslation();
  const { submit, isSubmitting, errorMessage, resumed, isSubmitted } = useStep(spec.stepType);

  const [contact, setContact] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  /**
   * Whether a code is being sent.
   *
   * <p><strong>THIS IS THE STEP'S OWN BUSY FLAG, NOT THE STEP HOOK'S.</strong> The
   * send is not a step submission, so it does not go through the step hook — and the step
   * hook's flag would say nothing about it.
   */
  const [sending, setSending] = useState(false);
  /**
   * The failure of the LAST SEND, if it failed.
   *
   * <p><strong>WHY IT IS NOT THE STEP'S ERROR.</strong> The step's error slot belongs to
   * the verification. A failure to SEND and a wrong code need different actions, and a
   * customer who is told "the code is not correct" when no code was ever sent will
   * retype a code that was never delivered.
   */
  const [sendError, setSendError] = useState<ApiError | null>(null);

  const phoneLastDigits = useSessionStore((state) => state.phoneLastDigits);

  /**
   * The resume notice.
   *
   * <p><strong>WHY THE CUSTOMER IS TOLD.</strong> The customer verified their phone,
   * came back, and entered the same code. The server accepted it — the step was already
   * done — and the app moved on. Nothing said why, and a customer who cannot explain
   * what the app just did will assume it broke. So the step says what happened, in a
   * notice that does not block anything.
   */
  const resumeNotice = resumed ? (
    <div className="notice notice--info" role="status" aria-live="polite">
      <div className="flex-1">
        <p className="notice__body">{t('flow.navigation.resumed')}</p>
      </div>
    </div>
  ) : null;

  /**
   * Whether the failure is one of the send's own, rather than an accident of any code.
   *
   * <p><strong>WHY THE DISTINCTION IS MADE EXPLICITLY.</strong> The catalogue holds a
   * message for each of the send's codes, and the check is what tells the client that a
   * code it does not recognise is still worth showing — as the server's own sentence —
   * rather than being swallowed as "something went wrong".
   */
  const isKnownSendFailure =
    sendError !== null &&
    (SEND_FAILURE_CODES as readonly string[]).includes(sendError.code);

  /**
   * The message for a failed send, in the customer's language.
   *
   * <p>The server's code is mapped to a catalogue entry; the server's own message is the
   * fallback, for a code the catalogue does not carry.
   */
  const sendErrorMessage =
    sendError === null
      ? null
      : translateErrorCode(
          sendError.code,
          locale,
          isKnownSendFailure ? sendError.message : t('flow.otp.sendFailed'),
        );

  /**
   * Sends the contact detail. The server binds it and sends the code.
   *
   * <p><strong>THIS IS NOT A STEP SUBMISSION, AND THAT IS THE WHOLE POINT.</strong>
   * Sending a code and verifying a code are two different conversations with the server:
   * the first asks for a code to be SENT, the second hands one back to be CHECKED. The
   * step endpoint does the second — it refuses a submission that carries no code, with
   * {@code session.otp_code_required} — so a "Send code" button that posted the contact
   * through it asked the server to verify a code nobody had typed, and the customer was
   * told "The code you entered was not sent. Check it and try again." The send goes to
   * the route that owns it.
   *
   * <p><strong>THE ERROR IS THE CUSTOMER'S TO READ.</strong> The failure is kept in this
   * component's own state, because it is a failure of THIS action — the code could not be
   * sent — and not of the step. The step's own error slot belongs to the verification, and
   * a send failure shown there would be read as "the code you typed was wrong".
   */
  const sendCode = async () => {
    if (sending) {
      return;
    }
    setSending(true);
    setSendError(null);

    try {
      await requestOtp(spec.channel, contact);
      setCodeSent(true);
    } catch (caught) {
      const apiError =
        caught instanceof ApiError
          ? caught
          : new ApiError(
              'client.unknown_error',
              'the code could not be sent',
              {},
              '',
              null,
            );
      setSendError(apiError);
    } finally {
      setSending(false);
    }
  };

  /**
   * Verifies the code.
   */
  const verifyCode = async () => {
    const response = await submit({ [spec.payloadField]: contact, otp: code });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  /*
    THE APPLICATION IS ALREADY WITH THE BANK.

    <p><strong>WHY THE STEP IS REPLACED BY THE CONFIRMATION.</strong> The server
    refused to change the steps of a submitted application, because the bank is
    reviewing it. There is nothing for the customer to do here, and showing them a
    form they cannot submit would be a dead end. So the step shows the confirmation,
    with the status the server named.
  */
  if (isSubmitted) {
    return (
      <div className="mx-auto w-full max-w-lg">
        <div className="notice notice--success" role="status" aria-live="polite">
          <div>
            <p className="notice__title">{t('flow.submit.success')}</p>
            <p className="notice__body">{errorMessage}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!codeSent) {
    return (
      <StepShell
        stepType={spec.stepType}
        index={index}
        total={total}
        error={sendErrorMessage ?? null}
        canGoBack={onBack !== undefined}
        onBack={onBack}
        onCancel={onCancel}
        submitLabel={t('flow.otp.send')}
        busy={sending}
        onSubmit={() => void sendCode()}
      >
        {resumeNotice}
        <div className="field">
          <label className="field__label" htmlFor={spec.inputId}>
            {t(spec.labelKey)}
          </label>
          <input
            id={spec.inputId}
            className="field__control"
            type={spec.inputType}
            inputMode={spec.inputMode}
            autoComplete={spec.autoComplete}
            value={contact}
            onChange={(event) => setContact(event.target.value)}
          />
        </div>
      </StepShell>
    );
  }

  return (
    <StepShell
      stepType={spec.stepType}
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.otp.verify')}
      busy={isSubmitting}
      onSubmit={() => void verifyCode()}
      footer={
        <ResendCountdown seconds={30} onResend={() => void sendCode()} />
      }
    >
      {resumeNotice}
      {/*
        The phone channel shows the LAST FOUR DIGITS, because the customer needs to
        recognise that the code went to THEIR number — and four digits is enough for
        that without the app displaying a full phone number it has no business holding.

        The email channel shows the address the customer just typed. The email is not
        reduced to four digits, because an email address has no such convention and the
        customer typed it themselves in this session — it is not PII the app discovered
        on its own.
      */}
      {spec.channel === 'phone' ? (
        <>
          {/*
            The code LENGTH is part of a sentence, so it is a Bangla numeral. The phone
            digits are an IDENTIFIER — the customer reads them out to check which handset
            the code went to — so they stay in Latin digits. A Bangla reader recognises
            "৪৫৬৭" perfectly well, but a phone number is the one number in the app that has
            to match the one in the SMS.
          */}
          <p>{t(spec.descriptionKey, { length: numeral(6), phone: phoneLastDigits ?? '' })}</p>
          {phoneLastDigits !== null ? (
            <p className="text-sm text-ink-600">
              {t('common.phoneLastDigits')}: {phoneLastDigits}
            </p>
          ) : null}
        </>
      ) : (
        <p>{t(spec.descriptionKey, { length: numeral(6), email: contact })}</p>
      )}

      <div className="field">
        <label className="field__label" htmlFor={spec.codeInputId}>
          {t('flow.otp.code')}
        </label>
        <input
          id={spec.codeInputId}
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
        The invalid-code message is shown alongside the generic error, because "the code
        is wrong" and "the code has expired" need DIFFERENT actions — one asks the
        customer to retype, the other asks for a new code.
      */}
      {errorMessage === t('errors.OTP_INVALID') ? (
        <p className="field__note">{t('flow.otp.invalidCode')}</p>
      ) : null}
    </StepShell>
  );
}

export default OtpStep;
