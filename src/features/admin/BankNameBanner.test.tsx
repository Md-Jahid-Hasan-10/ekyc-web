import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useStaffStore } from '@/stores/staffStore';
import { renderWithProviders } from '@/test/renderWithProviders';
import { AdminLayout } from './AdminLayout';
import { BankNameBanner } from './BankNameBanner';

/**
 * The bank name on the staff console.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong>
 *
 * <ol>
 *   <li><strong>A TENANT STAFF MEMBER SEES THEIR OWN BANK'S NAME.</strong> A maker, a
 *       checker and a tenant administrator all work inside ONE bank, and the name is
 *       what tells them which one. Without it, a console full of another bank's cases
 *       looks exactly like a console full of their own.</li>
 *   <li><strong>A PLATFORM ADMINISTRATOR SEES NO BANK NAME AT ALL.</strong> They work for
 *       every bank, so there is no one name to give. This is the hard case: a platform
 *       administrator IS anchored at a tenant row — the platform's own tenant — so a
 *       lookup by tenant alone would hand them that tenant's name and paint it across
 *       their console as though it were a bank they run.</li>
 *   <li><strong>ONE BANK'S STAFF NEVER SEES ANOTHER BANK'S NAME.</strong> The name comes
 *       from the server, which reads it inside the caller's own tenant scope, so the
 *       answer can only ever be the caller's own bank.</li>
 * </ol>
 *
 * <p><strong>WHY THE TESTS DRIVE THE SERVER'S ANSWER RATHER THAN THE STORE.</strong> The
 * store holds the name so that it is fetched once; the store is not where the name comes
 * from. A test that only set the store would prove the banner renders a string — not
 * that the string is the RIGHT one. So the fetch is mocked, and the answer it gives is
 * the one under test.
 */
describe('the bank name banner', () => {
  /**
   * Makes the server answer the "which bank do you work for" read with the given name.
   *
   * @param name the bank's name, or null for "no bank at all"
   */
  function theServerSays(name: string | null) {
    globalThis.fetch = vi.fn(async () =>
      ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: () =>
          Promise.resolve({
            data: { id: name === null ? null : 'tenant-1', name },
            error: null,
            requestId: 'r',
          }),
      }) as unknown as Response,
    ) as unknown as typeof fetch;
  }

  beforeEach(() => {
    theServerSays('Demo Bank of Bangladesh');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    act(() => {
      useStaffStore.getState().signOut();
    });
  });

  it('shows a tenant administrator the name of their OWN bank', async () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'admin@demobank.bd', roles: ['TENANT_ADMIN'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByText('Demo Bank of Bangladesh')).toBeTruthy();
    });
  });

  it('shows NO bank name when the caller works for every bank', async () => {
    // THE PLATFORM ADMINISTRATOR'S ANSWER. The absence of a name is the answer, and it
    // is a 200 with a null — not a failure and not a placeholder.
    theServerSays(null);

    act(() => {
      useStaffStore.getState().signIn({ email: 'platform@ekyc.local', roles: ['PLATFORM_ADMIN'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.queryByTestId('bank-name-banner')).toBeNull();
    });
    expect(screen.queryByText('Demo Bank of Bangladesh')).toBeNull();
  });

  it('shows NO bank name even when the server names the platform tenant', async () => {
    // THE CONTROL CASE, AND THE ONE THAT MATTERS.
    //
    // A platform administrator IS anchored at a tenant row — the platform's own tenant —
    // because `auth.users.client_id` is NOT NULL. So a server that answered "eKYC
    // Platform" for them would be answering TRUTHFULLY about which tenant row they are
    // attached to, and a client that showed it would paint "eKYC Platform" across the
    // console as though it were a bank.
    //
    // The client cannot know that on its own — it asked the server and got a name. So
    // this test is only meaningful if the CLIENT is the thing that refuses it, which is
    // why the role, and not the tenant's absence, is what the rule is built on.
    theServerSays('eKYC Platform');

    act(() => {
      useStaffStore.getState().signIn({ email: 'platform@ekyc.local', roles: ['PLATFORM_ADMIN'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.queryByTestId('bank-name-banner')).toBeNull();
    });
    expect(screen.queryByText('eKYC Platform')).toBeNull();
  });

  it('shows NO bank name when the server says there is none', async () => {
    theServerSays(null);

    act(() => {
      useStaffStore.getState().signIn({ email: 'admin@demobank.bd', roles: ['TENANT_ADMIN'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.queryByTestId('bank-name-banner')).toBeNull();
    });
  });

  it('renders NOTHING when there is no name — not an empty band', () => {
    // A band with a rule under it and no name in it reads as a broken layout. The
    // platform administrator's console must look exactly as it did before.
    act(() => {
      useStaffStore.setState({ bankName: null });
    });

    renderWithProviders(<BankNameBanner />);

    expect(screen.queryByTestId('bank-name-banner')).toBeNull();
  });

  it('carries the full name in a tooltip, so a truncated name is still readable', async () => {
    const LONG_NAME = 'The Very Long Name Of A Bank That Goes On And On For A While';

    theServerSays(LONG_NAME);

    act(() => {
      useStaffStore.getState().signIn({ email: 'admin@demobank.bd', roles: ['TENANT_ADMIN'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByText(LONG_NAME)).toBeTruthy();
    });

    // THE NAME IS THE HEADING'S TITLE — the hover that shows the whole thing when the
    // screen only has room for part of it.
    const heading = screen.getByText(LONG_NAME);
    expect(heading.getAttribute('title')).toBe(LONG_NAME);
  });

  it('shows the name on the ADMIN CONSOLE, on every page of it', async () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'admin@demobank.bd', roles: ['TENANT_ADMIN'] });
    });

    renderWithProviders(
      <MemoryRouter initialEntries={['/admin/tenant']}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route path="tenant" element={<p>the tenant console</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Demo Bank of Bangladesh')).toBeTruthy();
    });
    expect(screen.getByText('the tenant console')).toBeTruthy();
  });

  it('shows NO bank name on the admin console for a platform administrator', async () => {
    theServerSays(null);

    act(() => {
      useStaffStore.getState().signIn({ email: 'platform@ekyc.local', roles: ['PLATFORM_ADMIN'] });
    });

    renderWithProviders(
      <MemoryRouter initialEntries={['/admin/platform']}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route path="platform" element={<p>the platform console</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('the platform console')).toBeTruthy();
    });
    expect(screen.queryByTestId('bank-name-banner')).toBeNull();
  });
});
