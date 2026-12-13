/**
 * The staff refresh token's durable home.
 *
 * <p><strong>WHY THE REFRESH TOKEN IS ON DISK AND THE ACCESS TOKEN IS NOT.</strong>
 *
 * <p>The two credentials have different blast radii and different lifetimes, and the
 * platform's own rules say so:
 *
 * <ul>
 *   <li>The <strong>access token</strong> is a 15-minute JWT that the server cannot revoke.
 *       It stays in memory. A reload loses it, and the client mints a new one from the
 *       refresh token — which is what makes the reload survive.</li>
 *   <li>The <strong>refresh token</strong> is a 7-day secret that the server CAN revoke,
 *       stores only as a SHA-256 hash, and rotates on every use. It is the credential that
 *       survives the reload, so it is the one that must be kept.</li>
 * </ul>
 *
 * <p><strong>THIS IS NOT THE CUSTOMER'S SESSION TOKEN.</strong> The rule that a token must
 * never touch {@code localStorage} exists for the CUSTOMER's session token — it is the
 * customer's PII, it is what the customer's document camera belongs to, and it is what makes
 * a shared handset safe (two people sharing one phone each resume their own session). A
 * staff refresh token is a bank employee's credential on the bank's own console, and the
 * customer flow never reads this module.
 *
 * <p><strong>THE SERVER IS THE ONE THAT ENFORCES THE LIFETIME.</strong> The stored token
 * carries no expiry of its own: the server knows when it expires and refuses it, and the
 * server's refusal is what ends the session. A client-side expiry would be a second copy of
 * a rule the server owns, and it would be wrong the moment the server's clock and the
 * browser's clock disagreed.
 *
 * <p><strong>AND THE SIGN-OUT PATH REMOVES IT.</strong> A user who signs out has their
 * refresh token revoked on the server AND deleted here, in that order — the server call
 * needs the token, so the local delete happens after it.
 */

/** The key the refresh token is stored under. */
const REFRESH_TOKEN_KEY = 'ekyc.staff.refreshToken';

/**
 * The key the signed-in user's address is stored under.
 *
 * <p><strong>THE ADDRESS IS NOT A SECRET, AND IT IS STORED BECAUSE THE REFRESH RESPONSE
 * DOES NOT CARRY IT.</strong> The server's refresh route answers with a new access token, a
 * new refresh token and the roles — and not the address. The address is in the access
 * token's claims, but decoding a JWT in the client to read a field the server already
 * knows is a needless copy of the token format. Storing the address at sign-in and
 * restoring it alongside the token is simpler, and it is a display value.
 */
const EMAIL_KEY = 'ekyc.staff.email';

/**
 * Reads the stored refresh token.
 *
 * <p><strong>EVERY FAILURE HERE IS "NO TOKEN", NOT A CRASH.</strong> Storage can be
 * unavailable — a browser in private mode, a disabled-cookies setting, a quota error, a
 * test environment without a {@code localStorage}. A client that threw on boot because
 * storage was unavailable would be a client that cannot start at all, which is strictly
 * worse than a client that starts signed out.
 *
 * @returns the stored refresh token, or null when there is none or storage is unavailable
 */
export function readStoredRefreshToken(): string | null {
  try {
    const value = window.localStorage.getItem(REFRESH_TOKEN_KEY);
    return value === null || value === '' ? null : value;
  } catch {
    // Storage is unavailable. The user is simply not signed in.
    return null;
  }
}

/**
 * Reads the stored email address.
 *
 * @returns the stored address, or null when there is none
 */
export function readStoredEmail(): string | null {
  try {
    const value = window.localStorage.getItem(EMAIL_KEY);
    return value === null || value === '' ? null : value;
  } catch {
    return null;
  }
}

/**
 * Stores the refresh token, replacing any previous one.
 *
 * <p><strong>THE REPLACEMENT IS THE POINT.</strong> The server rotates the refresh token on
 * every use, so this is called with a new token after every refresh. Writing it over the
 * old one is what keeps the next refresh working.
 */
export function writeStoredRefreshToken(token: string | null): void {
  try {
    if (token === null) {
      window.localStorage.removeItem(REFRESH_TOKEN_KEY);
      return;
    }
    window.localStorage.setItem(REFRESH_TOKEN_KEY, token);
  } catch {
    // Storage is unavailable. The session will not survive a reload, but the app still
    // works for as long as the tab is open — which is strictly better than crashing.
  }
}

/**
 * Stores the signed-in user's address.
 */
export function writeStoredEmail(email: string | null): void {
  try {
    if (email === null) {
      window.localStorage.removeItem(EMAIL_KEY);
      return;
    }
    window.localStorage.setItem(EMAIL_KEY, email);
  } catch {
    // Storage is unavailable. The address is only displayed, so losing it costs nothing
    // that the session itself depends on.
  }
}

/**
 * Removes the stored refresh token and the stored address.
 */
export function clearStoredRefreshToken(): void {
  writeStoredRefreshToken(null);
  writeStoredEmail(null);
}
