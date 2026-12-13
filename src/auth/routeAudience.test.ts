import { describe, expect, it } from 'vitest';
import { isCustomerRoute, isStaffRoute } from './routeAudience';

/**
 * The route audience's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The shell decides whether to draw a
 * staff affordance — the sign-out button — by asking which SURFACE it is on. This test
 * pins that question's answers, because a wrong answer puts a reviewer's "Sign out"
 * button on a customer's document-camera screen.
 *
 * <p>The defect this module exists to close: the staff sign-in SURVIVES A NAVIGATION, so
 * a reviewer who opened a customer's handoff link on the same browser arrived at the
 * customer's journey with the staff session still live — and the customer's header drew
 * the sign-out button. Measured on 13 Dec 2026.
 */

describe('the route audience', () => {
  describe('the customer routes', () => {
    it('recognises the handoff and the journey', () => {
      expect(isCustomerRoute('/flow')).toBe(true);
      expect(isCustomerRoute('/flow/6f1a0e2b-0000-4000-8000-000000000001')).toBe(true);
      expect(isCustomerRoute('/resume')).toBe(true);
    });

    it('does NOT mistake a lookalike path for a customer route', () => {
      // The prefix is matched SEGMENT BY SEGMENT, so a character prefix would let
      // /flowchart and /resume-old in.
      expect(isCustomerRoute('/flowchart')).toBe(false);
      expect(isCustomerRoute('/resume-old')).toBe(false);
      expect(isCustomerRoute('/flows')).toBe(false);
    });
  });

  describe('the staff routes', () => {
    it('recognises the reviewer queue and the two admin consoles', () => {
      expect(isStaffRoute('/review')).toBe(true);
      expect(isStaffRoute('/review/case/6f1a0e2b')).toBe(true);
      expect(isStaffRoute('/admin/platform')).toBe(true);
      expect(isStaffRoute('/admin/tenant')).toBe(true);
      expect(isStaffRoute('/admin/tenant/branches')).toBe(true);
    });

    it('does NOT mistake a lookalike path for a staff route', () => {
      expect(isStaffRoute('/reviews')).toBe(false);
      expect(isStaffRoute('/administrative')).toBe(false);
    });
  });

  it('keeps the two sets disjoint', () => {
    // THE INVARIANT THE SHELL DEPENDS ON. A path may be a customer surface or a staff
    // surface, but never both — otherwise the sign-out button's gate is ambiguous.
    const paths = [
      '/flow',
      '/flow/6f1a0e2b',
      '/resume',
      '/review',
      '/admin/platform',
      '/admin/tenant',
      '/auth/login',
      '/',
    ];

    for (const path of paths) {
      expect(
        isCustomerRoute(path) && isStaffRoute(path),
        `${path} must not be both a customer surface and a staff surface`,
      ).toBe(false);
    }
  });

  it('leaves a path in neither set alone', () => {
    // The login page and the 404 page get NO staff chrome. A new route added later
    // therefore gets no sign-out button until somebody says it should — the safe
    // direction to fail in.
    expect(isCustomerRoute('/auth/login')).toBe(false);
    expect(isStaffRoute('/auth/login')).toBe(false);
    expect(isCustomerRoute('/nowhere')).toBe(false);
    expect(isStaffRoute('/nowhere')).toBe(false);
  });
});
