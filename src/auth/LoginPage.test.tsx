import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { LoginPage } from './LoginPage';
import * as authApi from '@/api/authApi';
import { useStaffStore } from '@/stores/staffStore';

/**
 * The component render test.
 *
 * <p><strong>Why the API is stubbed at the module boundary.</strong> The thing under
 * test is the PAGE — that it renders the fields, that it validates, that it sends the
 * right payload, and that it navigates to the right place. Stubbing the API module
 * leaves the page's own logic intact: the form validation, the error branch, the
 * navigation. Stubbing the page's internals would leave nothing to test.
 *
 * <p><strong>Why the assertion is on what the customer sees.</strong> "The heading says
 * 'লগ ইন করুন'" is a fact about the product. "the component rendered" is a fact about
 * the test.
 */
afterEach(() => {
  vi.restoreAllMocks();
  useStaffStore.getState().signOut();
});

/**
 * Renders the page inside the providers it needs.
 *
 * <p><strong>WHY THE ROUTES ARE DECLARED.</strong> The page's job is to navigate to the
 * console the ROLE names. Asserting that means seeing where it went, so the destination
 * routes have to exist — a navigation to an unregistered path in a MemoryRouter throws
 * rather than landing somewhere observable.
 */
function renderLoginPage() {
  return render(
    <MemoryRouter initialEntries={['/auth/login']}>
      <I18nProvider initialLocale="bn">
        <Routes>
          <Route path="/auth/login" element={<LoginPage />} />
          <Route path="/review" element={<p>রিভিউ কিউ</p>} />
          <Route path="/admin/platform" element={<p>প্ল্যাটফর্ম কনসোল</p>} />
          <Route path="/admin/tenant" element={<p>টেন্যান্ট কনসোল</p>} />
          <Route path="/auth/password-change" element={<p>পাসওয়ার্ড পরিবর্তন</p>} />
          <Route path="/auth/password-set" element={<p>পাসওয়ার্ড নির্ধারণ</p>} />
          <Route
            path="/auth/password-reset"
            element={<p role="heading">পাসওয়ার্ড রিসেট করুন</p>}
          />
        </Routes>
      </I18nProvider>
    </MemoryRouter>,
  );
}

describe('LoginPage', () => {
  it('renders the Bangla title by default', () => {
    renderLoginPage();

    // Bangla is the DEFAULT locale — the customer language.
    expect(screen.getByRole('heading', { name: 'লগ ইন করুন' })).toBeInTheDocument();
  });

  it('renders a labelled field for the email and one for the password', () => {
    renderLoginPage();

    expect(screen.getByLabelText('ইমেইল ঠিকানা')).toBeInTheDocument();
    expect(screen.getByLabelText('পাসওয়ার্ড')).toBeInTheDocument();
  });

  it('shows a field-level validation message when the form is submitted empty', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(screen.getByText('আপনার ইমেইল ঠিকানা লিখুন।')).toBeInTheDocument();
      expect(screen.getByText('পাসওয়ার্ড লিখুন।')).toBeInTheDocument();
    });
  });

  it('does not call the API when the form is invalid', async () => {
    const user = userEvent.setup();
    const login = vi.spyOn(authApi, 'login');
    renderLoginPage();

    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(screen.getByText('আপনার ইমেইল ঠিকানা লিখুন।')).toBeInTheDocument();
    });
    expect(login).not.toHaveBeenCalled();
  });

  it('sends the email and the password to the auth endpoint', async () => {
    const user = userEvent.setup();
    const login = vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'staff-token',
      roles: ['MAKER'],
      mustChangePassword: false,
    });
    renderLoginPage();

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'maker@demobank.bd');
    await user.type(screen.getByLabelText('পাসওয়ার্ড'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith({
        email: 'maker@demobank.bd',
        password: 'correct horse',
      });
    });
  });

  it('shows the generic failure message when the credentials are wrong', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'login').mockRejectedValue(
      new (await import('@/api/client')).ApiError(
        'auth.invalid_credentials',
        'invalid credentials',
        {},
        'req-1',
        401,
      ),
    );
    renderLoginPage();

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'maker@demobank.bd');
    await user.type(screen.getByLabelText('পাসওয়ার্ড'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(
        screen.getByText('ইমেইল ঠিকানা বা পাসওয়ার্ড সঠিক নয়। দুটো আবার দেখে নিন।'),
      ).toBeInTheDocument();
    });
  });

  it('never puts the password into the DOM as readable text', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'staff-token',
      roles: ['MAKER'],
      mustChangePassword: false,
    });
    renderLoginPage();

    const password = screen.getByLabelText('পাসওয়ার্ড');
    await user.type(password, 'super-secret-value');

    // The field is type=password. The value is in the DOM — every browser puts it
    // there — but it is masked, and the TYPE is what this asserts.
    expect(password).toHaveAttribute('type', 'password');
  });

  it('shows the password only when the eye is asked to', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    const password = screen.getByLabelText('পাসওয়ার্ড');
    await user.type(password, 'super-secret-value');

    // The eye is the ONLY way to see the password, and it is a button whose name does
    // not say "পাসওয়ার্ড" — so the search for the password field still finds exactly one
    // thing, and the search for the eye finds the eye.
    const eye = screen.getByRole('button', { name: 'দেখুন' });

    expect(password).toHaveAttribute('type', 'password');

    await user.click(eye);
    expect(password).toHaveAttribute('type', 'text');
    // The VALUE SURVIVES THE TOGGLE — revealing the field must not clear it.
    expect(password).toHaveValue('super-secret-value');

    await user.click(screen.getByRole('button', { name: 'লুকান' }));
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveValue('super-secret-value');
  });

  /*
   * THE ROLE DECIDES THE DESTINATION (the user's third request).
   *
   * These three cases are the whole point of the landing map: one sign-in page, and
   * the console a user lands in follows from the roles the server returned.
   */
  it('sends a maker to the reviewer queue', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'staff-token',
      roles: ['MAKER'],
      mustChangePassword: false,
    });
    renderLoginPage();

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'maker@demobank.bd');
    await user.type(screen.getByLabelText('পাসওয়ার্ড'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(screen.getByText('রিভিউ কিউ')).toBeInTheDocument();
    });
  });

  it('sends a platform admin to the platform console', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'staff-token',
      roles: ['PLATFORM_ADMIN'],
      mustChangePassword: false,
    });
    renderLoginPage();

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'platform@ekyc.local');
    await user.type(screen.getByLabelText('পাসওয়ার্ড'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(screen.getByText('প্ল্যাটফর্ম কনসোল')).toBeInTheDocument();
    });
  });

  it('sends a tenant admin to the tenant console', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'staff-token',
      roles: ['TENANT_ADMIN'],
      mustChangePassword: false,
    });
    renderLoginPage();

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'admin@demobank.bd');
    await user.type(screen.getByLabelText('পাসওয়ার্ড'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(screen.getByText('টেন্যান্ট কনসোল')).toBeInTheDocument();
    });
  });

  it('sends a user who must change their password to the password-change route', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'staff-token',
      roles: ['MAKER'],
      mustChangePassword: true,
    });
    renderLoginPage();

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'maker@demobank.bd');
    await user.type(screen.getByLabelText('পাসওয়ার্ড'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(screen.getByText('পাসওয়ার্ড পরিবর্তন')).toBeInTheDocument();
    });
  });

  it('records the roles in the staff store so the shell can draw the right navigation', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'staff-token',
      roles: ['CHECKER'],
      mustChangePassword: false,
    });
    renderLoginPage();

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'checker@demobank.bd');
    await user.type(screen.getByLabelText('পাসওয়ার্ড'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(useStaffStore.getState().roles).toEqual(['CHECKER']);
    });
    expect(useStaffStore.getState().email).toBe('checker@demobank.bd');
    expect(useStaffStore.getState().signedIn).toBe(true);
  });

  /*
   * THE WAY TO THE INVITATION PAGE.
   *
   * <p><strong>WHY THIS IS HERE.</strong> The browser starts everyone at the sign-in
   * page, and somebody who has been INVITED has never signed in — they have never had a
   * password. Without this link their only route to the page that accepts an invitation
   * is a URL somebody has to tell them.
   *
   * <p><strong>AND EVERY INVITEE USES THIS ONE PAGE.</strong> The platform invites the
   * bank's administrator; the bank administrator invites its makers and checkers. Every
   * one of them arrives with a token, and the token is the only proof that says which
   * bank they belong to. So there is one door, and it asks for the token.
   *
   * <p><strong>AND WHY IT IS A REAL LINK.</strong> A link points at a route, so it can be
   * opened in a new tab and reached by the back button — which a button that navigates
   * with JavaScript cannot. The href is the assertion; a click would only prove that
   * React Router is installed.
   */
  it('offers a link to the invitation page', () => {
    renderLoginPage();

    const link = screen.getByRole('link', {
      name: 'আমন্ত্রিত? পাসওয়ার্ড নির্ধারণ করুন',
    });

    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/auth/password-set');
  });

  it('takes an invitee to the invitation page', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.click(
      screen.getByRole('link', { name: 'আমন্ত্রিত? পাসওয়ার্ড নির্ধারণ করুন' }),
    );

    await waitFor(() => {
      expect(screen.getByText('পাসওয়ার্ড নির্ধারণ')).toBeInTheDocument();
    });
  });

  /**
   * THE DOOR THAT IS NOT THERE.
   *
   * <p><strong>WHY THIS TEST EXISTS — THE BUG IT PINS DOWN.</strong> There used to be a
   * second sign-up page at {@code /auth/tenant-signup} where a bank administrator could
   * create their account with nothing but their email address and a password. The page
   * read as open registration: a heading that said "set up your bank administrator
   * account" and a button that said "create my account".
   *
   * <p>But the platform's own model is that EVERYBODY is invited: the platform invites
   * the tenant administrator, and the tenant administrator invites the makers and the
   * checkers. The platform console already issues the tenant administrator an
   * invitation token and shows it once. So the address-only page was a second, weaker
   * door to an account the token door already opens — and it existed only in the client.
   *
   * <p><strong>WHY THE ASSERTION IS ABOUT THE ABSENCE OF A LINK.</strong> A page that is
   * merely hard to find is still a page. The route has to be GONE, so the assertion is
   * that no link on the sign-in page points at it — and that the only way out of the
   * sign-in page for somebody without a password is the token door.
   */
  it('offers NO address-only sign-up door', () => {
    renderLoginPage();

    const links = screen.getAllByRole('link');

    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).not.toHaveAttribute('href', '/auth/tenant-signup');
    }
  });

  /**
   * THE FORGOT-PASSWORD DOOR.
   *
   * <p><strong>WHY IT IS A REAL LINK AND NOT A BUTTON.</strong> A link points at a route,
   * so it can be opened in a new tab and reached with the browser's back button — which
   * a button that navigates with JavaScript cannot. The href is the assertion.
   */
  it('offers a link to the password-reset page', () => {
    renderLoginPage();

    const link = screen.getByRole('link', { name: 'পাসওয়ার্ড ভুলে গেছেন?' });

    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/auth/password-reset');
  });

  it('takes somebody who forgot their password to the password-reset page', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.click(screen.getByRole('link', { name: 'পাসওয়ার্ড ভুলে গেছেন?' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'পাসওয়ার্ড রিসেট করুন' })).toBeInTheDocument();
    });
  });
});
