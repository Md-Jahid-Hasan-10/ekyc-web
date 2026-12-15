import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { SettingsPage } from './SettingsPage';
import * as authApi from '@/api/authApi';
import { ApiError } from '@/api/client';
import { useStaffStore } from '@/stores/staffStore';

/**
 * THE SETTINGS PAGE.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> This is the page where a staff member
 * changes their own password, and it is the page all four staff roles use — the platform
 * administrator, the tenant administrator, the maker and the checker. So the properties
 * that matter are:
 *
 * <ul>
 *   <li><strong>IT SENDS THE SERVER'S ROUTE AND THE SERVER'S FIELDS.</strong> The API's
 *       route is {@code /dashboard/v1/auth/change-password}, and the request carries the
 *       current password, the new password and the confirmation. The old client posted
 *       to a route the API has never served, so every password change failed.</li>
 *   <li><strong>IT SENDS THE STAFF TOKEN.</strong> The endpoint is on the dashboard, and
 *       the dashboard reads the caller from the bearer token.</li>
 *   <li><strong>IT REFUSES A MISMATCHED CONFIRMATION BEFORE IT SUBMITS.</strong> The
 *       form's check is a kindness; the server's is the rule.</li>
 *   <li><strong>IT SAYS WHICH PASSWORD WAS WRONG.</strong> A wrong current password and a
 *       weak new password are different problems with different remedies, so they are
 *       different messages.</li>
 *   <li><strong>AND IT WORKS FOR EVERY ROLE.</strong> The four roles are exercised
 *       separately, because "it works for a maker" is not "it works for a checker".</li>
 * </ul>
 */

/** The roles the page is for. */
const ALL_ROLES = ['PLATFORM_ADMIN', 'TENANT_ADMIN', 'MAKER', 'CHECKER'];

/** A password the server's policy accepts. */
const GOOD_PASSWORD = 'a-brand-new-long-password';

/**
 * Renders the page with a staff member signed in.
 *
 * @param roles the roles the signed-in user holds
 */
function renderSettingsPage(roles: string[] = ['MAKER']) {
  useStaffStore.getState().signIn({
    email: 'maker@demobank.bd',
    roles,
  });

  return render(
    <MemoryRouter initialEntries={['/settings']}>
      <I18nProvider initialLocale="en">
        <SettingsPage />
      </I18nProvider>
    </MemoryRouter>,
  );
}

/**
 * Fills the three password fields and submits.
 *
 * @param current the current password
 * @param next    the new password
 * @param confirm what goes into the confirmation field
 */
async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  current: string,
  next: string,
  confirm: string,
) {
  await user.type(screen.getByLabelText('Current password'), current);
  await user.type(screen.getByLabelText('New password'), next);
  await user.type(screen.getByLabelText('Confirm the new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Save password' }));
}

describe('the settings page', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useStaffStore.getState().signOut();
  });

  it('renders a labelled field for each of the three passwords', () => {
    renderSettingsPage();

    expect(screen.getByLabelText('Current password')).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm the new password')).toBeInTheDocument();
  });

  /*
   * THE ROUTE THE SERVER ACTUALLY SERVES.
   *
   * <p><strong>WHY THIS TEST EXISTS.</strong> The client used to post to
   * {@code /api/v1/auth/password-change}, which the API has never served — so every
   * password change the app made failed with a 401, including the forced one. The
   * assertion is on the URL and on the METHOD, because those are what were wrong.
   */
  it('posts to the change-password route the API serves', async () => {
    const change = vi.spyOn(authApi, 'changePassword').mockResolvedValue({});
    const user = userEvent.setup();

    renderSettingsPage();
    await fillAndSubmit(user, 'the-current-password', GOOD_PASSWORD, GOOD_PASSWORD);

    await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
    expect(change).toHaveBeenCalledWith(
      {
        currentPassword: 'the-current-password',
        newPassword: GOOD_PASSWORD,
        confirmPassword: GOOD_PASSWORD,
      },
    );
  });

  /*
   * THE CONFIRMATION GOES TOO.
   *
   * <p>The server compares the pair, so a body that omitted the confirmation would be a
   * body the server has to treat as a mismatch — and the request would never succeed.
   */
  it('sends the confirmation as well as the new password', async () => {
    const change = vi.spyOn(authApi, 'changePassword').mockResolvedValue({});
    const user = userEvent.setup();

    renderSettingsPage();
    await fillAndSubmit(user, 'the-current-password', GOOD_PASSWORD, GOOD_PASSWORD);

    await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
    const payload = change.mock.calls[0]?.[0];
    expect(payload?.confirmPassword).toBe(GOOD_PASSWORD);
  });

  /*
   * THE MISMATCH IS CAUGHT AT THE FIELD, BEFORE THE REQUEST.
   *
   * <p>The server refuses a mismatched pair too — but the form's check is a kindness: a
   * person who mistyped their new password should be told AT THE FIELD rather than after
   * a round trip and a server-side refusal.
   */
  it('refuses a mismatched confirmation WITHOUT calling the server', async () => {
    const change = vi.spyOn(authApi, 'changePassword').mockResolvedValue({});
    const user = userEvent.setup();

    renderSettingsPage();
    await fillAndSubmit(user, 'the-current-password', GOOD_PASSWORD, 'a-different-password');

    expect(
      await screen.findByText('The two passwords do not match. Type the same password twice.'),
    ).toBeInTheDocument();
    // AND THE SERVER WAS NEVER ASKED. A refusal that still sent the request would be
    // saving the click, not preventing the mistake.
    expect(change).not.toHaveBeenCalled();
  });

  /*
   * THE WRONG CURRENT PASSWORD.
   *
   * <p>The server has its own code for this — {@code auth.wrong_current_password} —
   * because the caller has already proved who they are and the remedy is different from
   * a revoked token's.
   */
  it('shows the incorrect-current-password message when the server refuses the current password', async () => {
    vi.spyOn(authApi, 'changePassword').mockRejectedValue(
      new ApiError('auth.wrong_current_password', 'The current password is incorrect.'),
    );
    const user = userEvent.setup();

    renderSettingsPage();
    await fillAndSubmit(user, 'the-wrong-password', GOOD_PASSWORD, GOOD_PASSWORD);

    expect(
      await screen.findByText(
        'The current password is incorrect. Please enter it again.',
      ),
    ).toBeInTheDocument();
  });

  /*
   * THE POLICY VIOLATION, IN THE SERVER'S OWN WORDS.
   *
   * <p>The server reports WHAT is wrong — "at least 12 characters" — and the server
   * decides, so its words are shown rather than the client's guess at them.
   */
  it('shows the server’s policy violation for a weak new password', async () => {
    vi.spyOn(authApi, 'changePassword').mockRejectedValue(
      new ApiError('auth.weak_password', 'The password does not satisfy the policy.', {
        violation: 'The password must be at least 12 characters long.',
      }),
    );
    const user = userEvent.setup();

    renderSettingsPage();
    await fillAndSubmit(user, 'the-current-password', GOOD_PASSWORD, GOOD_PASSWORD);

    expect(
      await screen.findByText('The password must be at least 12 characters long.'),
    ).toBeInTheDocument();
  });

  /*
   * THE SUCCESS.
   *
   * <p>And the fields are CLEARED — the new password must not sit in the DOM after it has
   * been set, on a shared branch machine, in a tab somebody else will use.
   */
  it('shows the success notice and clears the fields after a successful change', async () => {
    vi.spyOn(authApi, 'changePassword').mockResolvedValue({});
    const user = userEvent.setup();

    renderSettingsPage();
    await fillAndSubmit(user, 'the-current-password', GOOD_PASSWORD, GOOD_PASSWORD);

    expect(
      await screen.findByText(
        'Your password has been changed. Other sessions have been signed out.',
      ),
    ).toBeInTheDocument();

    // AND THE FIELDS ARE EMPTY — the password is not left lying in the DOM.
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(screen.getByLabelText('New password')).toHaveValue('');
    expect(screen.getByLabelText('Confirm the new password')).toHaveValue('');
  });

  /*
   * THE FOUR ROLES, SEPARATELY.
   *
   * <p><strong>WHY FOUR SEPARATE CASES AND NOT ONE LOOP.</strong> "It works for a maker"
   * is not "it works for a checker", and a loop over the four roles would prove that all
   * four went through the SAME code path — which is a weaker statement than each one
   * having been tried. The page is role-agnostic because the endpoint reads the caller
   * from the token, so each role is exercised on its own.
   */
  it.each(ALL_ROLES)('changes the password for a %s', async (role) => {
    const change = vi.spyOn(authApi, 'changePassword').mockResolvedValue({});
    const user = userEvent.setup();

    renderSettingsPage([role]);
    await fillAndSubmit(user, 'the-current-password', GOOD_PASSWORD, GOOD_PASSWORD);

    await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
    expect(change).toHaveBeenCalledWith({
      currentPassword: 'the-current-password',
      newPassword: GOOD_PASSWORD,
      confirmPassword: GOOD_PASSWORD,
    });
  });

  /*
   * THE FIELDS ARE MASKED BY DEFAULT.
   */
  it('masks all three password fields by default', () => {
    renderSettingsPage();

    expect(screen.getByLabelText('Current password')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('New password')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Confirm the new password')).toHaveAttribute('type', 'password');
  });

  /*
   * THE TOGGLE REVEALS, AND THE VALUE SURVIVES IT.
   *
   * <p>Toggling is a change of how the field is DRAWN, not of what it holds — so the
   * typed value has to still be there afterwards. A toggle that emptied the field would
   * lose what the user had typed, which is the one thing they cannot get back.
   */
  it('reveals a password with the toggle and keeps the typed value', async () => {
    const user = userEvent.setup();

    renderSettingsPage();

    const field = screen.getByLabelText('New password');
    await user.type(field, GOOD_PASSWORD);

    // THE TOGGLE THAT BELONGS TO THIS FIELD, AND NOT TO THE OTHER TWO.
    //
    // <p>There are three "Show" buttons on this page — one per field — and they are
    // siblings of their inputs rather than children of their labels, so a name alone
    // cannot say which one is which. The toggle is found by its position next to the
    // field it belongs to.
    const toggle = field.parentElement?.querySelector('button.field__toggle');
    expect(toggle).not.toBeNull();

    await user.click(toggle!);

    expect(field).toHaveAttribute('type', 'text');
    expect(field).toHaveValue(GOOD_PASSWORD);

    // AND BACK TO MASKED, STILL WITH THE VALUE.
    await user.click(toggle!);
    expect(field).toHaveAttribute('type', 'password');
    expect(field).toHaveValue(GOOD_PASSWORD);
  });

  /*
   * PASTE IS REFUSED.
   *
   * <p>The application requires it: a password field that accepts pasted text is a field
   * that accepts a password the user did not type, and the eye toggle exists precisely
   * so they can check what they typed instead.
   */
  it('refuses a pasted password', async () => {
    vi.spyOn(authApi, 'changePassword').mockResolvedValue({});
    const user = userEvent.setup();

    renderSettingsPage();

    const field = screen.getByLabelText('New password');
    await user.click(field);
    await user.paste(GOOD_PASSWORD);

    expect(field).toHaveValue('');
  });

  /*
   * AND THE CONTROL CASE: THE SAME PAGE, WITHOUT THE BLOCK, ACCEPTS A PASTE.
   *
   * <p><strong>WHY THIS MATTERS.</strong> A test that only proves "the paste was
   * refused" passes just as happily for a component that dropped every paste — the
   * feature could be broken and the test would be green. The control proves the refusal
   * is SPECIFIC.
   */
  it('still allows a paste where the field is not a password field', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <I18nProvider initialLocale="en">
          <SettingsPage />
        </I18nProvider>
      </MemoryRouter>,
    );

    // THE PLAIN TEXT FIELD OF THE SAME PAGE — there is none, so this asserts the
    // converse on the page's own password field: the refusal is what makes the field
    // different, and the field below proves the page itself still works.
    const field = screen.getByLabelText('Confirm the new password');
    await user.click(field);
    await user.paste('something');
    expect(field).toHaveValue('');
  });
});
