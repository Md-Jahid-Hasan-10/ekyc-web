import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { useStaffStore } from '@/stores/staffStore';
import { AdminLayout } from './AdminLayout';

/**
 * The admin console layout's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> Two things, and the second is the one
 * that matters.
 *
 * <ol>
 *   <li><strong>WHO MAY OPEN THE CONSOLE.</strong> A MAKER or a CHECKER has no admin
 *       console at all, and is sent to the reviewer queue — which is where their sign-in
 *       would have put them anyway. A TENANT_ADMIN and a PLATFORM_ADMIN are admitted.</li>
 *   <li><strong>THE GUARD WAITS FOR THE SESSION RESTORE.</strong> This is the
 *       "a refresh logs me out" bug. The access token lives in memory, so immediately
 *       after a reload the store says "not signed in" and the guard would redirect —
 *       throwing the user out on every single refresh, before the refresh token had
 *       been exchanged. So while the restore is in flight the guard waits.</li>
 * </ol>
 *
 * <p><strong>THE BREAK EACH TEST NAMES.</strong> The waiting tests fail if the guard
 * redirects on an unknown answer; the failure test fails if the guard hangs forever
 * instead of redirecting once the answer is known. Both directions have to hold: a
 * guard that always waits is a console nobody can open.
 */

function renderLayout() {
  return render(
    <I18nProvider initialLocale="en">
      <MemoryRouter initialEntries={['/admin/tenant']}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route path="tenant" element={<p>the tenant console</p>} />
          </Route>
          <Route path="/review" element={<p>the review queue</p>} />
          <Route path="/auth/login" element={<p>the login page</p>} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe('the admin console layout', () => {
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

  it('sends a signed-out visitor to the login page instead of the console', async () => {
    // THE RESTORE HAS FINISHED, AND IT FOUND NOTHING. In the real app the restorer
    // always runs and always clears the flag — a visitor with no stored token is
    // "restored: false", which clears the flag and leaves the guard with a known
    // answer. The test states that end state directly.
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: false });
    });

    renderLayout();

    await waitFor(() => {
      expect(screen.getByText('the login page')).toBeTruthy();
    });
    expect(screen.queryByText('the tenant console')).toBeNull();
  });

  it('admits a tenant administrator to the tenant console', () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'admin@demobank.bd', roles: ['TENANT_ADMIN'] });
    });

    renderLayout();

    expect(screen.getByText('the tenant console')).toBeTruthy();
    expect(screen.queryByText('the login page')).toBeNull();
  });

  it('sends a maker to the reviewer queue — they have no admin console', async () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@demobank.bd', roles: ['MAKER'] });
    });

    renderLayout();

    await waitFor(() => {
      expect(screen.getByText('the review queue')).toBeTruthy();
    });
  });

  it('admits a platform administrator, and shows them ONLY "All banks"', () => {
    // The platform administrator's console is the tenant directory — every bank. What
    // they must NOT be offered is one bank's staff list or one bank's review queue.
    act(() => {
      useStaffStore.getState().signIn({ email: 'platform@ekyc.local', roles: ['PLATFORM_ADMIN'] });
    });

    renderLayout();

    expect(screen.getByText('the tenant console')).toBeTruthy();
    expect(screen.queryByText('the login page')).toBeNull();

    // THE BREAK: "Staff" or "Review queue" appearing for the platform administrator.
    const labels = screen
      .getAllByRole('link')
      .map((link) => link.textContent?.trim() ?? '');
    expect(labels).toEqual(['All banks']);
  });

  it('BREAK: WAITS while the session is being restored instead of redirecting', async () => {
    // THE STATE IMMEDIATELY AFTER A RELOAD. The answer is not known yet.
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: true });
    });

    renderLayout();

    // THE LOGIN PAGE IS NOT SHOWN. The user IS signed in — they are merely not yet
    // known to be — and a redirect on an unknown answer is how a signed-in admin gets
    // thrown out on every refresh.
    await waitFor(() => {
      expect(screen.queryByText('the login page')).toBeNull();
    });
    // AND THE CONSOLE IS NOT SHOWN EITHER. The guard does not guess.
    expect(screen.queryByText('the tenant console')).toBeNull();
  });

  it('BREAK: admits the admin once the restore finishes and the session is good', async () => {
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: true });
    });

    renderLayout();

    act(() => {
      useStaffStore
        .getState()
        .signIn({ email: 'admin@demobank.bd', roles: ['TENANT_ADMIN'] });
    });

    expect(screen.getByText('the tenant console')).toBeTruthy();
    expect(screen.queryByText('the login page')).toBeNull();
  });

  it('BREAK: sends the user to the login page when the restore finishes and the session is NOT good', async () => {
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: true });
    });

    renderLayout();

    // THE RESTORE FAILED. The flag is cleared and the guard now acts on a known
    // answer — so it redirects. A guard that only ever waits is a console nobody can
    // open, so this direction has to hold too.
    act(() => {
      useStaffStore.getState().finishRestoring();
    });

    await waitFor(() => {
      expect(screen.getByText('the login page')).toBeTruthy();
    });
  });
});
