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
 * <p><strong>EVERY ROLE MAY.</strong> A platform admin and a tenant admin are staff too,
 * and an admin who is asked to look at a case should be able to.
 *
 * @param roles the roles the user holds
 * @returns true when they may
 */
export function canOpenReview(roles: string[]): boolean {
  return roles.length > 0;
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
