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
 *   <li><strong>A SIGNED-IN STAFF USER ALWAYS DOES.</strong> A reviewer who cannot end
 *       their own session cannot hand a shared branch machine on to the next person.</li>
 * </ul>
 */

/**
 * Renders the shell with a page inside it.
 */
function renderShell() {
  return render(
    <I18nProvider initialLocale="en">
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<p>the page</p>} />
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

  it('shows the sign-out button to a signed-in staff user', () => {
    // THE SIGN-IN IS INSIDE act(), because the store's update re-renders the shell, and
    // a state update outside act() warns about work the assertion did not wait for.
    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@demobank.bd', roles: ['MAKER'] });
    });

    renderShell();

    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  });
});
