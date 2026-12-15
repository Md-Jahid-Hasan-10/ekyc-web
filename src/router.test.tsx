import { describe, expect, it } from 'vitest';
import { matchRoutes } from 'react-router-dom';
import { routes } from './router';
import {
  LANDINGS,
  landingFor,
  STAFF_ROLES,
  canOpenReview,
  canStartSession,
} from '@/auth/landingFor';

/**
 * THE ROUTER AND THE LANDING MAP MUST AGREE.
 *
 * <p><strong>WHY THIS TEST EXISTS, AND WHAT IT WAS COSTING.</strong> The sign-in page
 * navigates to the path {@link landingFor} names. The router decides whether that path
 * opens a page. Those are two different files, and nothing connected them.
 *
 * <p>So the tenant admin's landing path was {@code /admin/tenant} while the route was
 * registered at {@code /admin/tenant/staff}. The {@code admin/*} splat STILL matched
 * {@code /admin/tenant}, so the layout rendered — the sidebar, the user's email, the
 * page heading — and the CHILD outlet was empty. The console looked alive and showed
 * nothing at all. A test that asserted "the login page navigates to /admin/tenant" would
 * have PASSED, because the login test declares its OWN routes: it proved the navigation
 * against a route table that was not the real one.
 *
 * <p><strong>SO THIS TEST USES THE REAL ROUTE TABLE.</strong> {@code matchRoutes} is
 * given {@link routes} — the exported table the app actually runs.
 */

/**
 * Whether a path opens a PAGE, or lands on a LAYOUT with an empty outlet.
 *
 * <p><strong>WHY THE LEAF'S OWN CHILDREN ARE THE DISCRIMINATOR.</strong> When a splat
 * route such as {@code admin/*} matches and NO child matches the remaining path,
 * {@code matchRoutes} returns the SPLAT ITSELF as the leaf. The chain therefore looks
 * superficially fine — the leaf has an element — but that element is the LAYOUT, and a
 * layout renders an empty outlet. That is the blank console.
 *
 * <p>The two cases are distinguishable by exactly one thing: a route that HAS children
 * is a layout, and a route that has none is a page. So the check is that the leaf has
 * no children of its own.
 *
 * <p>Measured, with the bug present:
 *
 * <pre>
 *   /admin/tenant  →  chain length 2, leaf path "admin/*", leaf HAS children   ← BLANK
 *   /admin/tenant  →  chain length 3, leaf path "tenant",   leaf has none       ← A PAGE
 * </pre>
 *
 * @param path the path to resolve
 * @returns the matched route chain
 */
function match(path: string) {
  return matchRoutes(routes, path) ?? [];
}

/**
 * Asserts that a path opens a page rather than a layout with an empty outlet.
 *
 * @param path the path that must open a page
 */
function expectOpensAPage(path: string) {
  const chain = match(path);
  const leaf = chain[chain.length - 1];

  expect(chain.length, `${path} matched no route at all`).toBeGreaterThan(0);

  // A leaf WITH children is a LAYOUT. The outlet inside it has no child to render, so
  // the user sees the console's chrome and none of its content.
  expect(
    leaf?.route.children,
    `${path} resolved to the LAYOUT "${leaf?.route.path}" and not to a page — the page's content would be blank`,
  ).toBeUndefined();
}

describe('the landing map and the router', () => {
  it('opens a page for every landing path', () => {
    for (const path of Object.values(LANDINGS)) {
      expectOpensAPage(path);
    }
  });

  it('sends a platform admin to the platform console', () => {
    expect(landingFor([STAFF_ROLES.platformAdmin])).toBe(LANDINGS.platform);
    expectOpensAPage(LANDINGS.platform);
  });

  it('sends a tenant admin to the tenant console', () => {
    expect(landingFor([STAFF_ROLES.tenantAdmin])).toBe(LANDINGS.tenant);
    expectOpensAPage(LANDINGS.tenant);
  });

  it('sends a maker or a checker to the reviewer queue', () => {
    expect(landingFor([STAFF_ROLES.maker])).toBe(LANDINGS.review);
    expect(landingFor([STAFF_ROLES.checker])).toBe(LANDINGS.review);
    expectOpensAPage(LANDINGS.review);
  });

  it('sends a user who must change their password to the password page first', () => {
    expect(LANDINGS.passwordChange).toBe('/auth/password-change');
    expectOpensAPage(LANDINGS.passwordChange);
  });

  it('opens the admin console root at the redirect, not at a layout', () => {
    // The admin console's own index redirects by role, so the chain is the layout plus
    // the redirect. The redirect is the LEAF, and it is an INDEX route.
    const chain = match('/admin');
    const leaf = chain[chain.length - 1];

    expect(leaf?.route.index).toBe(true);
    expect(leaf?.route.children).toBeUndefined();
  });

  it('opens the KYC-steps settings at a PAGE, not at the console shell', () => {
    // The admin console's splat would match this path even with no child route, and
    // the console would render its chrome with an empty outlet — a page that looks
    // alive and shows nothing. So the route has to name its own element.
    expectOpensAPage('/admin/tenant/kyc-steps');
  });

  it('opens the risk matrix at a PAGE, not at the console shell', () => {
    // THE SAME SHAPE AS THE KYC STEPS. The admin console's splat would match this path
    // even with no child route, and the console would render its chrome with an empty
    // outlet — a page that looks alive and shows nothing. So the route names its own
    // element.
    expectOpensAPage('/admin/tenant/risk-matrix');
  });

  it('opens the start-session page at a PAGE, not at the console shell', () => {
    // THE SAME SHAPE AS THE KYC STEPS AND THE RISK MATRIX. The admin console's splat
    // would match this path even with no child route, and the console would render its
    // chrome with an empty outlet — a page that looks alive and shows nothing. So the
    // route names its own element.
    expectOpensAPage('/admin/tenant/start-session');
  });

  /*
   * THE SETTINGS PAGE OPENS AT A PAGE.
   *
   * <p><strong>AND IT IS AT THE ROOT, NOT UNDER THE ADMIN CONSOLE.</strong> A maker and a
   * checker have no admin console — the console bounces them to the review queue — so a
   * settings page under {@code /admin} would be unreachable for two of the four roles it
   * is for. So the route is registered at {@code /settings}.
   */
  it('opens the settings page at a PAGE, not at the console shell', () => {
    expectOpensAPage('/settings');
  });
});

describe('the start-session route is gated on the tenant administrator alone', () => {
  /**
   * The roles the start-session route's own guard admits.
   *
   * <p><strong>WHY THIS IS READ OUT OF THE REAL ROUTE TABLE.</strong> The navigation hides
   * the link from a maker, a checker and the platform administrator, but a URL can be
   * typed — so the guard is what actually stops them, and the guard lives in a different
   * file from the navigation.
   */
  function allowedRolesFor(path: string): string[] {
    for (const entry of match(path)) {
      const element = entry.route.element as
        | { props?: { allowed?: string[] } }
        | undefined;

      const allowed = element?.props?.allowed;
      if (Array.isArray(allowed)) {
        return allowed;
      }
    }

    return [];
  }

  it('admits the TENANT ADMIN', () => {
    expect(allowedRolesFor('/admin/tenant/start-session')).toEqual([
      STAFF_ROLES.tenantAdmin,
    ]);
  });

  it('refuses the MAKER and the CHECKER', () => {
    // Starting a customer's journey is the administrator's act. A maker and a checker
    // work on cases that have already been opened.
    expect(allowedRolesFor('/admin/tenant/start-session')).not.toContain(STAFF_ROLES.maker);
    expect(allowedRolesFor('/admin/tenant/start-session')).not.toContain(STAFF_ROLES.checker);
  });

  it('refuses the PLATFORM ADMIN', () => {
    // The platform administrator is not tied to any one bank, so there is no bank whose
    // customer this would be.
    expect(allowedRolesFor('/admin/tenant/start-session')).not.toContain(
      STAFF_ROLES.platformAdmin,
    );
  });

  it('AGREES with the navigation — the guard admits exactly who may start a session', () => {
    // THE CLIENT'S TWO HALVES MUST AGREE. The sidebar decides whether to DRAW the link
    // and the guard decides whether to SERVE the page.
    const roleSets: string[][] = [
      [STAFF_ROLES.platformAdmin],
      [STAFF_ROLES.tenantAdmin],
      [STAFF_ROLES.maker],
      [STAFF_ROLES.checker],
      [STAFF_ROLES.maker, STAFF_ROLES.tenantAdmin],
      [],
    ];

    for (const roles of roleSets) {
      const guardAdmits = allowedRolesFor('/admin/tenant/start-session').some((role) =>
        roles.includes(role),
      );

      expect(guardAdmits, `roles ${JSON.stringify(roles)}`).toBe(canStartSession(roles));
    }
  });
});

describe('the resume path is two pages', () => {
  it('opens the NUMBER screen at a PAGE', () => {
    expectOpensAPage('/resume');
  });

  it('opens the CODE screen at a PAGE', () => {
    // THE SAME RULE. A route that renders a LAYOUT with an empty outlet is a page that
    // looks alive and shows nothing — and the resume path's second screen is exactly
    // where a customer would notice, because they have just asked for a code and are
    // waiting for the field to type it into.
    expectOpensAPage('/resume/verify');
  });

  it('does NOT swallow the CODE screen into the NUMBER screen', () => {
    // THE TRAP. "/resume/verify" is a CHILD path of "/resume", and a router that
    // matched the parent's own element for it would render the NUMBER screen again —
    // a customer who asked for a code would be shown the number field, and the code
    // they were sent would have nowhere to go.
    const chain = match('/resume/verify');
    const leaf = chain[chain.length - 1];

    expect(leaf?.route.path).toBe('resume/verify');
  });
});

describe('the review route is gated on the reviewers alone', () => {
  /**
   * The roles the review route's own guard admits.
   *
   * <p><strong>WHY THIS IS READ OUT OF THE REAL ROUTE TABLE.</strong> The navigation hides
   * the review-queue link from the tenant administrator, but a URL can be typed — so the
   * guard is what actually stops them, and the guard lives in a different file from the
   * navigation. Reading the roles out of the route table itself means a change to the
   * guard is caught here, and a change to the navigation alone is caught by the nav's own
   * test.
   *
   * <p><strong>WHY THE WHOLE CHAIN IS WALKED.</strong> The guard is on the PARENT route
   * ({@code review/*}), which wraps the page in a layout; the leaf is the page's own
   * child route and carries no guard. So the roles are read from whichever route in the
   * chain carries one.
   */
  function allowedRolesFor(path: string): string[] {
    for (const entry of match(path)) {
      const element = entry.route.element as
        | { props?: { allowed?: string[] } }
        | undefined;

      const allowed = element?.props?.allowed;
      if (Array.isArray(allowed)) {
        return allowed;
      }
    }

    return [];
  }

  it('admits the maker and the checker', () => {
    expect(allowedRolesFor('/review')).toEqual([
      STAFF_ROLES.maker,
      STAFF_ROLES.checker,
    ]);
  });

  it('refuses the TENANT ADMIN', () => {
    // THE BREAK: the tenant administrator being admitted to the reviewer's working page.
    // The API refuses an administrator on the decision endpoint, so an administrator has
    // no decision to make there; their view of the bank's cases is the Requests console.
    expect(allowedRolesFor('/review')).not.toContain(STAFF_ROLES.tenantAdmin);
  });

  it('refuses the PLATFORM ADMIN', () => {
    expect(allowedRolesFor('/review')).not.toContain(STAFF_ROLES.platformAdmin);
  });

  it('AGREES with the navigation — the guard admits exactly who may open the review queue', () => {
    // THE CLIENT'S TWO HALVES MUST AGREE. The sidebar decides whether to DRAW the link
    // and the guard decides whether to SERVE the page. If they disagree, one of them is
    // lying: a link the console shows and a route the server refuses is a broken promise,
    // and a link the console hides and a route the guard allows is a page nobody should
    // reach.
    const roleSets: string[][] = [
      [STAFF_ROLES.platformAdmin],
      [STAFF_ROLES.tenantAdmin],
      [STAFF_ROLES.maker],
      [STAFF_ROLES.checker],
      [STAFF_ROLES.maker, STAFF_ROLES.tenantAdmin],
      [],
    ];

    for (const roles of roleSets) {
      const guardAdmits = allowedRolesFor('/review').some((role) =>
        roles.includes(role),
      );

      expect(guardAdmits, `roles ${JSON.stringify(roles)}`).toBe(canOpenReview(roles));
    }
  });
});
