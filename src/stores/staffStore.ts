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
}

/**
 * The store's shape: the data plus the actions that change it.
 *
 * <p>Split from {@link StaffState} on purpose — the state is the part that is reset to
 * its initial value on sign-out, and keeping the actions out of it means a reset
 * cannot leave a half-copied function behind.
 */
export interface StaffStore extends StaffState {
  /** Records the identity after a successful login. */
  signIn: (identity: { email: string; roles: string[] }) => void;
  /** Clears the identity — on sign-out or on a 401. */
  signOut: () => void;
}

const INITIAL_STAFF: StaffState = {
  email: null,
  roles: [],
  signedIn: false,
};

export const useStaffStore = create<StaffStore>((set) => ({
  ...INITIAL_STAFF,

  signIn: (identity: { email: string; roles: string[] }) =>
    set({
      email: identity.email,
      roles: identity.roles ?? [],
      signedIn: true,
    }),

  signOut: () => set({ ...INITIAL_STAFF }),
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
