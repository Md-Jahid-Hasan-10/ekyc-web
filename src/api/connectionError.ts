import { ApiError, CLIENT_ERROR_CODES, NetworkError, TimeoutError } from './client';

/**
 * Whether an error is a CONNECTION failure rather than a server refusal.
 *
 * <p><strong>WHY THE CALLER NEEDS TO KNOW.</strong> A connection failure is worth a
 * prominent "check your connection" state with a retry; a server refusal is worth the
 * server's own message. The two are indistinguishable by type alone — a
 * {@link NetworkError} and an {@link ApiError} carrying the client's network code are
 * the same condition raised by different layers — so the check covers both.
 *
 * <p><strong>WHY THIS IS ITS OWN MODULE.</strong> The react-refresh rule needs a module
 * to export components OR plain values, not both. This file exports a function, so it
 * cannot live beside {@code ErrorNotice}, which exports a component. The rule is on
 * because fast refresh silently drops a component's state when a file's exports change
 * shape — a reviewer reloading the console should not lose their place because a helper
 * moved.
 *
 * @param error the error
 * @returns true when the request never reached the server
 */
export function isConnectionError(error: unknown): boolean {
  if (error instanceof NetworkError || error instanceof TimeoutError) {
    return true;
  }

  if (error instanceof ApiError) {
    return (
      error.code === CLIENT_ERROR_CODES.network || error.code === CLIENT_ERROR_CODES.timeout
    );
  }

  return false;
}
