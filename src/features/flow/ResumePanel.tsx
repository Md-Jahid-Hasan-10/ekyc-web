import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { useSession } from '@/hooks/useSession';
import { DismissibleNotice } from '@/components/DismissibleNotice';

/**
 * The resume panel.
 *
 * <p><strong>Why this exists at all.</strong> A customer's session expires when they take
 * too long, when their network drops, or when they close the tab. The alternatives are
 * "log in again" — which they cannot, because they never logged in — and "start over",
 * which throws away the work they have already done. The resume path is the answer, and
 * it works on the phone number the bank already knows.
 *
 * <p><strong>Why there are two modes.</strong> A phone number gets a resume LINK, which
 * the customer opens and continues with. An OTP resumes the session directly, without the
 * customer leaving the page. Both are offered because a link can fail to arrive — an SMS
 * can be delayed or filtered — and a customer with no working SMS and no link cannot
 * continue at all.
 */
export function ResumePanel({ onResumed }: { onResumed: () => void }) {
  const { t } = useTranslation();
  const { resume, isResuming } = useSession();

  const [mode, setMode] = useState<'link' | 'otp'>('link');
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
    <section className="resume" aria-labelledby="resume-title">
      <h2 id="resume-title">{t('flow.resume')}</h2>

      <div className="resume__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'link'}
          onClick={() => setMode('link')}
        >
          {t('flow.resume')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'otp'}
          onClick={() => setMode('otp')}
        >
          {t('flow.otp.code')}
        </button>
      </div>

      {mode === 'link' ? (
        <div className="field">
          <label htmlFor="resumePhone">{t('common.phone')}</label>
          <input
            id="resumePhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
          <button type="button" disabled={isResuming} onClick={() => void requestLink()}>
            {t('flow.otp.resend')}
          </button>
        </div>
      ) : (
        <div className="field">
          <label htmlFor="resumeOtp">{t('flow.otp.code')}</label>
          <input
            id="resumeOtp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otp}
            onChange={(event) => setOtp(event.target.value)}
          />
          <button type="button" disabled={isResuming} onClick={() => void resumeWithOtp()}>
            {t('flow.otp.verify')}
          </button>
        </div>
      )}

      {sent ? (
        <DismissibleNotice tone="info">{message}</DismissibleNotice>
      ) : null}
      {message !== null && !sent ? (
        <p className="resume__error" role="alert">
          {message}
        </p>
      ) : null}
    </section>
  );
}
