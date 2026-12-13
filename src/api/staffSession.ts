import { refresh } from '@/api/authApi';
import {
  getStaffRefreshToken,
  setStaffAccessToken,
  setStaffRefreshToken,
} from '@/api/client';
import { readStoredEmail, readStoredRefreshToken } from '@/stores/staffSessionStorage';

/**
 * Restoring a staff session after a reload.
 *
 * <p><strong>THE PROBLEM THIS SOLVES.</strong> The staff access token lives in memory and
 * is gone after a reload. The refresh token is stored durably, so it survives. Without this
 * module, a reviewer who pressed F5 was signed out — the app came back up with no access
 * token, the first protected request answered 401, and the global handler sent them to
 * the login page.
 *
 * <p><strong>THE FIX IS TO TRADE THE REFRESH TOKEN FOR AN ACCESS TOKEN ON BOOT.</strong>
 * The server's refresh route rotates the refresh token, so the call returns a NEW one; both
 * are stored, and the session is live again without anybody typing a password.
 */

/**
 * The outcome of a restore attempt.
 *
 * <p><strong>WHY THE ROLES COME BACK TOO.</strong> The staff store holds the roles so the
 * shell can draw the right navigation and the router can send the user to the right
 * console. A restore that produced an access token but no roles would land the user on a
 * page whose navigation was empty — the "console that renders a navigation the user cannot
 * use" failure the staff store's own javadoc describes. So the roles are restored with the
 * token, and they are the SERVER's roles, read fresh from the refresh response.
 */
export interface StaffSessionRestore {
  /** Whether a session was restored. */
  restored: boolean;
  /** The roles the server returned, when the restore succeeded. */
  roles: string[];
  /** The signed-in user's address, when the restore succeeded. */
  email: string | null;
}

/**
 * Restores the staff session from the stored refresh token.
 *
 * <p><strong>THE REFRESH TOKEN IS READ FROM STORAGE, NOT FROM MEMORY.</strong> This runs at
 * boot, before anything has had a chance to put a token in memory — the memory copy is
 * empty by definition at that moment. Reading the durable copy is the whole point.
 *
 * <p><strong>AND THE ROTATED TOKEN IS STORED BACK.</strong> The server revokes the token it
 * was given, so the durable copy must be replaced with the one that comes back. Skipping
 * that would leave a revoked token on disk, and the next refresh would present it — which
 * the server treats as a theft signal and answers by revoking the whole family.
 *
 * @returns whether a session was restored, and the roles it carries
 */
export async function restoreStaffSession(): Promise<StaffSessionRestore> {
  const stored = readStoredRefreshToken();
  if (stored === null) {
    // No stored refresh token, so there is no session to restore. This is the ordinary
    // case for a first-time visitor, and it must not be an error.
    return { restored: false, roles: [], email: null };
  }

  // The address is read BEFORE the refresh, because the refresh response does not carry
  // it and the store wants it.
  const email = readStoredEmail();

  try {
    const response = await refresh(stored);

    setStaffAccessToken(response.accessToken);
    setStaffRefreshToken(response.refreshToken);

    return { restored: true, roles: response.roles ?? [], email };
  } catch {
    // THE REFRESH WAS REFUSED, SO THE SESSION IS OVER.
    //
    // The server refuses a refresh token that is unknown, expired, revoked, or belongs to
    // a user who is no longer active. Every one of those means the same thing to the
    // user: sign in again. The stored token is removed so the next reload does not try
    // again, and the caller decides what to show.
    setStaffRefreshToken(null);
    return { restored: false, roles: [], email: null };
  }
}

/**
 * Refreshes the access token using the token held in memory.
 *
 * <p><strong>THIS IS THE PATH A LIVE SESSION TAKES WHEN ITS ACCESS TOKEN EXPIRES.</strong>
 * The refresh token is rotated on every use, so the new one is stored as it arrives.
 *
 * @returns whether the refresh succeeded
 */
export async function renewStaffAccessToken(): Promise<boolean> {
  const current = getStaffRefreshToken();
  if (current === null) {
    return false;
  }

  try {
    const response = await refresh(current);
    setStaffAccessToken(response.accessToken);
    setStaffRefreshToken(response.refreshToken);
    return true;
  } catch {
    // The refresh token itself was refused — the session is genuinely over. The stored
    // copy goes with it, so a reload does not retry a dead credential.
    setStaffRefreshToken(null);
    return false;
  }
}
