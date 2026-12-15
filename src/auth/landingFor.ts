/**
 * WHERE A SIGNED-IN STAFF USER BELONGS.
 *
 * <p><strong>ONE LOGIN PAGE, AND THE ROLE DECIDES THE DESTINATION.</strong> The user asked
 * for exactly this: "the log in page should be same if a admin is logged in it should take
 * them to admin dashboard else if it is staff who logged in then take it to staff page."
 *
 * <p><strong>WHY THE MAP LIVES HERE AND NOT IN THE LOGIN PAGE.</strong> The login page
 * routes on success, and the ROUTER's guards decide what a user may open. If the two had
 * their own copies of the map they would disagree the moment a role was added — and the
 * disagreement would be a user who signs in successfully and lands on a page they cannot
 * use. One exported function, used by both.
 *
 * <p><strong>THE ROLE ORDER MATTERS, AND IT IS DELIBERATE.</strong> A platform admin is
 * anchored at a tenant, but their scope is every bank, so {@code PLATFORM_ADMIN} is checked
 * FIRST. A user who held both roles would otherwise land in the tenant console and never
 * see the platform one.
 */

/** The roles the platform knows, in the order they are checked. */
export const STAFF_ROLES = {
  platformAdmin: 'PLATFORM_ADMIN',
  tenantAdmin: 'TENANT_ADMIN',
  maker: 'MAKER',
  checker: 'CHECKER',
} as const;

/**
 * The destinations.
 */
export const LANDINGS = {
  platform: '/admin/platform',
  tenant: '/admin/tenant',
  review: '/review',
  passwordChange: '/auth/password-change',
} as const;

/**
 * Where a staff user with these roles lands.
 *
 * <p><strong>THE ORDER IS PLATFORM, THEN TENANT, THEN REVIEWER.</strong> See the module
 * javadoc.
 *
 * @param roles the roles the server returned
 * @returns the route to navigate to
 */
export function landingFor(roles: string[]): string {
  if (roles.includes(STAFF_ROLES.platformAdmin)) {
    return LANDINGS.platform;
  }

  if (roles.includes(STAFF_ROLES.tenantAdmin)) {
    return LANDINGS.tenant;
  }

  return LANDINGS.review;
}

/**
 * Whether the roles may open the platform console.
 *
 * @param roles the roles the user holds
 * @returns true when they may
 */
export function canOpenPlatform(roles: string[]): boolean {
  return roles.includes(STAFF_ROLES.platformAdmin);
}

/**
 * Whether the roles may open the tenant console.
 *
 * <p><strong>A PLATFORM ADMIN MAY OPEN IT TOO.</strong> A platform admin manages every
 * bank, and the tenant console is how a bank's settings are reached. Refusing the platform
 * admin the tenant console would mean the platform admin could onboard a bank and then not
 * configure it.
 *
 * @param roles the roles the user holds
 * @returns true when they may
 */
export function canOpenTenant(roles: string[]): boolean {
  return (
    roles.includes(STAFF_ROLES.platformAdmin) || roles.includes(STAFF_ROLES.tenantAdmin)
  );
}

/**
 * Whether the roles may open the reviewer queue.
 *
 * <p><strong>THE REVIEWERS ALONE, AND NOT THE TENANT ADMINISTRATOR.</strong> The queue is
 * the reviewer's WORKING page — the place a case is picked up, judged and decided. A bank's
 * cases are judged by that bank's own reviewers, and a tenant administrator is not one.
 *
 * <p><strong>AND NOT THE PLATFORM ADMINISTRATOR, FOR THE SAME REASON ONE STEP FURTHER
 * OUT.</strong> A platform administrator manages every bank — they onboard a tenant and
 * they see every tenant's staff through the platform console — but they are not one of the
 * bank's reviewers either.
 *
 * <p><strong>WHAT THE TENANT ADMINISTRATOR GETS INSTEAD.</strong> Their view of the bank's
 * cases is the Requests page ({@link canMonitorTenantRequests}), which reads the SAME
 * records over the SAME route and carries NO decision control at all. So removing the
 * review queue from their console takes away nothing they could actually do — the API
 * already refuses an administrator on the decision endpoint with a 403, and the reviewer's
 * page has no approve or reject button for them to press.
 *
 * <p>This is a separate predicate rather than a wider one, and the route is gated to the
 * same two roles. The two have to agree: a link the console shows and a route the server
 * refuses is a broken promise, and a link the console hides and a route the server allows
 * is a page nobody should reach.
 *
 * @param roles the roles the user holds
 * @returns true when they may
 */
export function canOpenReview(roles: string[]): boolean {
  return roles.includes(STAFF_ROLES.maker) || roles.includes(STAFF_ROLES.checker);
}

/**
 * Whether the roles may open the tenant's staff list.
 *
 * <p><strong>THE TENANT ADMINISTRATOR ALONE, AND NOT THE PLATFORM ADMINISTRATOR.</strong>
 *
 * <p>{@link canOpenTenant} lets the platform administrator into the tenant console as well,
 * because onboarding a bank and then not being able to configure it would be strange. But
 * the STAFF LIST is a different surface in a different direction: hiring and removing a
 * bank's people is that bank's own decision, and a platform administrator who could do it
 * could change who vets that bank's customers without the bank knowing.
 *
 * <p>The platform administrator can still SEE a bank's staff — that is the platform
 * console's whole point, and it is a read. What they cannot do is change them.
 *
 * @param roles the roles the user holds
 * @returns true when they may
 */
export function canOpenStaff(roles: string[]): boolean {
  return roles.includes(STAFF_ROLES.tenantAdmin);
}

/**
 * Whether the roles may change the tenant's own settings.
 *
 * <p><strong>TENANT ADMINISTRATOR ONLY, AND NOT THE PLATFORM ADMINISTRATOR.</strong>
 *
 * <p>{@link canOpenTenant} lets the platform administrator in as well, and for MOST of
 * the tenant console that is right: onboarding a bank and then not being able to
 * configure it would be strange. But this setting is different in kind — what ONE
 * bank's customers are asked is that bank's decision, and a platform administrator who
 * could make it could weaken a bank's identity checks without the bank knowing.
 *
 * <p>So this is a separate predicate rather than a wider one, and the API refuses the
 * platform administrator on the route too. The two have to agree: a link the console
 * shows and a route the server refuses is a broken promise, and a link the console
 * hides and a route the server allows is a page nobody can reach.
 *
 * @param roles the roles the user holds
 * @returns true when they may
 */
export function canManageTenantSettings(roles: string[]): boolean {
  return roles.includes(STAFF_ROLES.tenantAdmin);
}

/**
 * Whether the roles may open the admin's READ-ONLY request monitoring.
 *
 * <p><strong>TENANT ADMINISTRATOR ONLY, AND NOT THE PLATFORM ADMINISTRATOR.</strong>
 *
 * <p>The monitoring page reads the bank's own review queue — every branch's cases, the
 * pending ones and the decided ones — over the same route the reviewer uses. The tenant
 * administrator is the bank's own administrator, and "all of my branches' requests" is
 * exactly what they are for.
 *
 * <p>The platform administrator is a different thing entirely: they onboard banks and
 * manage the tier, and the API refuses them on the reviewer's case list with a 403 —
 * "A bank's cases are reviewed by that bank's own staff; the platform tier manages
 * banks." So the platform administrator must not be offered the link either: a link the
 * console shows and a route the server refuses is a broken promise.
 *
 * <p>This is the same shape as {@link canManageTenantSettings} and for the same reason:
 * the client and the server have to agree, or one of them is lying.
 *
 * @param roles the roles the user holds
 * @returns true when they may
 */
export function canMonitorTenantRequests(roles: string[]): boolean {
  return roles.includes(STAFF_ROLES.tenantAdmin);
}

/**
 * Whether the roles may start a customer's verification.
 *
 * <p><strong>TENANT ADMINISTRATOR ONLY.</strong> Starting a customer's journey is the
 * bank's own decision: which customer called, which file they are talking about, and
 * which of that bank's products the customer is applying for. A maker and a checker work
 * on cases that have already been opened; a platform administrator manages the tier and is
 * not tied to any one bank, so there is no bank whose customer this would be.
 *
 * <p>The API refuses all three on the route, so the navigation must not offer them the
 * link either — a link the console shows and a route the server refuses is a broken
 * promise.
 *
 * @param roles the roles the user holds
 * @returns true when they may
 */
export function canStartSession(roles: string[]): boolean {
  return roles.includes(STAFF_ROLES.tenantAdmin);
}
