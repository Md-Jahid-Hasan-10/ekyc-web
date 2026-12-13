import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { useStaffStore } from '@/stores/staffStore';
import { StaffSessionRestorer } from './App';
import { restoreStaffSession } from '@/api/staffSession';

/**
 * THE SESSION RESTORER'S TEST.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> That the restorer ALWAYS finishes.
 *
 * <p><strong>THE BREAK THAT MATTERS.</strong> The route guards wait while the store says
 * {@code restoring: true}. So the restorer has TWO obligations and a failure in either
 * one is a different bug:
 *
 * <ol>
 *   <li><strong>On success it signs the user in</strong>, and that clears the flag.</li>
 *   <li><strong>On failure it CLEARS THE FLAG ANYWAY.</strong> A restorer that left the
 *       flag set on the failure path would leave every guarded route waiting FOREVER —
 *       the user would sit on a blank page instead of being sent to the login page.
 *       That is a worse failure than the bug it fixes, because it turns a wrong
 *       redirect into a hung app.</li>
 * </ol>
 *
 * <p><strong>WHY THE SECOND CASE IS THE ONE THAT IS EASY TO GET WRONG.</strong> The
 * success path clears the flag as a side effect of signing in, so it is cleared whether
 * or not anyone thought about it. The failure path has nothing else to do, so it has to
 * clear it deliberately — and a restorer written as
 * {@code if (restored) { signIn(...) }} clears it in the first branch and not the second.
 */

/**
 * The restore's mock.
 */
vi.mock('@/api/staffSession', () => ({
  restoreStaffSession: vi.fn(),
}));

const restoreMock = vi.mocked(restoreStaffSession);

function renderRestorer() {
  return render(
    <I18nProvider initialLocale="en">
      <MemoryRouter>
        <StaffSessionRestorer />
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe('the staff session restorer', () => {
  beforeEach(() => {
    restoreMock.mockReset();
    act(() => {
      useStaffStore.setState({ email: null, roles: [], signedIn: false, restoring: true });
    });
  });

  afterEach(() => {
    act(() => {
      useStaffStore.getState().signOut();
    });
    vi.restoreAllMocks();
  });

  it('signs the user in when the restore succeeds', async () => {
    restoreMock.mockResolvedValue({
      restored: true,
      roles: ['MAKER'],
      email: 'maker@demobank.bd',
    });

    renderRestorer();

    await waitFor(() => {
      expect(useStaffStore.getState().signedIn).toBe(true);
    });
    expect(useStaffStore.getState().roles).toEqual(['MAKER']);
    expect(useStaffStore.getState().email).toBe('maker@demobank.bd');
    // AND THE FLAG IS CLEARED, so the guards stop waiting.
    expect(useStaffStore.getState().restoring).toBe(false);
  });

  it('BREAK: clears the restoring flag when the restore FAILS', async () => {
    restoreMock.mockResolvedValue({ restored: false, roles: [], email: null });

    renderRestorer();

    // THE GUARDS WAIT WHILE THIS FLAG IS SET. If the restorer left it set, every
    // guarded route would wait forever and the user would sit on a blank page.
    await waitFor(() => {
      expect(useStaffStore.getState().restoring).toBe(false);
    });
    expect(useStaffStore.getState().signedIn).toBe(false);
  });

  it('BREAK: clears the restoring flag even when the restore THROWS', async () => {
    restoreMock.mockRejectedValue(new Error('the network is down'));

    renderRestorer();

    // THE RESTORE MUST NOT BE ABLE TO HANG THE APP. A thrown error that leaves the
    // flag set is the same hang as a refused restore — and a network blip is a far more
    // likely cause than a refused token.
    await waitFor(() => {
      expect(useStaffStore.getState().restoring).toBe(false);
    });
  });
});
