import { useTranslation } from '@/i18n';
import { ApiError, CLIENT_ERROR_CODES, NetworkError, TimeoutError } from '@/api/client';

/**
 * The error notice.
 *
 * <p><strong>Why the client errors get their own messages.</strong> A network failure and
 * a server rejection need different things from the customer. A network failure needs
 * them to check their connection; a server rejection needs them to try again. Showing
 * "something went wrong" for both leaves the customer guessing, and a customer who does
 * not know whether to check their network or to wait will simply reload — which, on a
 * mobile connection, is usually what they do anyway.
 *
 * <p><strong>Why the message is a live region.</strong> A screen reader must announce the
 * error when it appears. The region is rendered even when empty, because a live region
 * inserted at the moment of the error is often not announced.
 *
 * <p><strong>WHY THE RETRY IS A REAL BUTTON AND NOT A RELOAD.</strong> A reload throws
 * away the customer's answers on a form. A retry re-runs the one request that failed. The
 * button is only rendered when the caller can actually retry, because a retry button that
 * does nothing is worse than no button.
 */
export function ErrorNotice({
  error,
  onRetry,
  title,
}: {
  error: unknown;
  /** The action that re-runs the failed work. Omit when there is nothing to retry. */
  onRetry?: () => void;
  /** An optional heading, so a panel can say WHICH call failed. */
  title?: string;
}) {
  const { t } = useTranslation();

  if (error === null || error === undefined) {
    return <div className="notice notice--danger" role="alert" aria-live="assertive" />;
  }

  const message = messageFor(error, t);

  return (
    <div className="notice notice--danger" role="alert" aria-live="assertive">
      <div className="flex-1">
        {title !== undefined ? <p className="notice__title">{title}</p> : null}
        <p className="notice__body">{message}</p>
      </div>
      {onRetry !== undefined ? (
        <button type="button" className="btn btn--secondary btn--sm shrink-0" onClick={onRetry}>
          {t('app.retry')}
        </button>
      ) : null}
    </div>
  );
}

/**
 * Chooses the message for an error.
 *
 * <p><strong>THE CONNECTION-LOST CASE IS DISTINCT.</strong> A {@link NetworkError} means
 * the request never reached the server, so the customer's answer was never received and
 * the connection is the problem. A {@link TimeoutError} means the request may or may not
 * have been processed. Both are told to the customer as a connection problem, because
 * from the customer's side the difference is invisible and the action is the same — check
 * the connection and try again.
 */
function messageFor(
  error: unknown,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (error instanceof NetworkError) {
    return t('common.networkError');
  }

  if (error instanceof TimeoutError) {
    return t('common.timeout');
  }

  if (error instanceof ApiError) {
    if (error.code === CLIENT_ERROR_CODES.network) {
      return t('common.networkError');
    }
    if (error.code === CLIENT_ERROR_CODES.timeout) {
      return t('common.timeout');
    }
    if (error.status === 429 || error.code === 'RATE_LIMITED') {
      return t('common.tooManyRequests');
    }
    if (error.code === 'SESSION_EXPIRED' || error.status === 401) {
      return t('common.sessionExpired');
    }
    return error.message;
  }

  return t('common.unknownError');
}
