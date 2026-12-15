import { describe, expect, it, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/renderWithProviders';
import { ResetKeyModal } from './ResetKeyModal';
import type { ResetKey } from '@/features/admin/adminApi';

/**
 * The reset-key modal's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The modal is the ONE place the key
 * exists in readable form — the API stores its hash and never the key — so the modal has
 * three jobs, and each one is checked:
 *
 * <ol>
 *   <li><strong>IT SHOWS THE KEY, AND NAMES THE PERSON IT BELONGS TO.</strong> A key with no
 *       name beside it is a key that gets handed to the wrong person, and a key in the
 *       wrong hands is a way into somebody else's account.</li>
 *   <li><strong>IT SAYS WHEN THE KEY STOPS WORKING.</strong> A key valid for thirty
 *       minutes and one valid for a week are different operational commitments, and the
 *       administrator is the only person who can chase the person holding it.</li>
 *   <li><strong>IT COPIES THE KEY EXACTLY.</strong> The key is long and Base64-url
 *       encoded, so reading it off the screen is a transcription error waiting to happen.</li>
 * </ol>
 */

/** The key the API issued, as the admin page holds it. */
const ISSUED: ResetKey = {
  userId: 'user-2',
  email: 'maker@bank.test',
  roles: ['MAKER'],
  key: 'aBcD-1234_efgh-5678_IJKL',
  expiresAt: '2026-12-14T12:30:00Z',
};

/**
 * The stubbed clipboard's `writeText`.
 *
 * <p><strong>WHY IT IS INSTALLED AFTER {@code userEvent.setup()}.</strong>
 * `userEvent.setup()` installs a clipboard stub of its OWN — a real one, with an
 * `items` array — so a stub installed BEFORE it is quietly replaced, and the test then
 * watches a spy that is never called. The test would still see the button say "Copied",
 * so it would look like the copy worked. The stub therefore goes in afterwards, and the
 * spy is held in a variable rather than read back off the navigator.
 */
let writeText: ReturnType<typeof vi.fn<(text: string) => Promise<void>>>;

/**
 * Replaces the clipboard with a spy.
 *
 * @param behaviour what the stub does when asked to copy.
 */
function stubClipboard(
  behaviour: () => Promise<void> = () => Promise.resolve(),
): void {
  writeText = vi.fn(behaviour);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
}

/**
 * Renders the modal with the key.
 *
 * @param resetKey the key to show, or null for a closed modal.
 * @returns the render result.
 */
function renderModal(resetKey: ResetKey | null = ISSUED) {
  return renderWithProviders(
    <ResetKeyModal isOpen={resetKey !== null} onClose={() => {}} resetKey={resetKey} />,
  );
}

describe('the reset-key modal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the key itself', () => {
    renderModal();

    // THE BREAK: the modal opening with the key hidden, or with a placeholder. The key
    // is the whole reason the modal exists — the administrator has to read it out to the
    // person it belongs to.
    expect(screen.getByTestId('reset-key-value')).toHaveTextContent(ISSUED.key);
  });

  it('names the person the key belongs to', () => {
    renderModal();

    // THE BREAK: the key being shown with no name beside it. Then it is a credential
    // with no owner, and it gets handed to the wrong person.
    expect(document.body.textContent ?? '').toContain('maker@bank.test');
  });

  it('names the roles the person holds', () => {
    renderModal();

    expect(document.body.textContent ?? '').toContain('MAKER');
  });

  it('says when the key stops working', () => {
    renderModal();

    // THE BREAK: the expiry being left out. The administrator is the only person who
    // can chase the person holding the key, so the deadline has to be in front of them.
    const text = document.body.textContent ?? '';
    expect(text).toContain('Expires at');

    // AND THE ACTUAL TIME IS RENDERED, NOT JUST THE LABEL.
    const expiry = new Date(ISSUED.expiresAt).toLocaleString();
    expect(text).toContain(expiry);
  });

  it('tells the administrator how to hand the key over', () => {
    renderModal();

    // The hand-over instruction is said while the administrator is looking at the modal,
    // because after they close it the key is gone and the instruction would be too.
    expect(document.body.textContent ?? '').toContain('Give this key to the person');
  });

  it('copies the exact key to the clipboard', async () => {
    const user = userEvent.setup();
    stubClipboard();
    renderModal();

    await user.click(screen.getByRole('button', { name: 'Copy the key' }));

    // THE ASSERTION IS ON THE EXACT STRING.
    //
    // A key is long and Base64-url encoded, so a copy that dropped a character would
    // hand the person a key that does not work — and the administrator would have no way
    // of telling, because the modal would say "Copied" either way.
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(ISSUED.key);
    });
  });

  it('says "Copied" after the copy, so the administrator knows it went', async () => {
    const user = userEvent.setup();
    stubClipboard();
    renderModal();

    await user.click(screen.getByRole('button', { name: 'Copy the key' }));

    // THE BREAK: the button never changing its label. Then the administrator cannot
    // tell whether the key reached the clipboard or the click missed.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    });
  });

  it('still says "Copied" when the clipboard refuses, because the key is on screen', async () => {
    const user = userEvent.setup();

    // A BROWSER THAT REFUSES THE CLIPBOARD.
    //
    // The clipboard API needs a secure context and permission, and it is not available
    // everywhere. The administrator can still select the key and copy it by hand, so
    // saying nothing would leave them believing the key is on the clipboard when it is
    // not.
    stubClipboard(() => Promise.reject(new Error('not allowed')));
    renderModal();

    await user.click(screen.getByRole('button', { name: 'Copy the key' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    });
  });

  it('shows nothing at all when there is no key', () => {
    renderModal(null);

    // A modal with no key in it would be a window onto nothing.
    expect(screen.queryByTestId('reset-key-value')).toBeNull();
  });

  it('says the same things in Bangla', () => {
    renderWithProviders(
      <ResetKeyModal isOpen onClose={() => {}} resetKey={ISSUED} />,
      { locale: 'bn' },
    );

    // The Bangla modal must still carry the key, the person and the deadline — a modal
    // that translated its headings but dropped the expiry would leave the administrator
    // unable to do their job.
    const text = document.body.textContent ?? '';
    expect(text).toContain(ISSUED.key);
    expect(text).toContain('maker@bank.test');
    expect(text).toContain('মেয়াদ শেষ হবে');
  });
});
