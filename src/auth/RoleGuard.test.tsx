import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useStaffStore } from '@/stores/staffStore';
import { RequireRoles } from './RoleGuard';
import { STAFF_ROLES } from './landingFor';

/**
 * THE ROUTE GUARD — THE ANSWER TO "MAY THIS USER OPEN THIS URL".
 *
 * <p><strong>WHY THIS IS TESTED AT ALL.</strong> The navigation hides a link, but a URL can
 * be typed. A platform administrator who types {@code /review} must not be shown a bank's
 * cases — and the sidebar hiding the link is not what stops them, the guard is.
 *
 * <p><strong>THE THREE ANSWERS THE GUARD CAN GIVE.</strong> Wait (the session is being
 * restored and the answer is not known), redirect to the login page (nobody is signed in),
 * and redirect to the route's own destination (signed in, but without the role). Each is
 * pinned here, because a guard that always waits is a console nobody can open and a guard
 * that redirects on an unknown answer throws signed-in users out on every refresh.
 */
function renderGuard(allowed: string[], redirectTo: string) {
  return render(
    <MemoryRouter initialEntries={['/guarded']}>
      <Routes>
        <Route
          path="/guarded"
          element={
            <RequireRoles allowed={allowed} redirectTo={redirectTo}>
              <p>the guarded page</p>
            </RequireRoles>
          }
        />
        <Route path={redirectTo} element={<p>the destination page</p>} />
        <Route path="/auth/login" element={<p>the login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('the role guard', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: () => Promise.resolve({ data: {}, error: null, requestId: 'r' }),
      }) as unknown as Response,
    ) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    act(() => {
      useStaffStore.getState().signOut();
    });
  });

  it('admits a user holding one of the allowed roles', () => {
    act(() => {
      useStaffStore
        .getState()
        .signIn({ email: 'admin@demobank.bd', roles: [STAFF_ROLES.tenantAdmin] });
    });

    renderGuard([STAFF_ROLES.tenantAdmin], '/admin/platform');

    expect(screen.getByText('the guarded page')).toBeTruthy();
  });

  it('redirects a signed-in user without the role to the route\'s destination', async () => {
    // THE BREAK: the platform administrator opening the tenant admin's staff list.
    // The guard sends them to the platform console — the one console they DO own —
    // instead of serving a page they may not open.
    act(() => {
      useStaffStore
        .getState()
        .signIn({ email: 'platform@ekyc.local', roles: [STAFF_ROLES.platformAdmin] });
    });

    renderGuard([STAFF_ROLES.tenantAdmin], '/admin/platform');

    await waitFor(() => {
      expect(screen.getByText('the destination page')).toBeTruthy();
    });
    expect(screen.queryByText('the guarded page')).toBeNull();
  });

  it('redirects a signed-out visitor to the login page', async () => {
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: false });
    });

    renderGuard([STAFF_ROLES.tenantAdmin], '/admin/platform');

    await waitFor(() => {
      expect(screen.getByText('the login page')).toBeTruthy();
    });
    expect(screen.queryByText('the guarded page')).toBeNull();
  });

  it('WAITS while the session is being restored instead of redirecting', async () => {
    // THE STATE IMMEDIATELY AFTER A RELOAD. The answer is not known yet.
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: true });
    });

    renderGuard([STAFF_ROLES.tenantAdmin], '/admin/platform');

    // NEITHER PAGE IS SHOWN. The guard does not guess, because guessing wrong throws a
    // signed-in user out on every single refresh.
    await waitFor(() => {
      expect(screen.queryByText('the login page')).toBeNull();
    });
    expect(screen.queryByText('the guarded page')).toBeNull();
  });

  it('admits a user holding ONE of several allowed roles', () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'checker@demobank.bd', roles: [STAFF_ROLES.checker] });
    });

    renderGuard(
      [STAFF_ROLES.maker, STAFF_ROLES.checker, STAFF_ROLES.tenantAdmin],
      '/admin/platform',
    );

    expect(screen.getByText('the guarded page')).toBeTruthy();
  });
});
