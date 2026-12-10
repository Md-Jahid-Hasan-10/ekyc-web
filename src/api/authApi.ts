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
  /** The refresh token, for renewing the access token without another sign-in. */
  refreshToken?: string;
  /**
   * The roles the user holds.
   *
   * <p><strong>THIS IS WHAT DECIDES WHERE THE USER LANDS.</strong> The API resolves the
   * tenant from the email address, so the client never names one — and the roles that come
   * back are what say whether the user belongs in the platform console, the tenant console
   * or the reviewer queue.
   */
  roles: string[];
  /**
   * Whether the password must be changed before anything else.
   *
   * <p>This is the flag that decides whether a staff user lands on the change-password
   * page or on their console.
   */
  mustChangePassword: boolean;
  /** The token's expiry, as an ISO timestamp. */
  expiresAt?: string;
  /** The token's lifetime, in seconds. */
  expiresInSeconds?: number;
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
 *
 * <p><strong>EMAIL AND PASSWORD ONLY — THE TENANT IS NOT A FIELD.</strong>
 *
 * <p>The API resolves the tenant from the address. The operational rule is that one email
 * belongs to one bank: a branch transfer is handled by that bank's admin, and a leaver is
 * removed from the staff list by the admin, which deactivates the account. The API refuses
 * an address that exists at more than one live tenant, rather than guessing — and it
 * refuses it with the same generic error as a wrong password, so the response never says
 * the address is ambiguous.
 *
 * <p><strong>THIS USED TO SEND {@code {username, password}}, WHICH THE API HAS NEVER
 * ACCEPTED.</strong> The API's login request has required {@code email} — and, until the
 * email-resolution path landed, a {@code clientId}. So every sign-in from the browser
 * failed validation, and the app looked completely broken.
 */
export async function login(
  payload: { email: string; password: string },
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

/**
 * Signs a staff user out.
 *
 * <p><strong>THE REFRESH TOKEN IS THE CREDENTIAL, AND IT IS THE ONLY ONE THAT CAN BE
 * REVOKED.</strong> A JWT cannot be withdrawn — the server has no list of issued tokens to
 * check. So the sign-out route takes the REFRESH token, marks it revoked, and the
 * access token dies on its own when it expires. That is why the client holds the refresh
 * token at all.
 *
 * <p><strong>WHY THE ROUTE CARRIES NO STAFF TOKEN.</strong> It is on the API-key exempt
 * list: the refresh token IS the credential, so attaching an access token would prove
 * nothing the refresh token does not already prove.
 *
 * <p><strong>AND WHY A REFUSAL IS NOT AN ERROR.</strong> The server answers 200 whether or
 * not the token existed, precisely so that a caller cannot learn whether it did. The same
 * applies here: a failed sign-out must still clear the browser, because a user who asked
 * to sign out and is left holding a token is worse than one whose revocation was a no-op.
 * So the caller clears its own state regardless of what the server said.
 */
export async function logout(
  refreshToken: string | null,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<void> {
  // NOTHING TO REVOKE. The user was signed in with a token the app no longer holds, so
  // there is no server-side session to end.
  if (refreshToken === null) {
    return;
  }

  await apiRequest<Record<string, never>>({
    ...options,
    path: '/api/v1/auth/logout',
    method: 'POST',
    body: { refreshToken },
    auth: 'none',
  });
}
