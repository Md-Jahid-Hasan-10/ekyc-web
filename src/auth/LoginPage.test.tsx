import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { LoginPage } from './LoginPage';
import * as authApi from '@/api/authApi';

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
});

/** Renders the page inside the providers it needs. */
function renderLoginPage() {
  return render(
    <MemoryRouter initialEntries={['/auth/login']}>
      <I18nProvider>
        <LoginPage />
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

  it('renders a labelled field for the username and one for the password', () => {
    renderLoginPage();

    expect(screen.getByLabelText('ব্যবহারকারীর নাম')).toBeInTheDocument();
    expect(screen.getByLabelText('পাসওয়ার্ড')).toBeInTheDocument();
  });

  it('shows a field-level validation message when the form is submitted empty', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(screen.getByText('ব্যবহারকারীর নাম লিখুন।')).toBeInTheDocument();
      expect(screen.getByText('পাসওয়ার্ড লিখুন।')).toBeInTheDocument();
    });
  });

  it('does not call the API when the form is invalid', async () => {
    const user = userEvent.setup();
    const login = vi.spyOn(authApi, 'login');
    renderLoginPage();

    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(screen.getByText('ব্যবহারকারীর নাম লিখুন।')).toBeInTheDocument();
    });
    expect(login).not.toHaveBeenCalled();
  });

  it('sends the username and the password to the auth endpoint', async () => {
    const user = userEvent.setup();
    const login = vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'staff-token',
      userId: 'user-1',
      mustChangePassword: false,
    });
    renderLoginPage();

    await user.type(screen.getByLabelText('ব্যবহারকারীর নাম'), 'reviewer');
    await user.type(screen.getByLabelText('পাসওয়ার্ড'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith({
        username: 'reviewer',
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

    await user.type(screen.getByLabelText('ব্যবহারকারীর নাম'), 'reviewer');
    await user.type(screen.getByLabelText('পাসওয়ার্ড'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'লগ ইন' }));

    await waitFor(() => {
      expect(
        screen.getByText('ব্যবহারকারীর নাম বা পাসওয়ার্ড সঠিক নয়। দুটো আবার দেখে নিন।'),
      ).toBeInTheDocument();
    });
  });

  it('never puts the password into the DOM as readable text', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'login').mockResolvedValue({
      accessToken: 'staff-token',
      userId: 'user-1',
      mustChangePassword: false,
    });
    renderLoginPage();

    const password = screen.getByLabelText('পাসওয়ার্ড');
    await user.type(password, 'super-secret-value');

    // The field is type=password. The value is in the DOM — every browser puts it
    // there — but it is masked, and the TYPE is what this asserts.
    expect(password).toHaveAttribute('type', 'password');
  });
});
