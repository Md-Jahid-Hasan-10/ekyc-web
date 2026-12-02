import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useSessionStore } from '@/stores/sessionStore';
import { ResendCountdown } from '@/components/ResendCountdown';
import { StepShell } from '../StepShell';

/**
 * The {@code PHONE_OTP} step.
 *
 * <p><strong>Why the phone is asked for and the code is entered separately.</strong> The
 * server's contract has two phases: a phone number that gets bound to the session, and
 * then a code that verifies it. Both go to the same step endpoint — the server decides
 * which phase it is in from the payload — so the client sends the number, waits for the
 * server's answer, and then sends the code.
 *
 * <p><strong>Why the number is never sent anywhere else.</strong> The number goes in the
 * request body to the API and nowhere else. It is not put in the store, not put in the
 * URL, and not logged. The store keeps the LAST FOUR DIGITS, which is what the customer
 * needs to recognise their own number.
 */
export function PhoneOtpStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: {
  index: number;
  total: number;
  onPassed: () => void;
  onBack?: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const { submit, isSubmitting, errorMessage } = useStep('PHONE_OTP');

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);

  const phoneLastDigits = useSessionStore((state) => state.phoneLastDigits);


  /**
   * Sends the phone number. The server binds it and sends the code.
   */
  const sendCode = async () => {
    const response = await submit({ phone });
    if (response !== null) {
      setCodeSent(true);
    }
  };

  /**
   * Verifies the code.
   */
  const verifyCode = async () => {
    const response = await submit({ phone, otp: code });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  if (!codeSent) {
    return (
      <StepShell
        stepType="PHONE_OTP"
        index={index}
        total={total}
        error={errorMessage ?? null}
        canGoBack={onBack !== undefined}
        onBack={onBack}
        onCancel={onCancel}
        submitLabel={t('flow.otp.resend')}
        busy={isSubmitting}
        onSubmit={() => void sendCode()}
      >
        <div className="field">
          <label htmlFor="phone">{t('common.phone')}</label>
          <input
            id="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </div>
      </StepShell>
    );
  }

  return (
    <StepShell
      stepType="PHONE_OTP"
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
      <p>{t('flow.otp.description', { length: 6, phone: phoneLastDigits ?? '' })}</p>

      {/*
        The last four digits, shown on their own. The customer needs to recognise that
        the code went to THEIR number, and four digits is enough for that without the
        app displaying a full phone number it has no business holding.
      */}
      {phoneLastDigits !== null ? (
        <p className="flow-phone">
          {t('common.phoneLastDigits')}: {phoneLastDigits}
        </p>
      ) : null}

      <div className="field">
        <label htmlFor="otp">{t('flow.otp.code')}</label>
        <input
          id="otp"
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
