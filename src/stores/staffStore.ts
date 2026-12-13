import { create } from 'zustand';

/**
 * The signed-in staff user's identity.
 *
 * <p><strong>THE TOKEN IS NOT HERE.</strong> The staff access token lives in the API
 * client's own module-level variable, exactly as the customer's session token lives in the
 * session store's. This store holds the ROLES and the email — neither of which is a secret
 * — so the UI can decide which console to render and which navigation to show without
 * another round trip.
 *
 * <p><strong>Why the roles are held here AND read from the token.</strong> The token carries
 * the roles, and the API's own authorisation checks read the STORED rows — the token's roles
 * are a snapshot from the moment it was issued. So the store is a CONVENIENCE for the UI,
 * not an authorisation input. A role revoked on the server takes effect on the server's
 * next request; the store only decides what the sidebar draws.
 *
 * <p><strong>Why the roles are NOT persisted to localStorage.</strong> The token must not
 * survive a reload, and a persisted role list without the token would produce a console
 * that renders a navigation the user cannot use — they would be shown "platform tenants"
 * and then be refused every one of them. Better to show the login page and ask again.
 */
export interface StaffState {
  /** The signed-in user's email. */
  email: string | null;
  /** The roles the server returned at login. */
  roles: string[];
  /** Whether anyone is signed in. */
  signedIn: boolean;
  /**
   * Whether the app is still working out whether anyone is signed in.
   *
   * <p><strong>THIS IS THE FIX FOR "A REFRESH LOGS ME OUT".</strong> The staff access
   * token lives in memory, so immediately after a reload the app has no token and the
   * store says {@code signedIn: false}. The route guards read that flag and would send the
   * user to the login page — BEFORE the refresh token had been exchanged for a new access
   * token. The user would be bounced to the login page on every refresh, which is the bug
   * this flag exists to remove.
   *
   * <p>So the app boots into {@code restoring: true}: the guards WAIT instead of
   * redirecting, the session is exchanged, and the flag becomes {@code false} either way —
   * {@code signedIn: true} if the session was good, and a redirect to the login page if it
   * was not.
   */
  restoring: boolean;
}

/**
 * The store's shape: the data plus the actions that change it.
 *
 * <p>Split from {@link StaffState} on purpose — the state is the part that is reset to
 * its initial value on sign-out, and keeping the actions out of it means a reset
 * cannot leave a half-copied function behind.
 */
export interface StaffStore extends StaffState {
  /**
   * Records the identity after a successful login.
   *
   * <p><strong>THE ADDRESS MAY BE ABSENT.</strong> A restore reads the address from
   * durable storage, and the server's refresh response does not repeat it — so a
   * session restored from a token whose stored address was lost has ROLES but no
   * address. That is not a failure: the roles are what the navigation and the guards
   * need, and the address is only ever displayed. So the type says what is true, and
   * the shell renders an empty address rather than the word "undefined".
   */
  signIn: (identity: { email: string | null; roles: string[] }) => void;
  /** Clears the identity — on sign-out or on a 401. */
  signOut: () => void;
  /** Records that the app has finished working out whether anyone is signed in. */
  finishRestoring: () => void;
}

const INITIAL_STAFF: StaffState = {
  email: null,
  roles: [],
  signedIn: false,
  // The app starts by RESTORING, not by knowing. It becomes false once the answer is in.
  restoring: true,
};

export const useStaffStore = create<StaffStore>((set) => ({
  ...INITIAL_STAFF,

  signIn: (identity: { email: string | null; roles: string[] }) =>
    set({
      email: identity.email ?? null,
      roles: identity.roles ?? [],
      signedIn: true,
      restoring: false,
    }),

  signOut: () => set({ ...INITIAL_STAFF, restoring: false }),

  finishRestoring: () => set({ restoring: false }),
}));

/**
 * Whether the given roles include the wanted one.
 *
 * <p><strong>THE ROLE CODES ARE THE SERVER'S STRINGS.</strong> The API's CHECK constraint
 * admits exactly {@code MAKER}, {@code CHECKER}, {@code TENANT_ADMIN} and
 * {@code PLATFORM_ADMIN}, and the login response carries those strings. A helper that
 * compares against an enum would be a second copy of a list the server owns.
 *
 * @param roles the roles the user holds
 * @param wanted the role to look for
 * @returns true when the user holds it
 */
export function hasRole(roles: string[], wanted: string): boolean {
  return roles.includes(wanted);
}
