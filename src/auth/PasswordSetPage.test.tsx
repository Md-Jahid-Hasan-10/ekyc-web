import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { PasswordSetPage } from './PasswordSetPage';
import * as authApi from '@/api/authApi';
import { useStaffStore } from '@/stores/staffStore';
import { getStaffAccessToken, getStaffRefreshToken, setStaffAccessToken } from '@/api/client';

/**
 * The tenant administrator's sign-up page.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> This is the page a bank administrator
 * lands on when they accept their invitation — the one screen that makes the platform
 * usable by a new bank. It used to post to {@code /api/v1/auth/password-set}, a route the
 * API has never served, so every invitee got a 401 and no tenant administrator could ever
 * complete their sign-up.
 *
 * <ul>
 *   <li><strong>IT SENDS THE API'S FIELD NAMES.</strong> {@code invitationToken} and
 *       {@code password} — not the page's own spelling of them.</li>
 *   <li><strong>IT HOLDS THE REFRESH TOKEN.</strong> The refresh token is the only
 *       credential the server can revoke, so an invitee who never got one would have a
 *       session they could not sign out of.</li>
 *   <li><strong>THE ROLE DECIDES THE DESTINATION.</strong> The same map the login page
 *       uses, so a user who signs up and a user who signs in end up in the same place.</li>
 * </ul>
 */

/**
 * Renders the page inside the providers it needs.
 */
function renderPasswordSetPage() {
  return render(
    <MemoryRouter initialEntries={['/auth/password-set']}>
      <I18nProvider initialLocale="bn">
        <Routes>
          <Route path="/auth/password-set" element={<PasswordSetPage />} />
          <Route path="/review" element={<p>রিভিউ কিউ</p>} />
          <Route path="/admin/platform" element={<p>প্ল্যাটফর্ম কনসোল</p>} />
          <Route path="/admin/tenant" element={<p>টেন্যান্ট কনসোল</p>} />
          <Route path="/auth/password-change" element={<p>পাসওয়ার্ড পরিবর্তন</p>} />
          <Route path="/auth/login" element={<p>লগ ইন করুন</p>} />
        </Routes>
      </I18nProvider>
    </MemoryRouter>,
  );
}

describe('the password-set page', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setStaffAccessToken(null);
    useStaffStore.getState().signOut();
  });

  it('renders the Bangla title and a labelled field for the invitation code', () => {
    renderPasswordSetPage();

    expect(screen.getByRole('heading', { name: 'পাসওয়ার্ড নির্ধারণ করুন' })).toBeInTheDocument();
    expect(screen.getByLabelText('আমন্ত্রণ কোড')).toBeInTheDocument();
  });

  /*
   * THE WAY BACK.
   *
   * <p><strong>WHY IT IS HERE.</strong> Somebody who already has a password can land on
   * this page by mistake — a stale link, a bookmark, a colleague's invitation email.
   * Without a way out they are stuck: the form refuses a code they do not have, and the
   * page never mentions that signing in is the other thing one can do here.
   *
   * <p><strong>AND WHY IT IS A REAL LINK.</strong> A link points at a route, so it can be
   * opened in a new tab and reached by the back button — which a button that navigates
   * with JavaScript cannot.
   */
  it('offers a link back to signing in', () => {
    renderPasswordSetPage();

    const link = screen.getByRole('link', { name: 'পাসওয়ার্ড আছে? লগ ইন করুন' });

    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/auth/login');
  });

  it('takes somebody who already has a password back to the sign-in page', async () => {
    const user = userEvent.setup();
    renderPasswordSetPage();

    await user.click(screen.getByRole('link', { name: 'পাসওয়ার্ড আছে? লগ ইন করুন' }));

    await waitFor(() => {
      expect(screen.getByText('লগ ইন করুন')).toBeInTheDocument();
    });
  });

  /*
   * THE DOOR THAT IS NOT THERE.
   *
   * <p><strong>WHY THIS TEST EXISTS — THE BUG IT PINS DOWN.</strong> There used to be a
   * second sign-up page at {@code /auth/tenant-signup} where a bank administrator could
   * create their account with nothing but their email address and a password, and this
   * page pointed at it. The platform's own model is that EVERYBODY is invited: the
   * platform invites the tenant administrator, and the tenant administrator invites the
   * makers and the checkers. The platform console already issues the tenant
   * administrator an invitation token and shows it once, in person.
   *
   * <p>So the address-only page was a second, weaker door to an account the token door
   * already opens — and this page, the ONE door, was linking to it.
   *
   * <p><strong>WHY THE ASSERTION IS ABOUT THE ABSENCE OF A LINK.</strong> A page that is
   * merely hard to find is still a page. The route has to be GONE, so the assertion is
   * that no link on this page points at it — so the token is the only way in, for the
   * tenant administrator exactly as for everybody else.
   */
  it('offers NO address-only sign-up door', () => {
    renderPasswordSetPage();

    const links = screen.getAllByRole('link');

    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).not.toHaveAttribute('href', '/auth/tenant-signup');
    }
  });

  it('sends the invitation token and the new password to the API', async () => {
    const user = userEvent.setup();
    const setPassword = vi.spyOn(authApi, 'setPassword').mockResolvedValue({
      accessToken: 'staff-token',
      refreshToken: 'refresh-token',
      roles: ['TENANT_ADMIN'],
      email: 'new.admin@demobank.bd',
      mustChangePassword: false,
    });
    renderPasswordSetPage();

    await user.type(screen.getByLabelText('আমন্ত্রণ কোড'), 'the-invitation-code');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), 'a-long-enough-password');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), 'a-long-enough-password');
    await user.click(screen.getByRole('button', { name: 'পাসওয়ার্ড সেট করুন' }));

    await waitFor(() => {
      // THE API'S FIELD NAMES. The page used to send `invitationCode` and `newPassword`,
      // and the route did not exist either — so every invitee got a 401.
      expect(setPassword).toHaveBeenCalledWith({
        invitationToken: 'the-invitation-code',
        password: 'a-long-enough-password',
      });
    });
  });

  it('holds BOTH tokens, so the invitee has a session they can sign out of', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'setPassword').mockResolvedValue({
      accessToken: 'staff-token',
      refreshToken: 'refresh-token',
      roles: ['TENANT_ADMIN'],
      email: 'new.admin@demobank.bd',
      mustChangePassword: false,
    });
    renderPasswordSetPage();

    await user.type(screen.getByLabelText('আমন্ত্রণ কোড'), 'the-invitation-code');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), 'a-long-enough-password');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), 'a-long-enough-password');
    await user.click(screen.getByRole('button', { name: 'পাসওয়ার্ড সেট করুন' }));

    await waitFor(() => {
      expect(getStaffAccessToken()).toBe('staff-token');
    });
    // THE REFRESH TOKEN IS HELD TOO. A JWT cannot be revoked, so without this the
    // invitee's sign-out would clear the browser and leave a live credential behind.
    expect(getStaffRefreshToken()).toBe('refresh-token');
  });

  it('sends a tenant admin to the tenant console', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'setPassword').mockResolvedValue({
      accessToken: 'staff-token',
      refreshToken: 'refresh-token',
      roles: ['TENANT_ADMIN'],
      email: 'new.admin@demobank.bd',
      mustChangePassword: false,
    });
    renderPasswordSetPage();

    await user.type(screen.getByLabelText('আমন্ত্রণ কোড'), 'the-invitation-code');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), 'a-long-enough-password');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), 'a-long-enough-password');
    await user.click(screen.getByRole('button', { name: 'পাসওয়ার্ড সেট করুন' }));

    await waitFor(() => {
      expect(screen.getByText('টেন্যান্ট কনসোল')).toBeInTheDocument();
    });
  });

  it('sends a platform admin to the platform console', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'setPassword').mockResolvedValue({
      accessToken: 'staff-token',
      refreshToken: 'refresh-token',
      roles: ['PLATFORM_ADMIN'],
      email: 'platform@ekyc.local',
      mustChangePassword: false,
    });
    renderPasswordSetPage();

    await user.type(screen.getByLabelText('আমন্ত্রণ কোড'), 'the-invitation-code');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), 'a-long-enough-password');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), 'a-long-enough-password');
    await user.click(screen.getByRole('button', { name: 'পাসওয়ার্ড সেট করুন' }));

    await waitFor(() => {
      expect(screen.getByText('প্ল্যাটফর্ম কনসোল')).toBeInTheDocument();
    });
  });

  it('sends a maker to the reviewer queue', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'setPassword').mockResolvedValue({
      accessToken: 'staff-token',
      refreshToken: 'refresh-token',
      roles: ['MAKER'],
      email: 'maker@demobank.bd',
      mustChangePassword: false,
    });
    renderPasswordSetPage();

    await user.type(screen.getByLabelText('আমন্ত্রণ কোড'), 'the-invitation-code');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), 'a-long-enough-password');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), 'a-long-enough-password');
    await user.click(screen.getByRole('button', { name: 'পাসওয়ার্ড সেট করুন' }));

    await waitFor(() => {
      expect(screen.getByText('রিভিউ কিউ')).toBeInTheDocument();
    });
  });

  it('records the roles in the staff store, so the shell draws the right navigation', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'setPassword').mockResolvedValue({
      accessToken: 'staff-token',
      refreshToken: 'refresh-token',
      roles: ['TENANT_ADMIN'],
      email: 'new.admin@demobank.bd',
      mustChangePassword: false,
    });
    renderPasswordSetPage();

    await user.type(screen.getByLabelText('আমন্ত্রণ কোড'), 'the-invitation-code');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), 'a-long-enough-password');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), 'a-long-enough-password');
    await user.click(screen.getByRole('button', { name: 'পাসওয়ার্ড সেট করুন' }));

    await waitFor(() => {
      expect(useStaffStore.getState().roles).toEqual(['TENANT_ADMIN']);
    });
    expect(useStaffStore.getState().email).toBe('new.admin@demobank.bd');
    expect(useStaffStore.getState().signedIn).toBe(true);
  });

  it('shows the invitation message when the token is refused', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'setPassword').mockRejectedValue(
      new (await import('@/api/client')).ApiError(
        'auth.invalid_credentials',
        'invalid invitation',
        {},
        'req-1',
        401,
      ),
    );
    renderPasswordSetPage();

    await user.type(screen.getByLabelText('আমন্ত্রণ কোড'), 'a-stale-code');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), 'a-long-enough-password');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), 'a-long-enough-password');
    await user.click(screen.getByRole('button', { name: 'পাসওয়ার্ড সেট করুন' }));

    await waitFor(() => {
      expect(
        screen.getByText('আমন্ত্রণ কোডটি সঠিক নয় বা মেয়াদ শেষ। নতুন আমন্ত্রণ ইমেইল চাইুন।'),
      ).toBeInTheDocument();
    });
  });

  it('does not call the API when the two passwords do not match', async () => {
    const user = userEvent.setup();
    const setPassword = vi.spyOn(authApi, 'setPassword');
    renderPasswordSetPage();

    await user.type(screen.getByLabelText('আমন্ত্রণ কোড'), 'the-invitation-code');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড'), 'a-long-enough-password');
    await user.type(screen.getByLabelText('নতুন পাসওয়ার্ড নিশ্চিত করুন'), 'a-different-password');
    await user.click(screen.getByRole('button', { name: 'পাসওয়ার্ড সেট করুন' }));

    await waitFor(() => {
      expect(screen.getByText('দুটি পাসওয়ার্ড মেলেনি। একই পাসওয়ার্ড দুইবার লিখুন।')).toBeInTheDocument();
    });
    expect(setPassword).not.toHaveBeenCalled();
  });

  /*
   * THE ROUTE ITSELF, AND WHY IT IS A SEPARATE TEST.
   *
   * Every test above stubs `authApi.setPassword` — which is right for testing the PAGE,
   * but it means none of them can see the URL. And the URL was the defect: the page
   * posted to `/api/v1/auth/password-set`, a route the API has never served, so every
   * invitee got a 401 and no tenant administrator could ever complete their sign-up.
   *
   * The injection was run: putting the old route back made this file stay GREEN. A
   * stubbed function cannot see the thing that was broken, so the whole file could have
   * passed with the bug in place.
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
              email: 'new.admin@demobank.bd',
              mustChangePassword: false,
            },
            error: null,
            requestId: 'r-1',
          }),
      }) as unknown as Response,
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await authApi.setPassword({
      invitationToken: 'the-invitation-code',
      password: 'a-long-enough-password',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];

    // THE ROUTE. `/api/v1/auth/password-set` does not exist on the API.
    expect(url).toContain('/api/v1/auth/accept-invite');

    // AND THE BODY'S FIELD NAMES. The API's request record is `invitationToken` and
    // `password` — the page's own spelling of them was silently ignored.
    expect(JSON.parse(String(init.body))).toEqual({
      invitationToken: 'the-invitation-code',
      password: 'a-long-enough-password',
    });
  });
});
