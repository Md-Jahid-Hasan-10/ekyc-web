import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { exchangeHandoff } from '@/api/verifyApi';
import { storeToken } from '@/api/client';
import { useTranslation } from '@/i18n';
import { useSessionStore } from '@/stores/sessionStore';

/**
 * The handoff page.
 *
 * <p><strong>Why this page exists.</strong> The bank gives the customer a URL carrying a
 * handoff code. This page exchanges that code for a session token. It is the FIRST
 * contact with the flow, and the ONLY call that returns a session token.
 *
 * <p><strong>Why the token is stored in memory and nowhere else.</strong> See
 * {@code sessionStore}. The token goes into the module-level variable through
 * {@link storeToken}, and it never reaches localStorage, a cookie or the URL.
 *
 * <p><strong>Why the code is read from the query string and then removed.</strong> The
 * code is single-use and short-lived, but a URL with a code in it can end up in a
 * browser history, a referrer header or a shared screenshot. It is replaced in the
 * address bar as soon as it has been exchanged, so it is not left lying around.
 */
export function HandoffPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const startSession = useSessionStore((state) => state.startSession);

  const [error, setError] = useState<string | null>(null);

  const handoffCode = searchParams.get('code');

  useEffect(() => {
    if (handoffCode === null || handoffCode === '') {
      setError(t('common.error'));
      return;
    }

    let cancelled = false;

    const exchange = async () => {
      try {
        const response = await exchangeHandoff({ handoffCode });

        if (cancelled) {
          return;
        }

        // The token goes into memory. Not into the URL, not into storage.
        storeToken('session', response.sessionToken);

        startSession({
          sessionId: response.session.sessionId,
          customerReference: response.session.customerReference,
          phoneLastDigits: response.phoneLastDigits ?? null,
          status: 'IN_PROGRESS',
        });

        // The code is single-use, so it is dropped from the address bar. The session id
        // is NOT a secret — it is in the URL the bank gave the customer — but the code is.
        setSearchParams({}, { replace: true });

        // The flow lives at /flow, with no session id in the path. The session is
        // identified by the token, which is in memory — the id in the URL was the
        // handoff's business, not the journey's.
        navigate('/flow', { replace: true });
      } catch {
        if (!cancelled) {
          setError(t('common.error'));
        }
      }
    };

    void exchange();

    return () => {
      cancelled = true;
    };
  }, [handoffCode, navigate, setSearchParams, startSession, t]);

  return (
    <section className="mx-auto w-full max-w-lg">
      {error === null ? (
        <p className="text-ink-600" role="status" aria-live="polite">
          {t('app.loading')}
        </p>
      ) : (
        <div className="notice notice--danger" role="alert">
          <p className="notice__body mt-0">{error}</p>
        </div>
      )}
    </section>
  );
}

export default HandoffPage;
