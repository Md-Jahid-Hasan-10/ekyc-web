import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { TenantSignUpPage } from './TenantSignUpPage';
import * as authApi from '@/api/authApi';
import { getStaffAccessToken, getStaffRefreshToken, setStaffAccessToken } from '@/api/client';
import { useStaffStore } from '@/stores/staffStore';

/**
 * The bank administrator's code-free sign-up.
 *
 * <p><strong>WHY THE API IS STUBBED AT THE MODULE BOUNDARY.</strong> The thing under test
 * is the PAGE — that it renders the fields, that it sends the right payload, that it
 * routes on the role, and that it shows the generic message on a refusal. Stubbing the
 * API module leaves the page's own logic intact: the form validation, the error branch,
 * the navigation.
 *
 * <p><strong>AND ONE TEST CALLS THE REAL FUNCTION.</strong> Every other test stubs
 * {@code authApi.tenantSignUp}, so none of them can see the URL — and the URL is the
 * thing that has broken before. The last test in this file calls the real function
 * against a stubbed transport and asserts the route and the body, because a stubbed
 * function cannot see the thing that was broken.
 */
afterEach(() => {
  vi.restoreAllMocks();
  setStaffAccessToken(null);
  useStaffStore.getState().signOut();
});

/**
 * Renders the page inside the providers it needs.
 */
function renderTenantSignUpPage() {
  return render(
    <MemoryRouter initialEntries={['/auth/tenant-signup']}>
      <I18nProvider initialLocale="bn">
        <Routes>
          <Route path="/auth/tenant-signup" element={<TenantSignUpPage />} />
          <Route path="/review" element={<p>রিভিউ কিউ</p>} />
          <Route path="/admin/platform" element={<p>প্ল্যাটফর্ম কনসোল</p>} />
          <Route path="/admin/tenant" element={<p>টেন্যান্ট কনসোল</p>} />
          <Route path="/auth/password-change" element={<p>পাসওয়ার্ড পরিবর্তন</p>} />
          <Route path="/auth/login" element={<p>লগ ইন করুন</p>} />
          <Route path="/auth/password-set" element={<p>পাসওয়ার্ড নির্ধারণ</p>} />
        </Routes>
      </I18nProvider>
    </MemoryRouter>,
  );
}

/**
 * Fills the form in.
 */
async function fillTheForm(
  user: ReturnType<typeof userEvent.setup>,
  email = 'bank.admin@demobank.bd',
  password = 'a-long-enough-password',
) {
  await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), email);
  await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), password);
  await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), password);
}

describe('the bank administrator sign-up page', () => {
  it('renders the Bangla title and a labelled field for the address and the password', () => {
    renderTenantSignUpPage();

    expect(
      screen.getByRole('heading', { name: 'আপনার ব্যাংকের প্রশাসকের অ্যাকাউন্ট তৈরি করুন' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('ইমেইল ঠিকানা')).toBeInTheDocument();
    expect(screen.getByLabelText('নতুন পাসওয়ার্ড')).toBeInTheDocument();
  });

  /*
   * THERE IS NO CODE FIELD.
   *
   * <p><strong>WHY THIS IS ASSERTED AND NOT LEFT TO THE EYES.</strong> The page's whole
   * reason to exist is that the bank administrator has NO invitation code. A code field
   * left on the page would be a field the administrator does not have, and the form
   * would refuse to submit without it — which is the exact defect this page removes.
   *
   * <p>And the reverse matters just as much: the address field is REQUIRED, because the
   * address is the whole proof.
   */
  it('has NO code field — the administrator has no invitation code', () => {
    renderTenantSignUpPage();

    expect(screen.queryByLabelText('আমন্ত্রণ কোড')).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText('Invitation code'),
    ).not.toBeInTheDocument();
  });

  it('refuses to submit without an address', async () => {
    const user = userEvent.setup();
    const tenantSignUp = vi.spyOn(authApi, 'tenantSignUp');
    renderTenantSignUpPage();

    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), 'a-long-enough-password');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), 'a-long-enough-password');
    await user.click(screen.getByRole('button', { name: 'আমার অ্যাকাউন্ট তৈরি করুন' }));

    await waitFor(() => {
      expect(screen.getByText('আপনার ইমেইল ঠিকানা লিখুন।')).toBeInTheDocument();
    });
    expect(tenantSignUp).not.toHaveBeenCalled();
  });

  it('sends the address and the password — and nothing else', async () => {
    const user = userEvent.setup();
    const tenantSignUp = vi.spyOn(authApi, 'tenantSignUp').mockResolvedValue({
      accessToken: 'staff-token',
      refreshToken: 'refresh-token',
      roles: ['TENANT_ADMIN'],
      email: 'bank.admin@demobank.bd',
      mustChangePassword: false,
    });
    renderTenantSignUpPage();

    await fillTheForm(user);
    await user.click(screen.getByRole('button', { name: 'আমার অ্যাকাউন্ট তৈরি করুন' }));

    await waitFor(() => {
      // THE BODY'S FIELD NAMES ARE THE API'S. There is no `invitationToken`, and there is
      // no `clientId` — the server resolves the bank from the address.
      expect(tenantSignUp).toHaveBeenCalledWith({
        email: 'bank.admin@demobank.bd',
        password: 'a-long-enough-password',
      });
    });
  });

  it('holds BOTH tokens, so the administrator has a session they can sign out of', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'tenantSignUp').mockResolvedValue({
      accessToken: 'staff-token',
      refreshToken: 'refresh-token',
      roles: ['TENANT_ADMIN'],
      email: 'bank.admin@demobank.bd',
      mustChangePassword: false,
    });
    renderTenantSignUpPage();

    await fillTheForm(user);
    await user.click(screen.getByRole('button', { name: 'আমার অ্যাকাউন্ট তৈরি করুন' }));

    await waitFor(() => {
      expect(getStaffAccessToken()).toBe('staff-token');
    });
    // THE REFRESH TOKEN IS HELD TOO. A JWT cannot be revoked, so without this the
    // administrator's sign-out would clear the browser and leave a live credential.
    expect(getStaffRefreshToken()).toBe('refresh-token');
  });

  it('sends a tenant administrator to the tenant console', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'tenantSignUp').mockResolvedValue({
      accessToken: 'staff-token',
      refreshToken: 'refresh-token',
      roles: ['TENANT_ADMIN'],
      email: 'bank.admin@demobank.bd',
      mustChangePassword: false,
    });
    renderTenantSignUpPage();

    await fillTheForm(user);
    await user.click(screen.getByRole('button', { name: 'আমার অ্যাকাউন্ট তৈরি করুন' }));

    await waitFor(() => {
      expect(screen.getByText('টেন্যান্ট কনসোল')).toBeInTheDocument();
    });
  });

  it('records the roles in the staff store, so the shell draws the right navigation', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'tenantSignUp').mockResolvedValue({
      accessToken: 'staff-token',
      refreshToken: 'refresh-token',
      roles: ['TENANT_ADMIN'],
      email: 'bank.admin@demobank.bd',
      mustChangePassword: false,
    });
    renderTenantSignUpPage();

    await fillTheForm(user);
    await user.click(screen.getByRole('button', { name: 'আমার অ্যাকাউন্ট তৈরি করুন' }));

    await waitFor(() => {
      expect(useStaffStore.getState().roles).toEqual(['TENANT_ADMIN']);
    });
    expect(useStaffStore.getState().signedIn).toBe(true);
  });

  /*
   * THE GENERIC REFUSAL.
   *
   * <p><strong>ONE MESSAGE FOR EVERY REFUSAL.</strong> The server answers an address
   * that is not a pending administrator, and one that is pending at two banks, with the
   * same generic error a wrong password produces — and it does not distinguish them. So
   * the page shows the same message, and it CANNOT do better, because the server does not
   * say which case it was.
   */
  it('shows the generic refusal when the address is refused', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'tenantSignUp').mockRejectedValue(
      new (await import('@/api/client')).ApiError(
        'auth.invalid_credentials',
        'invalid credentials',
        {},
        'req-1',
        401,
      ),
    );
    renderTenantSignUpPage();

    await fillTheForm(user);
    await user.click(screen.getByRole('button', { name: 'আমার অ্যাকাউন্ট তৈরি করুন' }));

    await waitFor(() => {
      expect(
        screen.getByText(
          'এই ইমেইল ঠিকানাটি কোনো ব্যাংকের প্রশাসক হিসেবে নিবন্ধিত নয়, অথবা একাধিক ব্যাংকে নিবন্ধিত। আপনার ব্যাংকের সাথে যোগাযোগ করুন।',
        ),
      ).toBeInTheDocument();
    });
  });

  it('does not call the API when the two passwords do not match', async () => {
    const user = userEvent.setup();
    const tenantSignUp = vi.spyOn(authApi, 'tenantSignUp');
    renderTenantSignUpPage();

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'bank.admin@demobank.bd');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), 'a-long-enough-password');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), 'a-different-password');
    await user.click(screen.getByRole('button', { name: 'আমার অ্যাকাউন্ট তৈরি করুন' }));

    await waitFor(() => {
      expect(screen.getByText('দুটি পাসওয়ার্ড মেলেনি। একই পাসওয়ার্ড দুইবার লিখুন।')).toBeInTheDocument();
    });
    expect(tenantSignUp).not.toHaveBeenCalled();
  });

  /*
   * THE TWO WAYS OUT.
   *
   * <p>Both are REAL LINKS — routes, so they can be opened in a new tab and reached by
   * the back button.
   */
  it('offers a way back to signing in', () => {
    renderTenantSignUpPage();

    const link = screen.getByRole('link', { name: 'পাসওয়ার্ড আছে? লগ ইন করুন' });

    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/auth/login');
  });

  it('offers a way to the invitation page, for a maker or a checker with a code', () => {
    renderTenantSignUpPage();

    const link = screen.getByRole('link', {
      name: 'কোড দিয়ে আমন্ত্রিত? এখানে পাসওয়ার্ড নির্ধারণ করুন',
    });

    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/auth/password-set');
  });

  it('takes somebody with a code to the invitation page', async () => {
    const user = userEvent.setup();
    renderTenantSignUpPage();

    await user.click(
      screen.getByRole('link', {
        name: 'কোড দিয়ে আমন্ত্রিত? এখানে পাসওয়ার্ড নির্ধারণ করুন',
      }),
    );

    await waitFor(() => {
      expect(screen.getByText('পাসওয়ার্ড নির্ধারণ')).toBeInTheDocument();
    });
  });

  /*
   * THE ROUTE ITSELF, AND WHY IT IS A SEPARATE TEST.
   *
   * Every test above stubs `authApi.tenantSignUp` — which is right for testing the PAGE,
   * but it means none of them can see the URL. And the URL is the defect that has broken
   * before: the page posted to `/api/v1/auth/password-set`, a route the API has never
   * served.
   *
   * So this one test calls the REAL function against a stubbed transport, and asserts
   * the URL and the body. That is the only place the route is visible.
   */
  it('posts to the route the API actually serves, with the field names it accepts', async () => {
    const fetchMock = vi.fn(async () =>
      ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: () =>
          Promise.resolve({
            data: {
              accessToken: 'staff-token',
              refreshToken: 'refresh-token',
              roles: ['TENANT_ADMIN'],
              email: 'bank.admin@demobank.bd',
              mustChangePassword: false,
            },
            error: null,
            requestId: 'r-1',
          }),
      }) as unknown as Response,
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await authApi.tenantSignUp({
      email: 'bank.admin@demobank.bd',
      password: 'a-long-enough-password',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];

    // THE ROUTE. `/api/v1/auth/tenant-signup` is the API's; anything else is a 404.
    expect(url).toContain('/api/v1/auth/tenant-signup');

    // AND THE BODY. No invitation token, and no clientId — the server resolves the
    // bank from the address.
    expect(JSON.parse(String(init.body))).toEqual({
      email: 'bank.admin@demobank.bd',
      password: 'a-long-enough-password',
    });
  });
});
