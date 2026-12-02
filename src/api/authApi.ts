import { apiRequest, type RequestOptions } from './client';

/**
 * The staff authentication API.
 *
 * <p><strong>Why these are separate from the customer API.</strong> The customer flow
 * authenticates with a session token; the staff app authenticates with an access token.
 * They are different tokens, they are held in different places, and they are attached to
 * different requests. Putting them in the same module would make it easy to send the wrong
 * one — and the client refuses to let that happen by making the auth context an explicit
 * argument to every call.
 *
 * <p>Every endpoint here is under {@code /api/v1/auth/}.
 */

/**
 * The response to a successful sign-in.
 */
export interface LoginResponse {
  /** The staff access token. */
  accessToken: string;
  /** The staff user's id. */
  userId: string;
  /** Their display name. */
  displayName?: string;
  /**
   * Whether the password must be changed before anything else.
   *
   * <p>This is the flag that decides whether a staff user lands on the change-password
   * page or on the reviewer app.
   */
  mustChangePassword: boolean;
  /** The token's expiry, as an ISO timestamp. */
  expiresAt?: string;
}

/**
 * The response to setting a first password.
 */
export interface PasswordSetResponse {
  /** The staff access token, so the user does not have to sign in again. */
  accessToken: string;
  /** The staff user's id. */
  userId: string;
  /** Whether the password must still be changed. */
  mustChangePassword: boolean;
}

/**
 * The response to changing a password.
 */
export interface PasswordChangeResponse {
  /** Whether the change succeeded. */
  changed: boolean;
}

/**
 * Signs a staff user in.
 */
export async function login(
  payload: { username: string; password: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<LoginResponse> {
  return apiRequest<LoginResponse>({
    ...options,
    path: '/api/v1/auth/login',
    method: 'POST',
    body: payload,
    auth: 'none',
  });
}

/**
 * Sets the first password, using an invitation code.
 */
export async function setPassword(
  payload: { invitationCode: string; newPassword: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<PasswordSetResponse> {
  return apiRequest<PasswordSetResponse>({
    ...options,
    path: '/api/v1/auth/password-set',
    method: 'POST',
    body: payload,
    auth: 'none',
  });
}

/**
 * Changes the password of a signed-in staff user.
 */
export async function changePassword(
  payload: { currentPassword: string; newPassword: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<PasswordChangeResponse> {
  return apiRequest<PasswordChangeResponse>({
    ...options,
    path: '/api/v1/auth/password-change',
    method: 'POST',
    body: payload,
    // The staff token IS attached here — the user is signed in, they are changing their
    // own password.
    auth: 'staff',
  });
}
