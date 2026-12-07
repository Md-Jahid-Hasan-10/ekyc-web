import { useEffect, useState } from 'react';
import { useTranslation } from '@/i18n';

/**
 * The resend countdown.
 *
 * <p><strong>Why the resend is rate-limited in the UI.</strong> The server rate-limits
 * OTP sends, and a customer who taps "resend" five times will be locked out by the
 * server's attempt counter — for a mistake the UI invited them to make. The countdown
 * makes the wait visible, so the customer knows to wait rather than tap.
 *
 * <p>The countdown is advisory. The server is the authority on what is allowed, and a
 * customer who waits out the countdown and is still refused has learned something real.
 */
export function ResendCountdown({
  seconds,
  onResend,
}: {
  /** How many seconds remain before the resend is offered. */
  seconds: number;
  /** Called when the customer asks for a new code. */
  onResend: () => void;
}) {
  const { t, numeral } = useTranslation();
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    setRemaining(seconds);
  }, [seconds]);

  useEffect(() => {
    if (remaining <= 0) {
      return;
    }

    const timer = setTimeout(() => setRemaining((current) => current - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  if (remaining > 0) {
    return (
      <p className="flow-countdown" aria-live="polite">
        {t('flow.otp.resendIn', { seconds: numeral(remaining) })}
      </p>
    );
  }

  return (
    <button type="button" className="step__link" onClick={onResend}>
      {t('flow.otp.resend')}
    </button>
  );
}
