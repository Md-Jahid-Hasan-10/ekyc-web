/**
 * WHO A ROUTE IS FOR.
 *
 * <p><strong>WHY THIS EXISTS.</strong> The shell's sign-out button used to be drawn
 * whenever a staff user happened to be signed in — and that is wrong, because the STAFF
 * SIGN-IN SURVIVES THE MOVE INTO THE CUSTOMER'S JOURNEY. The staff access token lives in
 * a module-level variable, the staff store is a plain in-memory store, and neither is
 * cleared when the app navigates. So:
 *
 * <ul>
 *   <li>A reviewer signs in at {@code /auth/login}.</li>
 *   <li>They are handed a customer's handoff link — or they simply open one, on the same
 *       browser, to see what the customer sees.</li>
 *   <li>They arrive at {@code /flow}. The staff store still says {@code signedIn: true},
 *       because nothing has signed them out.</li>
 *   <li>The customer's header draws a <strong>Sign out</strong> button.</li>
 * </ul>
 *
 * <p>Measured on 13 Dec 2026 against the running stack: the customer journey — the screen
 * with the document camera and the face-match prompt, on a phone, in a bank branch — carried
 * a button whose only job is to end a REVIEWER'S session. Pressing it would revoke the
 * reviewer's refresh token and throw the reviewer out of their console. The customer was
 * offered a button that had nothing to do with them.
 *
 * <p><strong>THE FIX IS THE ROUTE, NOT THE STORE.</strong> The question the shell is
 * actually asking is not "is anyone signed in?" but "whose surface is this?" Those are
 * different questions, and only the second one decides whether a staff affordance belongs
 * here. A customer surface is one where the STAFF is not the user, whatever the browser
 * happens to hold.
 *
 * <p><strong>WHY THE CUSTOMER ROUTES ARE NAMED EXPLICITLY.</strong> The alternative —
 * treating everything that is not {@code /review} or {@code /admin} as a customer route —
 * would make the sign-out button disappear from the login page, where it does not belong
 * either, and would hide it from the password-change route that a signed-in staff user is
 * forced through. Naming the customer routes is the honest statement: these three are the
 * customer's, and everything else is staff chrome.
 *
 * <p><strong>AND WHY THE STAFF ROUTES ARE ALSO NAMED.</strong> A whitelist that only said
 * "not a customer route" would put a sign-out button on the 404 page. The two lists
 * together say what each route is, and the default for a route in neither list is
 * <em>neither</em> — no sign-out button. A new route added later therefore gets no staff
 * chrome until somebody says it should, which is the safe direction to fail in.
 */

/**
 * The routes the CUSTOMER uses.
 *
 * <p>The customer holds a session token, not a staff credential. The handoff route is where
 * the bank's link is exchanged for that token; {@code /flow} is the journey itself; and
 * {@code /resume} is where a customer whose session lapsed finds their way back in.
 */
export const CUSTOMER_ROUTE_PREFIXES = ['/flow', '/resume'] as const;

/**
 * The routes the STAFF use.
 *
 * <p>The reviewer's queue, the two administrative consoles, and the settings page.
 *
 * <p><strong>WHY THE SETTINGS PAGE IS ON THIS LIST.</strong> The settings page is a
 * staff surface — it changes the signed-in staff member's own password, and it is
 * reached from the profile menu in the header. The header draws the profile menu and the
 * sign-out button only on a staff route, so without this the settings page would be the
 * ONE staff page whose own chrome disappeared the moment it opened: the user would arrive
 * there, and the header would be bare.
 *
 * <p><strong>AND IT IS NOT A CUSTOMER ROUTE.</strong> A customer holds no staff
 * credential and has no password to change here, so nothing about this route is the
 * customer's.
 */
export const STAFF_ROUTE_PREFIXES = ['/review', '/admin', '/settings'] as const;

/**
 * Whether the path is a prefix of one of the given prefixes.
 *
 * <p><strong>THE BOUNDARY IS A SEGMENT, NOT A CHARACTER.</strong> A plain
 * {@code startsWith} would put {@code /administrative} and {@code /resume-old} into the
 * customer and staff sets. The path is split into segments and the prefix is matched
 * segment by segment, so {@code /flow} matches {@code /flow} and {@code /flow/anything}
 * but not {@code /flowchart}.
 *
 * @param path the pathname
 * @param prefixes the prefixes to match
 * @returns true when the path is one of the prefixes or below one of them
 */
function matchesPrefix(path: string, prefixes: readonly string[]): boolean {
  const segments = path.split('/').filter((segment) => segment !== '');

  return prefixes.some((prefix) => {
    const prefixSegments = prefix.split('/').filter((segment) => segment !== '');
    return prefixSegments.every((segment, index) => segments[index] === segment);
  });
}

/**
 * Whether the path is a customer surface.
 *
 * @param path the pathname
 * @returns true when the customer uses this path
 */
export function isCustomerRoute(path: string): boolean {
  return matchesPrefix(path, CUSTOMER_ROUTE_PREFIXES);
}

/**
 * Whether the path is a staff surface.
 *
 * @param path the pathname
 * @returns true when staff use this path
 */
export function isStaffRoute(path: string): boolean {
  return matchesPrefix(path, STAFF_ROUTE_PREFIXES);
}
