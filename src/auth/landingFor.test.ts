import { describe, expect, it } from 'vitest';
import {
  canManageTenantSettings,
  canMonitorTenantRequests,
  canOpenPlatform,
  canOpenReview,
  canOpenStaff,
  canOpenTenant,
  landingFor,
  LANDINGS,
  STAFF_ROLES,
} from './landingFor';

/**
 * THE ROLE MAP AND THE ROUTES IT GUARDS.
 *
 * <p><strong>WHY THESE PREDICATES ARE TESTED AND NOT JUST USED.</strong> Each one is a
 * promise about what a role may do, and each one has a matching refusal on the server.
 * A predicate that is WIDER than the server's check offers a link the API will refuse —
 * a broken promise. A predicate that is NARROWER hides a page the user may open — a page
 * nobody can reach. So the width of each predicate is the thing being pinned here.
 */
describe('where a staff user lands', () => {
  it('sends a platform admin to the platform console', () => {
    expect(landingFor([STAFF_ROLES.platformAdmin])).toBe(LANDINGS.platform);
  });

  it('sends a tenant admin to the tenant console', () => {
    expect(landingFor([STAFF_ROLES.tenantAdmin])).toBe(LANDINGS.tenant);
  });

  it('sends a maker and a checker to the reviewer queue', () => {
    expect(landingFor([STAFF_ROLES.maker])).toBe(LANDINGS.review);
    expect(landingFor([STAFF_ROLES.checker])).toBe(LANDINGS.review);
  });

  it('prefers the platform console when a user holds BOTH administrative roles', () => {
    // A platform admin is anchored at a tenant, but their scope is every bank. If the
    // tenant console were checked first, a user holding both roles would land in one
    // bank's console and never see the platform one.
    expect(landingFor([STAFF_ROLES.platformAdmin, STAFF_ROLES.tenantAdmin])).toBe(
      LANDINGS.platform,
    );
  });
});

describe('who may open the platform console', () => {
  it('lets the platform admin in', () => {
    expect(canOpenPlatform([STAFF_ROLES.platformAdmin])).toBe(true);
  });

  it('refuses a tenant admin, a maker and a checker', () => {
    expect(canOpenPlatform([STAFF_ROLES.tenantAdmin])).toBe(false);
    expect(canOpenPlatform([STAFF_ROLES.maker])).toBe(false);
    expect(canOpenPlatform([STAFF_ROLES.checker])).toBe(false);
    expect(canOpenPlatform([])).toBe(false);
  });
});

describe('who may open the tenant console', () => {
  it('lets the tenant admin in', () => {
    expect(canOpenTenant([STAFF_ROLES.tenantAdmin])).toBe(true);
  });

  it('lets the platform admin in too', () => {
    // A platform admin manages every bank, and the tenant console is how a bank's
    // settings are reached. Refusing it would mean the platform admin could onboard a
    // bank and then not configure it.
    expect(canOpenTenant([STAFF_ROLES.platformAdmin])).toBe(true);
  });

  it('refuses a maker, a checker and a user with no role', () => {
    expect(canOpenTenant([STAFF_ROLES.maker])).toBe(false);
    expect(canOpenTenant([STAFF_ROLES.checker])).toBe(false);
    expect(canOpenTenant([])).toBe(false);
  });
});

describe('who may change the tenant\'s own settings', () => {
  it('lets the TENANT ADMIN in', () => {
    expect(canManageTenantSettings([STAFF_ROLES.tenantAdmin])).toBe(true);
  });

  it('refuses the PLATFORM ADMIN', () => {
    // THE BREAK: the platform administrator being let in here. The platform admin
    // onboards banks, but what ONE bank's customers are asked is that bank's own
    // decision — and the API refuses the platform administrator on this route. So this
    // predicate has to be NARROWER than canOpenTenant, or the console would offer a
    // link the server refuses.
    expect(canManageTenantSettings([STAFF_ROLES.platformAdmin])).toBe(false);
  });

  it('refuses a maker, a checker and a user with no role', () => {
    expect(canManageTenantSettings([STAFF_ROLES.maker])).toBe(false);
    expect(canManageTenantSettings([STAFF_ROLES.checker])).toBe(false);
    expect(canManageTenantSettings([])).toBe(false);
  });

  it('is NARROWER than the tenant console, on purpose', () => {
    // The two predicates disagree for exactly one role, and that disagreement is the
    // design: the console is a place the platform admin may go, the settings are a
    // decision the platform admin may not make.
    expect(canOpenTenant([STAFF_ROLES.platformAdmin])).toBe(true);
    expect(canManageTenantSettings([STAFF_ROLES.platformAdmin])).toBe(false);
  });
});

describe('who may open the admin\'s read-only monitoring', () => {
  it('lets the TENANT ADMIN in', () => {
    expect(canMonitorTenantRequests([STAFF_ROLES.tenantAdmin])).toBe(true);
  });

  it('refuses the PLATFORM ADMIN', () => {
    // THE BREAK: the platform administrator being let in here. The monitoring page
    // reads the BANK's review queue, and the API refuses the platform administrator on
    // that route — a bank's cases are reviewed by that bank's own staff. So this
    // predicate has to be NARROWER than canOpenTenant, or the console would offer a link
    // the server refuses.
    expect(canMonitorTenantRequests([STAFF_ROLES.platformAdmin])).toBe(false);
  });

  it('refuses a maker, a checker and a user with no role', () => {
    expect(canMonitorTenantRequests([STAFF_ROLES.maker])).toBe(false);
    expect(canMonitorTenantRequests([STAFF_ROLES.checker])).toBe(false);
    expect(canMonitorTenantRequests([])).toBe(false);
  });

  it('is NARROWER than the tenant console, on purpose', () => {
    // The platform administrator may OPEN the tenant console but may not MONITOR a
    // bank's cases. The two predicates disagree for exactly that one role, and that
    // disagreement is the design.
    expect(canOpenTenant([STAFF_ROLES.platformAdmin])).toBe(true);
    expect(canMonitorTenantRequests([STAFF_ROLES.platformAdmin])).toBe(false);
  });
});

describe('who may open the reviewer queue', () => {
  it('lets the reviewers in', () => {
    // The queue is the reviewer's WORKING page — the place a case is picked up and
    // decided — so it belongs to the maker and the checker.
    expect(canOpenReview([STAFF_ROLES.maker])).toBe(true);
    expect(canOpenReview([STAFF_ROLES.checker])).toBe(true);
  });

  it('refuses the TENANT ADMIN', () => {
    // THE BREAK: the tenant administrator being let into the reviewer's working page.
    // The API refuses an administrator on the decision endpoint, so an administrator has
    // no decision to make there; their view of the bank's cases is the Requests page,
    // which reads the same records and carries no decision control.
    expect(canOpenReview([STAFF_ROLES.tenantAdmin])).toBe(false);
  });

  it('refuses the PLATFORM ADMIN', () => {
    // THE BREAK: the platform administrator being let in here. The platform admin
    // manages every bank, but a bank's cases are that bank's own decision — and the API
    // refuses the platform administrator on this route. So this predicate has to be
    // NARROWER than "every role", or the console would offer a link the server refuses.
    expect(canOpenReview([STAFF_ROLES.platformAdmin])).toBe(false);
  });

  it('refuses a user with no role at all', () => {
    expect(canOpenReview([])).toBe(false);
  });
});

describe('who may open the tenant\'s staff list', () => {
  it('lets the TENANT ADMIN in', () => {
    expect(canOpenStaff([STAFF_ROLES.tenantAdmin])).toBe(true);
  });

  it('refuses the PLATFORM ADMIN', () => {
    // Hiring and removing a bank's people is that bank's own decision. The platform
    // administrator may READ a bank's staff through the platform console; they may not
    // change them, and the API refuses the platform administrator on the route.
    expect(canOpenStaff([STAFF_ROLES.platformAdmin])).toBe(false);
  });

  it('refuses a maker, a checker and a user with no role', () => {
    expect(canOpenStaff([STAFF_ROLES.maker])).toBe(false);
    expect(canOpenStaff([STAFF_ROLES.checker])).toBe(false);
    expect(canOpenStaff([])).toBe(false);
  });

  it('is NARROWER than the tenant console, on purpose', () => {
    // The platform admin may open the tenant console but not the staff list inside it.
    expect(canOpenTenant([STAFF_ROLES.platformAdmin])).toBe(true);
    expect(canOpenStaff([STAFF_ROLES.platformAdmin])).toBe(false);
  });
});
