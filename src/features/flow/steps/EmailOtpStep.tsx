import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { StepShell } from '../StepShell';

/**
 * The {@code EMAIL_OTP} step.
 *
 * <p><strong>Why this step exists at all.</strong> The customer's email is their second
 * contact detail, and only a VERIFIED contact is a deliverable address — see decision
 * D27. An email the bank passed at session creation is stored but not deliverable, so it
 * has to be proven the same way the phone is.
 */
export function EmailOtpStep({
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
  const { submit, isSubmitting, errorMessage } = useStep('EMAIL_OTP');

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);


  const sendCode = async () => {
    const response = await submit({ email });
    if (response !== null) {
      setCodeSent(true);
    }
  };

  const verifyCode = async () => {
    const response = await submit({ email, otp: code });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  if (!codeSent) {
    return (
      <StepShell
        stepType="EMAIL_OTP"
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
          <label htmlFor="email">{t('common.reference')}</label>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
      </StepShell>
    );
  }

  return (
    <StepShell
      stepType="EMAIL_OTP"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.otp.verify')}
      busy={isSubmitting}
      onSubmit={() => void verifyCode()}
    >
      <p>{t('flow.otp.description', { length: 6, phone: email })}</p>

      <div className="field">
        <label htmlFor="emailOtp">{t('flow.otp.code')}</label>
        <input
          id="emailOtp"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </div>
    </StepShell>
  );
}
