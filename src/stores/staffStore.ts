import { create } from 'zustand';
import type { AssignedBranch } from '@/features/admin/currentStaffApi';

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
  /**
   * The bank the signed-in user works for.
   *
   * <p><strong>WHY THE NAME IS IN THE STORE AND NOT FETCHED BY EVERY PAGE.</strong> The name
   * is on the top of every dashboard page, so fetching it in each page would be the same
   * request made once per navigation. It is fetched once, when the console opens, and held
   * here — where the roles already are.
   *
   * <p><strong>AND WHY NULL IS A FACT RATHER THAN AN ABSENCE.</strong> A platform
   * administrator works for every bank, so there is no one bank to name. The value is null
   * for them, and the header renders nothing — which is the correct answer, not a missing
   * one.
   */
  bankName: string | null;
  /**
   * The signed-in user's friendly role name, e.g. {@code Bank Admin} or {@code Checker}.
   *
   * <p><strong>THIS IS THE SERVER'S WORD, NOT THE CLIENT'S.</strong> The label names a
   * role the way the console's own navigation names it, so the same word appears in the
   * header and in the menu. A client-side copy of the list would be a second source of
   * truth, and it would be right until a role was added.
   *
   * <p><strong>AND IT IS NULL UNTIL THE SERVER HAS SAID.</strong> The login response does
   * not carry it — the login says who you are, and the current-user endpoint says what
   * you do — so the header has nothing to draw until that read succeeds. Null is not a
   * failure; it is "not known yet".
   */
  roleLabel: string | null;
  /**
   * The branch the signed-in user works at, or null.
   *
   * <p><strong>NULL IS A FACT, NOT AN ABSENCE.</strong> An administrator administers the
   * whole bank, so they are at no branch, and the header draws no branch line for them at
   * all. A maker with no assignment yet also has null — and the header says "No branch
   * assigned" rather than leaving a blank that looks broken.
   */
  branch: AssignedBranch | null;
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
  /**
   * Records the bank the signed-in user works for.
   *
   * <p><strong>THE NAME IS SET SEPARATELY, BECAUSE IT IS NOT PART OF THE SIGN-IN.</strong>
   * The login response carries the roles and the address, and nothing else — the bank's
   * name is a separate read, made once when the console opens. So the name arrives on its
   * own and does not disturb the identity that is already recorded.
   *
   * <p><strong>AND IT IS CLEARED ON SIGN-OUT LIKE EVERYTHING ELSE.</strong> A name left
   * behind after sign-out would be the previous user's bank on the next user's screen.
   */
  setBankName: (bankName: string | null) => void;
  /**
   * Records who the signed-in user is, as the header draws them.
   *
   * <p><strong>THE ROLE AND THE BRANCH ARRIVE TOGETHER, BECAUSE THEY COME FROM ONE READ.</strong>
   * The current-user endpoint answers "who am I" in one call, and the header draws the
   * role label and the branch line from that one answer. Splitting them across two reads
   * would mean the header could show a role with a branch from a different moment — and
   * a header showing "Maker · Rangpur" for somebody who has just been moved to Dhaka is
   * exactly the mistake this whole console exists to prevent.
   *
   * <p><strong>AND THEY ARE CLEARED ON SIGN-OUT LIKE EVERYTHING ELSE.</strong> A branch
   * left behind after sign-out would be the previous user's branch on the next user's
   * screen.
   *
   * @param roleLabel the friendly role name, or null
   * @param branch    the branch they work at, or null
   */
  setStaffProfile: (profile: { roleLabel: string | null; branch: AssignedBranch | null }) => void;
  /** Clears the identity — on sign-out or on a 401. */
  signOut: () => void;
  /** Records that the app has finished working out whether anyone is signed in. */
  finishRestoring: () => void;
}

const INITIAL_STAFF: StaffState = {
  email: null,
  roles: [],
  bankName: null,
  roleLabel: null,
  branch: null,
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

  setBankName: (bankName: string | null) => set({ bankName }),

  setStaffProfile: (profile: { roleLabel: string | null; branch: AssignedBranch | null }) =>
    set({ roleLabel: profile.roleLabel ?? null, branch: profile.branch ?? null }),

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
