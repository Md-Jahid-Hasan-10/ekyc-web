import { useCallback, useEffect, useRef, useState } from 'react';
import { getSessionState, type SessionStateResponse } from '@/api/verifyApi';
import { applySessionState } from '@/api/flowSync';
import { ApiError, CLIENT_ERROR_CODES } from '@/api/client';

/**
 * The session hook.
 *
 * <p><strong>What it owns.</strong> The session's authoritative state lives on the SERVER.
 * This hook fetches it and keeps the local stores in step with it.
 *
 * <p><strong>WHY THERE IS NO RESUME HERE ANYMORE.</strong> The hook used to expose a
 * {@code resume} that took a phone number or an OTP. Measured against the running API,
 * neither worked: the client sent {@code {phone}} / {@code {otp}} to
 * {@code POST /verify/v1/resume} and the server wants {@code {phoneNumber}}, so every
 * call answered 400. The one resume path that does work — the phone number plus the code
 * that picks a journey back up — lives in {@code useContinueJourney}, and it calls the
 * routes the server actually has.
 *
 * <p><strong>Why the flow store is updated from here and not from the components.</strong>
 * The step list is the server's, and it changes whenever a step completes. If each step
 * component wrote its own version of the list, the list would drift — one component would
 * know a step is done and another would not. So the fetch is the ONE place the list is
 * written, and every component reads it from the store.
 */
export interface UseSessionResult {
  /** The session state from the server, or null before the first load. */
  session: SessionStateResponse | null;
  /** Whether the first load is in flight. */
  isLoading: boolean;
  /** The error from the last load, if it failed. */
  error: ApiError | null;
  /** Reloads the session state. */
  refresh: () => Promise<void>;
  /** Whether the session has expired and the customer must resume. */
  isExpired: boolean;
  /** Whether the session is gone and the customer must resume. */
  needsResume: boolean;
}

/**
 * Reads the session state and keeps the stores in step with it.
 */
export function useSession(sessionId?: string): UseSessionResult {
  const [session, setSession] = useState<SessionStateResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  /**
   * Whether a load is already in flight.
   *
   * <p><strong>Why this is a ref and not the {@code isLoading} state.</strong> State updates
   * are asynchronous — setting {@code isLoading} does not change it until the next render,
   * so two calls in the same tick would both see the old value and both proceed. A ref is
   * updated synchronously, so the second call sees it immediately. This is the difference
   * between one request and two.
   */
  const inFlight = useRef(false);

  /**
   * Puts the client in step with the server's answer.
   *
   * <p><strong>THE STORE WRITES ARE NOT DONE HERE.</strong> They live in
   * {@code api/flowSync}, because the step hook needs exactly the same reconciliation
   * when the server answers "this step has already been completed" — and two
   * implementations of one reconciliation would drift. So the reconciliation is a
   * function, and both callers call it.
   */
  const applyState = useCallback(
    (state: SessionStateResponse) => {
      setSession(state);
      applySessionState(state);
    },
    [],
  );

  const refresh = useCallback(async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setIsLoading(true);
    try {
      const state = await getSessionState();
      applyState(state);
      setError(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : null);
    } finally {
      inFlight.current = false;
      setIsLoading(false);
    }
  }, [applyState]);

  useEffect(() => {
    void refresh();
  }, [refresh, sessionId]);

  const isExpired = session?.status === 'EXPIRED' || error?.is('SESSION_EXPIRED') === true;
  const needsResume =
    isExpired ||
    error?.status === 401 ||
    error?.code === CLIENT_ERROR_CODES.unauthorized;

  return {
    session,
    isLoading,
    error,
    refresh,
    isExpired,
    needsResume,
  };
}
