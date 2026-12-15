import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useStaffStore } from '@/stores/staffStore';
import { RequirePlatformAdmin, RequireRoles } from './RoleGuard';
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

/**
 * THE PLATFORM ADMINISTRATOR GUARD.
 *
 * <p><strong>WHY IT IS A SEPARATE GUARD AND NOT {@code RequireRoles}.</strong> The
 * platform route's guard cannot name one fixed destination for a refused user: the
 * platform one would send them straight back to the guarded route — an infinite loop —
 * and the tenant one would send a maker to a route that refuses them, which is the same
 * loop with an extra step. So the destination depends on the ROLE, and these tests pin
 * each role's destination AND that none of them loops.
 */
describe('the platform administrator guard', () => {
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

  /**
   * Renders the platform guard, with a route for EVERY landing — so a loop would be
   * visible as the guarded page coming back, and a wrong destination as the wrong page.
   */
  function renderPlatformGuard() {
    return render(
      <MemoryRouter initialEntries={['/admin/platform']}>
        <Routes>
          <Route
            path="/admin/platform"
            element={
              <RequirePlatformAdmin>
                <p>the platform directory</p>
              </RequirePlatformAdmin>
            }
          />
          <Route path="/admin/tenant" element={<p>the tenant console</p>} />
          <Route path="/review" element={<p>the review queue</p>} />
          <Route path="/auth/login" element={<p>the login page</p>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('admits a platform administrator', () => {
    act(() => {
      useStaffStore
        .getState()
        .signIn({ email: 'platform@ekyc.local', roles: [STAFF_ROLES.platformAdmin] });
    });

    renderPlatformGuard();

    expect(screen.getByText('the platform directory')).toBeTruthy();
  });

  it('sends a TENANT ADMIN to their own console', async () => {
    // THE BREAK: the tenant administrator reaching the platform's directory of every
    // bank. The directory is where a bank's activation is changed, so the gap sat
    // directly on top of the feature the route carries.
    act(() => {
      useStaffStore
        .getState()
        .signIn({ email: 'admin@demobank.bd', roles: [STAFF_ROLES.tenantAdmin] });
    });

    renderPlatformGuard();

    await waitFor(() => {
      expect(screen.getByText('the tenant console')).toBeTruthy();
    });
    expect(screen.queryByText('the platform directory')).toBeNull();
  });

  it('sends a MAKER to the review queue', async () => {
    act(() => {
      useStaffStore
        .getState()
        .signIn({ email: 'maker@demobank.bd', roles: [STAFF_ROLES.maker] });
    });

    renderPlatformGuard();

    await waitFor(() => {
      expect(screen.getByText('the review queue')).toBeTruthy();
    });
    expect(screen.queryByText('the platform directory')).toBeNull();
  });

  it('sends a CHECKER to the review queue', async () => {
    act(() => {
      useStaffStore
        .getState()
        .signIn({ email: 'checker@demobank.bd', roles: [STAFF_ROLES.checker] });
    });

    renderPlatformGuard();

    await waitFor(() => {
      expect(screen.getByText('the review queue')).toBeTruthy();
    });
    expect(screen.queryByText('the platform directory')).toBeNull();
  });

  it('sends a signed-out visitor to the login page', async () => {
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: false });
    });

    renderPlatformGuard();

    await waitFor(() => {
      expect(screen.getByText('the login page')).toBeTruthy();
    });
    expect(screen.queryByText('the platform directory')).toBeNull();
  });

  it('WAITS while the session is being restored instead of redirecting', async () => {
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: true });
    });

    renderPlatformGuard();

    await waitFor(() => {
      expect(screen.queryByText('the login page')).toBeNull();
    });
    expect(screen.queryByText('the platform directory')).toBeNull();
  });
});
