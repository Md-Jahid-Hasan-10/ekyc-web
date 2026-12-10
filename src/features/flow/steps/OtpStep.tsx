import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useSessionStore } from '@/stores/sessionStore';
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
  const { t, numeral } = useTranslation();
  const { submit, isSubmitting, errorMessage } = useStep(spec.stepType);

  const [contact, setContact] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);

  const phoneLastDigits = useSessionStore((state) => state.phoneLastDigits);

  /**
   * Sends the contact detail. The server binds it and sends the code.
   */
  const sendCode = async () => {
    const response = await submit({ [spec.payloadField]: contact });
    if (response !== null) {
      setCodeSent(true);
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

  if (!codeSent) {
    return (
      <StepShell
        stepType={spec.stepType}
        index={index}
        total={total}
        error={errorMessage ?? null}
        canGoBack={onBack !== undefined}
        onBack={onBack}
        onCancel={onCancel}
        submitLabel={t('flow.otp.send')}
        busy={isSubmitting}
        onSubmit={() => void sendCode()}
      >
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
