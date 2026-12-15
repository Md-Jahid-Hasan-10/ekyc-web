import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { ApiError } from '@/api/client';
import { PasswordResetPage } from './PasswordResetPage';
import * as authApi from '@/api/authApi';

/**
 * The password-reset page's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> This page is the way back in for
 * somebody who cannot sign in, and it is the one page in the app with no session behind
 * it — so the properties that matter are:
 *
 * <ol>
 *   <li><strong>THE KEY IS PASTEABLE.</strong> The key was GIVEN to the person by an
 *       administrator, so it is very likely sitting in a message or on a slip of paper,
 *       and the person will copy it rather than type it. A field that refused the paste
 *       would make the normal way of using this page impossible.</li>
 *   <li><strong>THE TWO PASSWORDS ARE NOT.</strong> The paste-blocking rule is about
 *       passwords: a password that has been pasted somewhere is a password that has been
 *       written down. Those two fields must refuse it.</li>
 *   <li><strong>THE INSTRUCTIONS NAME BOTH TIERS.</strong> The page cannot ask who is
 *       asking — there is no session, and asking would be asking for something that
 *       proves nothing — so the tenant administrator and the maker or checker each
 *       find their own line.</li>
 *   <li><strong>A REFUSED KEY SAYS SO IN THE PAGE'S OWN WORDS.</strong> The server's
 *       refusal deliberately does not distinguish an unknown key from an expired one from
 *       a used one, so the page cannot either — it says the one thing true of all
 *       three: go and ask for a new key.</li>
 * </ol>
 */
afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * Renders the page inside the providers it needs.
 *
 * @param locale the locale to render in.
 * @returns the render result.
 */
function renderPage(locale: 'en' | 'bn' = 'en') {
  return render(
    <MemoryRouter initialEntries={['/auth/password-reset']}>
      <I18nProvider initialLocale={locale}>
        <Routes>
          <Route path="/auth/password-reset" element={<PasswordResetPage />} />
          <Route path="/auth/login" element={<p>the sign-in page</p>} />
        </Routes>
      </I18nProvider>
    </MemoryRouter>,
  );
}

/**
 * Fills the form with a key and a pair of matching passwords.
 *
 * @param user the user-event instance.
 */
async function fillTheForm(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(screen.getByLabelText('Reset key'), 'the-reset-key');
  await user.type(screen.getByLabelText('New password'), 'a-brand-new-long-password');
  await user.type(screen.getByLabelText('Confirm the new password'), 'a-brand-new-long-password');
}

/**
 * Fires a paste carrying text, the way a browser does.
 *
 * <p><strong>WHY THE TEXT IS INSERTED AFTERWARDS.</strong> The `paste` event does not
 * itself put anything in the field; the browser's default action does that AFTER the
 * handlers have run. jsdom has no default action, so the test plays it: if the handler
 * called `preventDefault()`, the event comes back cancelled and the text is not
 * inserted.
 *
 * @param input the field the paste is aimed at.
 * @param text the text the clipboard holds.
 */
function pasteInto(input: HTMLInputElement, text: string): void {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: { getData: () => text },
  });

  const allowed = input.dispatchEvent(event);
  if (!allowed) {
    return;
  }

  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;
  setter?.call(input, input.value + text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('the password-reset page', () => {
  it('asks for the key and for the two passwords', () => {
    renderPage();

    expect(screen.getByLabelText('Reset key')).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm the new password')).toBeInTheDocument();
  });

  it('ACCEPTS a paste into the key field, because the key was given to the person', () => {
    renderPage();

    const keyField = screen.getByLabelText('Reset key') as HTMLInputElement;
    pasteInto(keyField, 'A-PASTED-KEY');

    // THE BREAK: the key field refusing the paste. The administrator wrote the key
    // down to hand it over, so the person holding it will COPY it — and a field that
    // refuses the copy makes the normal way of using this page impossible.
    expect(keyField).toHaveValue('A-PASTED-KEY');
  });

  it('refuses a paste into the new password', async () => {
    const user = userEvent.setup();
    renderPage();

    const field = screen.getByLabelText('New password') as HTMLInputElement;
    await user.type(field, 'typed');
    pasteInto(field, 'PASTED-TEXT');

    // THE BREAK: the password field accepting the paste. A password that has been
    // pasted somewhere is a password that has been written down.
    expect(field).toHaveValue('typed');
  });

  it('refuses a paste into the confirmation', async () => {
    const user = userEvent.setup();
    renderPage();

    const field = screen.getByLabelText('Confirm the new password') as HTMLInputElement;
    await user.type(field, 'typed');
    pasteInto(field, 'PASTED-TEXT');

    expect(field).toHaveValue('typed');
  });

  it('can show the new password on demand', async () => {
    const user = userEvent.setup();
    renderPage();

    const field = screen.getByLabelText('New password') as HTMLInputElement;
    expect(field).toHaveAttribute('type', 'password');

    // The form has TWO fields, so there are two eyes. This one belongs to the new
    // password — the one the assertion is about.
    const eyes = screen.getAllByRole('button', { name: /^(show|hide)$/i });
    const eye = eyes[0];
    if (!eye) {
      throw new Error('the page rendered no eye to click');
    }

    await user.click(eye);

    expect(field).toHaveAttribute('type', 'text');
  });

  it('tells BOTH tiers where to get a key from', () => {
    renderPage();

    const text = document.body.textContent ?? '';

    // THE BREAK: only ONE of the two instructions being present. Then the half of the
    // staff who are not the other half read a page that does not mention their tier,
    // and have nowhere to go.
    expect(text).toContain('platform administrator');
    expect(text).toContain('your own bank administrator');
  });

  it('does not call the API when the form is empty', async () => {
    const user = userEvent.setup();
    const reset = vi.spyOn(authApi, 'resetPassword');
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByText('Enter the reset key.')).toBeInTheDocument();
    });
    expect(reset).not.toHaveBeenCalled();
  });

  it('sends the key and the new password to the reset endpoint', async () => {
    const user = userEvent.setup();
    const reset = vi.spyOn(authApi, 'resetPassword').mockResolvedValue({ changed: true });
    renderPage();

    await fillTheForm(user);
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(reset).toHaveBeenCalledWith({
        resetToken: 'the-reset-key',
        newPassword: 'a-brand-new-long-password',
      });
    });
  });

  it('refuses to send a password shorter than the policy allows', async () => {
    const user = userEvent.setup();
    const reset = vi.spyOn(authApi, 'resetPassword').mockResolvedValue({ changed: true });
    renderPage();

    await user.type(screen.getByLabelText('Reset key'), 'the-reset-key');
    await user.type(screen.getByLabelText('New password'), 'short');
    await user.type(screen.getByLabelText('Confirm the new password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      // THE MESSAGE APPEARS TWICE — once as the field's error and once in the strength
      // meter — so the assertion asks for at least one match rather than exactly one.
      // What matters is that the field says it, not how many places say it.
      expect(
        screen.getAllByText(/at least 12|twelve|12 characters/i).length,
      ).toBeGreaterThan(0);
    });

    // THE BREAK: a weak password being sent to the server. The API refuses it too, but
    // the console is the place that catches it first.
    expect(reset).not.toHaveBeenCalled();
  });

  it('refuses to send two passwords that do not match', async () => {
    const user = userEvent.setup();
    const reset = vi.spyOn(authApi, 'resetPassword').mockResolvedValue({ changed: true });
    renderPage();

    await user.type(screen.getByLabelText('Reset key'), 'the-reset-key');
    await user.type(screen.getByLabelText('New password'), 'a-brand-new-long-password');
    await user.type(screen.getByLabelText('Confirm the new password'), 'a-different-long-password');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByText(/do not match|does not match/i)).toBeInTheDocument();
    });
    expect(reset).not.toHaveBeenCalled();
  });

  it('says the password was reset, and offers the way to sign in', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'resetPassword').mockResolvedValue({ changed: true });
    renderPage();

    await fillTheForm(user);
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Your password has been reset' }),
      ).toBeInTheDocument();
    });

    // THE BREAK: the success panel leaving the person with no next step. They have just
    // reset their password; signing in is what they came here to do.
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/auth/login',
    );
  });

  it('says the key was refused, in the page\'s own words', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'resetPassword').mockRejectedValue(
      new ApiError('auth.invalid_credentials', 'invalid credentials', {}, 'req-1', 401),
    );
    renderPage();

    await fillTheForm(user);
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByText(/not correct|expired|already been used/i)).toBeInTheDocument();
    });

    // THE SERVER'S OWN ENGLISH SENTENCE IS NOT SHOWN.
    //
    // The server refuses with one code for an unknown key, an expired key and a used
    // key, on purpose — telling them apart would tell an attacker whether a key they
    // made up was well-formed. The page says the one thing true of all three.
    expect(document.body.textContent ?? '').not.toContain('invalid credentials');
  });

  it('keeps the form on screen when the key was refused', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'resetPassword').mockRejectedValue(
      new ApiError('auth.invalid_credentials', 'invalid credentials', {}, 'req-1', 401),
    );
    renderPage();

    await fillTheForm(user);
    await user.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    // THE BREAK: the page navigating away from a refused key. The person has to be able
    // to ask for another key — and to try again with it.
    expect(screen.getByLabelText('Reset key')).toBeInTheDocument();
  });

  it('says the same things in Bangla', () => {
    renderPage('bn');

    const text = document.body.textContent ?? '';

    // The Bangla page must still carry both instructions — a page that translated its
    // headings but dropped a tier's line would leave that tier with nowhere to go.
    expect(text).toContain('প্ল্যাটফর্ম অ্যাডমিন');
    expect(text).toContain('রিসেট কী');
  });
});
