import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { exchangeHandoff, type HandoffExchangeResponse } from '@/api/verifyApi';
import { storeToken } from '@/api/client';
import { useTranslation } from '@/i18n';
import { useSessionStore } from '@/stores/sessionStore';

/**
 * The exchange in flight for each handoff code.
 *
 * <p><strong>WHY THE PROMISE IS SHARED AND NOT A BOOLEAN GUARD.</strong> The handoff code
 * is SINGLE-USE, and the server enforces that: a second exchange of the same code is
 * refused with 422 {@code session.invalid_handoff_code}. So the page must exchange a
 * given code AT MOST ONCE — however many times its effect runs.
 *
 * <p>And the effect DOES run more than once. React's StrictMode mounts every component
 * twice in development, to surface exactly this class of bug: an effect that does a
 * one-shot thing will do it twice, and the second attempt fails. React's concurrent
 * renderer can also re-mount a component, so this is not a development-only shape.
 *
 * <p>Measured on 11 Dec 2026 against the running stack: the browser sent the exchange
 * twice, the first answered 200 with a session token, the second answered 422 — and the
 * page showed "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।" instead of the journey. The
 * customer was stranded at the very first screen, with no way forward, because the
 * customer had done nothing wrong: they had followed the bank's link.
 *
 * <p><strong>WHY A BOOLEAN GUARD IS NOT ENOUGH, AND A FAILED ONE IS A TRAP.</strong> A
 * "have I started this exchange?" flag stops the SECOND call — but it also strands the
 * first. The first run's effect is torn down by StrictMode before its response arrives,
 * so its {@code cancelled} flag suppresses the result, and the second run sees the flag
 * and does not send. The exchange succeeds, nobody applies the token, and the page hangs
 * on "অপেক্ষা করুন..." forever. Measured, and it is the worst of the three shapes: the
 * network shows a SUCCESS and the customer still cannot get in.
 *
 * <p>So the guard holds the PROMISE, not a flag. Every run of the effect awaits the same
 * promise. There is exactly one request, and every run that is still mounted applies its
 * result. A run that has been torn down discards the result — correctly, because a torn
 * down run must not navigate — and the run that replaced it applies it instead.
 *
 * <p><strong>WHY A REJECTED PROMISE IS KEPT.</strong> A code whose exchange FAILED stays
 * in the map. Retrying it would fail again — it is either invalid or already spent — and
 * a retry would replace a clear error with a confusing one. The customer who has a bad
 * link needs to be told, not retried.
 */
const exchanges = new Map<string, Promise<HandoffExchangeResponse>>();

/**
 * The exchange for a handoff code, started at most once.
 *
 * @param handoffCode the code to exchange
 * @returns the shared promise for that code's exchange
 */
function exchangeOnce(handoffCode: string): Promise<HandoffExchangeResponse> {
  const existing = exchanges.get(handoffCode);
  if (existing !== undefined) {
    return existing;
  }

  const promise = exchangeHandoff({ handoffCode });

  // A rejection with nobody awaiting it is an unhandled rejection, and the browser
  // reports it as an error even though the app handled it. The catch re-throws so the
  // awaiting run still sees the failure — it only silences the case where every run
  // was torn down before the response arrived.
  promise.catch(() => undefined);

  exchanges.set(handoffCode, promise);
  return promise;
}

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

    // THE EXCHANGE IS SHARED, NOT GUARDED BY A FLAG.
    //
    // Every run of this effect awaits the SAME promise for this code. There is exactly
    // one request, and whichever run is still mounted applies the result. A run that
    // has been torn down discards it — correctly, because a torn-down run must not
    // navigate — and the run that replaced it applies it instead.
    let cancelled = false;

    const exchange = async () => {
      try {
        const response = await exchangeOnce(handoffCode);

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
