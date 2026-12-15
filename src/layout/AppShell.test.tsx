import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { setStaffAccessToken, setStaffRefreshToken } from '@/api/client';
import { useStaffStore } from '@/stores/staffStore';
import { AppShell } from './AppShell';

/**
 * The shell's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The shell is the frame every screen sits
 * in, and the sign-out button is the only thing in it that depends on who is looking at
 * it. The property that matters:
 *
 * <ul>
 *   <li><strong>A CUSTOMER NEVER SEES THE SIGN-OUT BUTTON.</strong> A customer never
 *       holds a staff credential, and the shell's chrome is deliberately spare — every
 *       element in the frame is an element the customer might read by mistake, and a
 *       pixel of header is a pixel the document camera does not get.</li>
 *   <li><strong>A SIGNED-IN STAFF USER ALWAYS DOES, ON A STAFF ROUTE.</strong> A reviewer
 *       who cannot end their own session cannot hand a shared branch machine on to the
 *       next person.</li>
 * </ul>
 */

/**
 * Renders the shell with a page inside it.
 *
 * @param path the pathname to render at
 */
function renderShell(path = '/') {
  return render(
    <I18nProvider initialLocale="en">
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="*" element={<p>the page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe('the shell', () => {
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
    setStaffAccessToken(null);
    setStaffRefreshToken(null);
    // THE RESET IS INSIDE act() TOO. It re-renders whatever the shell left mounted, and
    // an update outside act() is a warning about work the test did not wait for.
    act(() => {
      useStaffStore.getState().signOut();
    });
  });

  it('shows NO sign-out button to a customer, who holds no staff credential', () => {
    renderShell();

    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    // AND THE PAGE STILL RENDERS. The button's absence is not the page's absence.
    expect(screen.getByText('the page')).toBeTruthy();
  });

  it('shows the sign-out button to a signed-in staff user on a staff route', () => {
    // THE SIGN-IN IS INSIDE act(), because the store's update re-renders the shell, and
    // a state update outside act() warns about work the assertion did not wait for.
    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@demobank.bd', roles: ['MAKER'] });
    });

    renderShell('/review');

    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  /**
   * THE DEFECT THIS HOLDS DOWN.
   *
   * <p>The staff sign-in SURVIVES A NAVIGATION — the access token is a module-level
   * variable and the staff store is plain in-memory state, and neither is cleared by
   * moving into the customer's journey. So a reviewer who opened a customer's handoff
   * link on the same browser arrived at the customer's flow with {@code signedIn} still
   * true, and the customer's header drew a <strong>Sign out</strong> button whose only
   * job is to revoke the REVIEWER's refresh token. Measured on 13 Dec 2026.
   *
   * <p>So the button's gate is the SURFACE, not just the sign-in state.
   */
  it('shows NO sign-out button on the CUSTOMER journey, even to a signed-in staff user', () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@demobank.bd', roles: ['MAKER'] });
    });

    // THE HANDOFF, AND THE JOURNEY ITSELF. Both are the customer's.
    renderShell('/flow/6f1a0e2b-0000-4000-8000-000000000001');
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();

    // THE RESUME PAGE. The customer's too.
    renderShell('/resume');
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });

  /**
   * AND THE SAME ON THE ADMIN CONSOLES, WHICH ARE STAFF ROUTES.
   */
  it('shows the sign-out button on the admin consoles', () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'admin@demobank.bd', roles: ['TENANT_ADMIN'] });
    });

    renderShell('/admin/tenant');
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });

  it('carries the product name and NOTHING ELSE in the header', () => {
    // THE BREAK: the tagline coming back. It used to read "Secure, simple, in your
    // language" — a promise the screen could not keep, because the language switcher is a
    // small select in the corner and a customer who never noticed it was reading a Bangla
    // app under an English promise. And it was the second line of a header that sits on
    // every screen the customer ever sees, including the document camera's.
    renderShell();

    expect(screen.getByText('eKYC Verification')).toBeTruthy();
    expect(screen.queryByText('Secure, simple, in your language')).toBeNull();
  });

  it('still offers the language switcher, so Bangla is one tap away', () => {
    // THE OTHER DIRECTION. Dropping the tagline must not drop the switcher: the
    // customers this app serves read Bangla, and the default moving to English does not
    // remove the Bangla catalogue — it only changes which one the app opens in.
    renderShell();

    expect(screen.getByRole('combobox')).toBeTruthy();
  });

  /*
   * THE PROFILE MENU, AND WHO SEES IT.
   *
   * <p><strong>IT IS STAFF CHROME, GATED EXACTLY AS THE SIGN-OUT BUTTON IS.</strong> A
   * customer holds no staff credential and has no profile to manage, so the menu is not
   * on the customer's surfaces — and the same argument the sign-out button's gate makes
   * applies here.
   */
  it('shows the profile menu to a signed-in staff user on a staff route', () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@demobank.bd', roles: ['MAKER'] });
    });

    renderShell('/review');

    expect(screen.getByRole('button', { name: 'Account' })).toBeTruthy();
  });

  it('shows NO profile menu to a customer, who holds no staff credential', () => {
    renderShell();

    expect(screen.queryByRole('button', { name: 'Account' })).toBeNull();
  });

  it('shows NO profile menu on the CUSTOMER journey, even to a signed-in staff user', () => {
    // THE SAME DEFECT THE SIGN-OUT BUTTON'S GATE WAS BUILT FOR. The staff sign-in
    // survives a navigation, so a reviewer who opens a customer's handoff link on the
    // same browser arrives on the customer's screen still "signed in". A customer must
    // not be offered a menu into the reviewer's own account.
    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@demobank.bd', roles: ['MAKER'] });
    });

    renderShell('/flow/6f1a0e2b-0000-4000-8000-000000000001');

    expect(screen.queryByRole('button', { name: 'Account' })).toBeNull();
  });

  /*
   * THE SETTINGS PAGE KEEPS THE STAFF CHROME.
   *
   * <p>This is why {@code /settings} is on the staff-route list: the header draws the
   * profile menu and the sign-out button only on a staff route, so without it the
   * settings page would be the ONE staff page whose own chrome disappeared the moment
   * it opened.
   */
  it('shows the profile menu ON the settings page', () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@demobank.bd', roles: ['MAKER'] });
    });

    renderShell('/settings');

    expect(screen.getByRole('button', { name: 'Account' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });
});
