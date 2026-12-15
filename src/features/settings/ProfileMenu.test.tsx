import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { ProfileMenu } from './ProfileMenu';
import { useStaffStore } from '@/stores/staffStore';

/**
 * THE PROFILE MENU.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The menu is how a staff member reaches
 * the settings page, and it is the one piece of new chrome in the shell. So:
 *
 * <ul>
 *   <li><strong>IT IS CLOSED TO BEGIN WITH, AND IT OPENS ON A CLICK.</strong> The menu's
 *       contents are not on the page until they are asked for.</li>
 *   <li><strong>IT NAMES ITS OWN STATE.</strong> {@code aria-expanded} says whether the
 *       menu is open, so a screen reader announces the button as pressed or not.</li>
 *   <li><strong>IT CLOSES AGAIN.</strong> Escape closes it, and the focus goes back to
 *       the button — a menu that closes and leaves the focus on something that no longer
 *       exists sends the next Tab from nowhere.</li>
 *   <li><strong>AND ITS LINK POINTS AT THE SETTINGS ROUTE.</strong> A link to nowhere is
 *       a broken promise.</li>
 * </ul>
 */

/**
 * Renders the menu with a staff member signed in.
 *
 * @param roles the roles the signed-in user holds
 */
function renderProfileMenu(roles: string[] = ['MAKER']) {
  useStaffStore.getState().signIn({
    email: 'maker@demobank.bd',
    roles,
  });

  return render(
    <MemoryRouter initialEntries={['/review']}>
      <I18nProvider initialLocale="en">
        <ProfileMenu />
      </I18nProvider>
    </MemoryRouter>,
  );
}

describe('the profile menu', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useStaffStore.getState().signOut();
  });

  it('is closed to begin with, and its button says so', () => {
    renderProfileMenu();

    const button = screen.getByRole('button', { name: 'Account' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    // AND THE MENU IS NOT ON THE PAGE YET.
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens on a click and shows the signed-in member', async () => {
    const user = userEvent.setup();

    renderProfileMenu();
    await user.click(screen.getByRole('button', { name: 'Account' }));

    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Account' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    // THE ADDRESS IS SHOWN — the person can see whose account this is.
    //
    // It appears twice — once on the button, once in the menu — so the assertion is on
    // the MENU's copy, which is the one that names the account the menu acts on.
    expect(screen.getByRole('menu')).toHaveTextContent('maker@demobank.bd');
  });

  it('links to the settings page', async () => {
    const user = userEvent.setup();

    renderProfileMenu();
    await user.click(screen.getByRole('button', { name: 'Account' }));

    const link = screen.getByRole('menuitem', { name: 'Settings' });
    expect(link).toHaveAttribute('href', '/settings');
  });

  it('closes on Escape and gives the focus back to the button', async () => {
    const user = userEvent.setup();

    renderProfileMenu();
    const button = screen.getByRole('button', { name: 'Account' });

    await user.click(button);
    expect(screen.getByRole('menu')).toBeTruthy();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).toBeNull();
    // AND THE FOCUS IS BACK ON THE BUTTON, so the next Tab starts somewhere real.
    expect(button).toHaveFocus();
  });

  it('closes when the user clicks outside it', async () => {
    const user = userEvent.setup();

    renderProfileMenu();

    await user.click(screen.getByRole('button', { name: 'Account' }));
    expect(screen.getByRole('menu')).toBeTruthy();

    await user.click(document.body);

    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes when the user tabs out of it', async () => {
    const user = userEvent.setup();

    renderProfileMenu();

    await user.click(screen.getByRole('button', { name: 'Account' }));
    expect(screen.getByRole('menu')).toBeTruthy();

    /*
     * THE FOCUS LEAVES THE MENU, IN TWO TABS.
     *
     * <p>The first Tab moves the focus from the button onto the settings link — which is
     * INSIDE the menu, so the menu correctly stays open. The second Tab moves it past
     * the link and out of the menu entirely, and THAT is the moment the menu closes.
     *
     * <p>The second Tab is the interesting one, because the focus lands on nothing at
     * all: the link is the last focusable thing in the menu, and there is nothing after
     * it. A handler that asked "where did the focus go?" would have no answer — so the
     * handler asks "did the focus LEAVE?", which has one.
     */
    await user.tab();
    expect(screen.getByRole('menu')).toBeTruthy();

    await user.tab();
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
