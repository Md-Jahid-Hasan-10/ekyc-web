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
  /**
   * The address the session belongs to.
   *
   * <p>The server resolved the tenant from this address, so it is the server that says
   * which one it was — not the client.
   */
  email?: string;
  /** The token's expiry, as an ISO timestamp. */
  expiresAt?: string;
  /** The token's lifetime, in seconds. */
  expiresInSeconds?: number;
}

/**
 * The response to setting a first password.
 *
 * <p><strong>THIS IS THE SAME SHAPE AS A LOGIN, AND IT HAS TO BE.</strong> The acceptance
 * of an invitation now issues the session, so the invitee lands in the console their role
 * opens rather than being bounced to the sign-in page to type the password they have just
 * chosen a second time.
 */
export interface PasswordSetResponse {
  /** The staff access token, so the user does not have to sign in again. */
  accessToken: string;
  /**
   * The refresh token.
   *
   * <p><strong>IT IS HERE BECAUSE IT IS THE ONLY CREDENTIAL THAT CAN BE REVOKED.</strong> A
   * JWT cannot be withdrawn, so the sign-out route needs the refresh token — and an invitee
   * who never got one would have a session they could not end.
   */
  refreshToken?: string;
  /** The staff user's id. */
  userId?: string;
  /**
   * The roles the user holds.
   *
   * <p><strong>THIS IS WHAT DECIDES WHERE THE USER LANDS.</strong> The same map the login
   * page uses, so an invitee and a sign-in user end up in the same place.
   */
  roles: string[];
  /**
   * The address the session belongs to.
   *
   * <p>The invitee knows their own address, but the server is the one that decided which
   * address the invitation named — so the server is the one that says.
   */
  email?: string;
  /** Whether the password must still be changed. */
  mustChangePassword: boolean;
}

/**
 * The response to changing a password.
 *
 * <p><strong>THE SERVER ANSWERS WITH AN EMPTY BODY, AND THAT IS WHY THIS TYPE IS
 * EMPTY.</strong> The endpoint returns {@code ApiResponse.empty()}, so {@code data} is an
 * empty object. The old type declared {@code changed: boolean}, which the server has never
 * sent — so a caller that read {@code response.changed} was reading {@code undefined}
 * from a body that had no such field.
 *
 * <p><strong>AND A REFUSAL NEVER REACHES THIS FUNCTION.</strong> A wrong current password,
 * a weak password and a mismatched confirmation all come back as an {@link ApiError},
 * which {@link apiRequest} throws. So "the promise resolved" is the success signal, and
 * the empty body is not missing information — it is the whole of it.
 */
export type PasswordChangeResponse = Record<string, never>;

/**
 * The response to a refresh.
 *
 * <p><strong>THE REFRESH TOKEN COMES BACK AGAIN, AND IT IS NOT THE SAME ONE.</strong> The
 * server rotates it: the presented token is revoked and a new one is issued in the same
 * transaction. So a client that refreshed and then kept the OLD token would find it
 * revoked on the next refresh — and, because the server treats a revoked token being
 * presented as a theft signal, it would revoke the whole family.
 */
export interface RefreshResponse {
  /** The new staff access token. */
  accessToken: string;
  /** The new refresh token. The old one is now revoked. */
  refreshToken: string;
  /** The access token's lifetime, in seconds. */
  expiresInSeconds: number;
  /** The roles the user holds now. */
  roles: string[];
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
 * Sets the first password, using an invitation token.
 *
 * <p><strong>THIS USED TO POST TO {@code /api/v1/auth/password-set}, WHICH THE API HAS NEVER
 * SERVED.</strong> The API's route is {@code /api/v1/auth/accept-invite}, and it expects
 * {@code invitationToken} and {@code password}. So the page was calling a URL that returned
 * 401 for every invitee, and no tenant administrator could ever complete their sign-up —
 * the one screen that makes the platform usable by a new bank.
 *
 * <p><strong>THE FIELD NAMES ARE THE API'S, NOT THE PAGE'S.</strong> The page called it an
 * "invitation code"; the API calls it a token. The name in the request body is what matters
 * and the API's spelling is the one that works.
 *
 * <p><strong>NO STAFF TOKEN IS SENT, AND NONE IS NEEDED.</strong> The invitation token IS
 * the credential on this path — the invitee has no session yet. This is why the route is on
 * the API-key exempt list: it is one of the few places where the caller holds no credential
 * and is being given one.
 */
export async function setPassword(
  payload: { invitationToken: string; password: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<PasswordSetResponse> {
  return apiRequest<PasswordSetResponse>({
    ...options,
    path: '/api/v1/auth/accept-invite',
    method: 'POST',
    body: payload,
    auth: 'none',
  });
}

/**
 * Changes the password of a signed-in staff user.
 *
 * <p><strong>THIS USED TO POST TO {@code /api/v1/auth/password-change}, WHICH THE API HAS
 * NEVER SERVED.</strong> The API's route is {@code /dashboard/v1/auth/change-password},
 * and it is on the DASHBOARD because the endpoint needs the caller's identity — the
 * server takes the user from the staff JWT, never from the request body. So the old path
 * asked the API's API-key-protected prefix for a route it does not have, and the answer
 * was a 401: the request never reached the endpoint at all. Every password change made
 * from this app failed, including the forced one.
 *
 * <p><strong>AND THE CONFIRMATION IS SENT, BECAUSE THE SERVER CHECKS THE PAIR.</strong>
 * The form compares the two fields before it submits so a mistyped password is caught at
 * the field. But the form is the client, and the client is not the security boundary —
 * so the server checks the pair too, and the request carries both.
 *
 * @param payload the current password, the new password, and the new password again
 */
export async function changePassword(
  payload: { currentPassword: string; newPassword: string; confirmPassword: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<PasswordChangeResponse> {
  return apiRequest<PasswordChangeResponse>({
    ...options,
    path: '/dashboard/v1/auth/change-password',
    method: 'POST',
    body: payload,
    // The staff token IS attached here — the user is signed in, they are changing their
    // own password.
    auth: 'staff',
  });
}

/**
 * The response to a successful password reset.
 */
export interface PasswordResetResponse {
  /** Whether the password was changed. */
  changed: boolean;
}

/**
 * Sets a new password with a reset key.
 *
 * <p><strong>THE RESET KEY IS THE CREDENTIAL, AND NO SESSION IS SENT.</strong> The person
 * holding the key cannot sign in yet — that is the whole point of the key: it is how they
 * get back into an account whose password they have forgotten. So the route is on the
 * API-key exempt list and no staff token is attached.
 *
 * <p><strong>THE ROUTE IS THE ONE THE API SERVES.</strong> The API's route is
 * {@code /api/v1/auth/reset-password}, and it expects {@code resetToken} and
 * {@code newPassword}. The page calls it "reset key" because that is what the
 * administrator calls it; the request body uses the API's spelling, because the request
 * body is what the API reads.
 */
export async function resetPassword(
  payload: { resetToken: string; newPassword: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<PasswordResetResponse> {
  return apiRequest<PasswordResetResponse>({
    ...options,
    path: '/api/v1/auth/reset-password',
    method: 'POST',
    body: payload,
    // NO STAFF TOKEN. The person holding the key has no session — that is the situation
    // this route exists for.
    auth: 'none',
  });
}

/**
 * Exchanges a refresh token for a new pair of tokens.
 *
 * <p><strong>THIS IS THE CALL THAT MAKES THE SESSION SURVIVE A RELOAD.</strong> The access
 * token lives in memory and is gone after a refresh; the refresh token is held durably. So
 * on a reload the client calls this with the stored refresh token and gets a fresh access
 * token — and the user's session is intact without them typing a password.
 *
 * <p><strong>THE REFRESH TOKEN IS ROTATED, SO THE RESPONSE MUST BE STORED.</strong> The
 * server revokes the presented token and issues a new one in the same transaction. A client
 * that called this and kept the old token would present a revoked token next time — and a
 * revoked token presented to the server is the theft signal, which revokes the whole
 * family. So {@link RefreshResponse.refreshToken} is not optional, and it must be written
 * over the old one the moment the call returns.
 *
 * <p><strong>AND THE UNAUTHORIZED HANDLER IS SUPPRESSED.</strong> A failed refresh means the
 * session is genuinely over, and the caller decides what to do about it. If the global 401
 * handler also fired, it would navigate away while the caller was already handling the
 * failure — and for a customer-facing path, a refresh failure is not a "your session expired,
 * go to the resume page" event.
 */
export async function refresh(
  refreshToken: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<RefreshResponse> {
  return apiRequest<RefreshResponse>({
    ...options,
    path: '/api/v1/auth/refresh',
    method: 'POST',
    body: { refreshToken },
    auth: 'none',
    // A refused refresh must NOT raise the global 401 handler. The caller decides what a
    // failed refresh means, and the handler would navigate out from under it.
    skipUnauthorizedHandler: true,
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
