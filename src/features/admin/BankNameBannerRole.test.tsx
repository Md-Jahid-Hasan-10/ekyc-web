import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { useStaffStore } from '@/stores/staffStore';
import { renderWithProviders } from '@/test/renderWithProviders';
import { BankNameBanner } from './BankNameBanner';

/**
 * The role and the branch in the dashboard header.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong>
 *
 * <ol>
 *   <li><strong>EVERY STAFF ROLE IS NAMED.</strong> The header already says which bank the
 *       person works for; it did not say WHAT they do there. A maker and a checker in the
 *       same branch read the same cases and do different things with them, so the header
 *       has to say which one this is.</li>
 *   <li><strong>AND A MAKER OR A CHECKER IS ALSO TOLD WHICH BRANCH.</strong> A maker and a
 *       checker work a queue; the branch IS the queue. A header that names the role but not
 *       the queue leaves the person guessing which of a bank's branches their cases come
 *       from.</li>
 *   <li><strong>AND A PLATFORM ADMINISTRATOR IS TOLD THEIR ROLE AND NOTHING ELSE.</strong>
 *       They work for every bank, so there is no bank name and no branch — but they DO
 *       have a role, and the header is the only place on the screen that can say so.</li>
 *   <li><strong>AND A MAKER WITH NO BRANCH IS TOLD SO, IN WORDS.</strong> "No branch
 *       assigned" is a fact the bank can fix. A blank line would look like a broken
 *       layout.</li>
 * </ol>
 *
 * <p><strong>WHY THE SERVER'S ANSWER IS DRIVEN, RATHER THAN THE STORE.</strong> The store
 * holds what the header draws, but the store is not where the answer comes from. A test
 * that only set the store would prove the banner renders a string — not that the string
 * is the RIGHT one for this person. So the fetch is mocked, and the answer it gives is the
 * one under test.
 */
describe('the role and branch in the header', () => {
  /**
   * A signed-in staff member, as the current-user read serves one.
   */
  interface TheAnswer {
    userId?: string;
    email?: string | null;
    displayName?: string | null;
    roles?: string[];
    roleLabels?: string[];
    tenantId?: string | null;
    tenantName?: string | null;
    branch?: {
      code: string;
      name: string | null;
      districtName: string | null;
      thanaName: string | null;
      active: boolean;
    } | null;
  }

  /**
   * Makes the server answer the current-user read with the given answer.
   *
   * @param answer the answer the server gives
   */
  function theServerSays(answer: TheAnswer): void {
    globalThis.fetch = vi.fn(async (url: string) => {
      const target = String(url);

      // THE BANK'S NAME COMES FROM ITS OWN READ. A stub that answered every path with
      // the current-user answer would hand the bank-name read a staff member — and the
      // header would be testing a shape the server never sends.
      if (target.includes('/tenant/me')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: () =>
            Promise.resolve({
              data: { id: answer.tenantId ?? 'tenant-1', name: answer.tenantName ?? null },
              error: null,
              requestId: 'r',
            }),
        } as unknown as Response;
      }

      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: () =>
          Promise.resolve({
            data: {
              userId: answer.userId ?? 'user-1',
              email: answer.email ?? 'staff@bank.test',
              displayName: answer.displayName ?? null,
              roles: answer.roles ?? [],
              roleLabels: answer.roleLabels ?? [],
              tenantId: answer.tenantId ?? 'tenant-1',
              tenantName: answer.tenantName ?? null,
              branch: answer.branch ?? null,
            },
            error: null,
            requestId: 'r',
          }),
      } as unknown as Response;
    }) as unknown as typeof fetch;
  }

  /**
   * Makes the server FAIL the current-user read, and answer everything else.
   */
  function theServerRefusesTheRead(): void {
    globalThis.fetch = vi.fn(async (url: string) => {
      const target = String(url);

      if (target.includes('/tenant/me')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: () =>
            Promise.resolve({
              data: { id: 'tenant-1', name: 'Demo Bank of Bangladesh' },
              error: null,
              requestId: 'r',
            }),
        } as unknown as Response;
      }

      return {
        ok: false,
        status: 500,
        headers: { get: () => null },
        json: () =>
          Promise.resolve({
            data: null,
            error: { code: 'server.error', message: 'The read failed.', details: {} },
            requestId: 'r',
          }),
      } as unknown as Response;
    }) as unknown as typeof fetch;
  }

  beforeEach(() => {
    theServerSays({
      roles: ['MAKER'],
      roleLabels: ['Maker'],
      tenantName: 'Demo Bank of Bangladesh',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    act(() => {
      useStaffStore.getState().signOut();
    });
  });

  // ---------------------------------------------------------------------------
  //  The role
  // ---------------------------------------------------------------------------

  it('names a bank administrator\'s role', async () => {
    theServerSays({
      roles: ['TENANT_ADMIN'],
      roleLabels: ['Bank Admin'],
      tenantName: 'Demo Bank of Bangladesh',
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'admin@bank.test', roles: ['TENANT_ADMIN'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-role-badge').textContent).toBe('Bank Admin');
    });

    // AND THE BANK'S NAME IS STILL THERE. The role is an addition under it, not a
    // replacement of it.
    expect(screen.getByText('Demo Bank of Bangladesh')).toBeTruthy();
  });

  it('names a checker\'s role', async () => {
    theServerSays({
      roles: ['CHECKER'],
      roleLabels: ['Checker'],
      tenantName: 'Demo Bank of Bangladesh',
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'checker@bank.test', roles: ['CHECKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-role-badge').textContent).toBe('Checker');
    });
  });

  it('names a maker\'s role', async () => {
    theServerSays({
      roles: ['MAKER'],
      roleLabels: ['Maker'],
      tenantName: 'Demo Bank of Bangladesh',
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@bank.test', roles: ['MAKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-role-badge').textContent).toBe('Maker');
    });
  });

  it('names a platform administrator\'s role, and shows no bank and no branch', async () => {
    // THE PLATFORM ADMINISTRATOR'S ANSWER. No bank, no branch — and a role, because the
    // role is the one fact the header can honestly give them.
    theServerSays({
      roles: ['PLATFORM_ADMIN'],
      roleLabels: ['Platform Admin'],
      tenantId: null,
      tenantName: null,
      branch: null,
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'platform@ekyc.local', roles: ['PLATFORM_ADMIN'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-role-badge').textContent).toBe('Platform Admin');
    });

    // THE BREAK: a bank name appearing for somebody who works for every bank. They would
    // be reading another bank's name across their whole console.
    expect(screen.queryByText('Demo Bank of Bangladesh')).toBeNull();
    // AND A BRANCH LINE. They work for no branch at all.
    expect(screen.queryByTestId('staff-branch-line')).toBeNull();
  });

  // ---------------------------------------------------------------------------
  //  The branch
  // ---------------------------------------------------------------------------

  it('shows a maker the branch they work at, with its code in brackets', async () => {
    theServerSays({
      roles: ['MAKER'],
      roleLabels: ['Maker'],
      tenantName: 'Demo Bank of Bangladesh',
      branch: {
        code: 'BR002',
        name: 'Rangpur Sadar Branch',
        districtName: 'Rangpur',
        thanaName: 'Rangpur Sadar',
        active: true,
      },
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@bank.test', roles: ['MAKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-branch-line').textContent).toBe(
        'Rangpur Sadar Branch (BR002)',
      );
    });

    expect(screen.getByTestId('staff-role-badge').textContent).toBe('Maker');
  });

  it('shows a checker the branch they work at', async () => {
    theServerSays({
      roles: ['CHECKER'],
      roleLabels: ['Checker'],
      tenantName: 'Demo Bank of Bangladesh',
      branch: {
        code: 'BR002',
        name: 'Rangpur Sadar Branch',
        districtName: 'Rangpur',
        thanaName: 'Rangpur Sadar',
        active: true,
      },
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'checker@bank.test', roles: ['CHECKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-branch-line').textContent).toBe(
        'Rangpur Sadar Branch (BR002)',
      );
    });
  });

  it('shows ONLY the code when the branch has no name', async () => {
    // A branch the bank has deleted leaves the assignment pointing at nothing — and the
    // code is the honest answer in that case. A pair of empty brackets would be a hole in
    // the middle of a sentence.
    theServerSays({
      roles: ['MAKER'],
      roleLabels: ['Maker'],
      tenantName: 'Demo Bank of Bangladesh',
      branch: {
        code: 'BR002',
        name: null,
        districtName: null,
        thanaName: null,
        active: false,
      },
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@bank.test', roles: ['MAKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-branch-line').textContent).toBe('BR002');
    });
  });

  it('shows ONLY the name when the branch has no code', async () => {
    theServerSays({
      roles: ['MAKER'],
      roleLabels: ['Maker'],
      tenantName: 'Demo Bank of Bangladesh',
      branch: {
        code: '',
        name: 'Rangpur Sadar Branch',
        districtName: 'Rangpur',
        thanaName: 'Rangpur Sadar',
        active: true,
      },
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@bank.test', roles: ['MAKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-branch-line').textContent).toBe('Rangpur Sadar Branch');
    });
  });

  it('carries the whole branch line in a tooltip, so a truncated one is still readable', async () => {
    const LONG_NAME = 'A Branch With A Very Long Name That Goes On And On For A While';

    theServerSays({
      roles: ['MAKER'],
      roleLabels: ['Maker'],
      tenantName: 'Demo Bank of Bangladesh',
      branch: {
        code: 'BR002',
        name: LONG_NAME,
        districtName: 'Rangpur',
        thanaName: 'Rangpur Sadar',
        active: true,
      },
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@bank.test', roles: ['MAKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-branch-line')).toBeTruthy();
    });

    expect(screen.getByTestId('staff-branch-line').getAttribute('title')).toBe(
      `${LONG_NAME} (BR002)`,
    );
  });

  // ---------------------------------------------------------------------------
  //  The maker with no branch
  // ---------------------------------------------------------------------------

  it('tells a maker with no branch that none is assigned, in words', async () => {
    theServerSays({
      roles: ['MAKER'],
      roleLabels: ['Maker'],
      tenantName: 'Demo Bank of Bangladesh',
      branch: null,
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@bank.test', roles: ['MAKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-branch-line').textContent).toBe('No branch assigned');
    });

    // AND THE ROLE IS STILL SHOWN. The person is a maker; they simply have no queue yet.
    expect(screen.getByTestId('staff-role-badge').textContent).toBe('Maker');
  });

  it('tells a checker with no branch that none is assigned', async () => {
    theServerSays({
      roles: ['CHECKER'],
      roleLabels: ['Checker'],
      tenantName: 'Demo Bank of Bangladesh',
      branch: null,
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'checker@bank.test', roles: ['CHECKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-branch-line').textContent).toBe('No branch assigned');
    });
  });

  it('shows NO branch line for a bank administrator, who works at no branch', async () => {
    theServerSays({
      roles: ['TENANT_ADMIN'],
      roleLabels: ['Bank Admin'],
      tenantName: 'Demo Bank of Bangladesh',
      branch: null,
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'admin@bank.test', roles: ['TENANT_ADMIN'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-role-badge').textContent).toBe('Bank Admin');
    });

    // THE BREAK: "No branch assigned" for an administrator. It would be a falsehood about
    // them — they administer EVERY branch.
    expect(screen.queryByTestId('staff-branch-line')).toBeNull();
    expect(screen.queryByText('No branch assigned')).toBeNull();
  });

  // ---------------------------------------------------------------------------
  //  The wait, and the failure
  // ---------------------------------------------------------------------------

  it('shows a small loading mark while the read is in flight', async () => {
    // THE READ NEVER ANSWERS. So the header is caught in its wait — which is the state
    // the console is in for as long as the network takes.
    globalThis.fetch = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/tenant/me')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: () =>
            Promise.resolve({
              data: { id: 'tenant-1', name: 'Demo Bank of Bangladesh' },
              error: null,
              requestId: 'r',
            }),
        } as unknown as Response;
      }
      return new Promise<Response>(() => {
        /* never settles */
      });
    }) as unknown as typeof fetch;

    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@bank.test', roles: ['MAKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-profile-loading')).toBeTruthy();
    });

    // AND THE PAGE IS STILL THERE. A wait must not take the console away.
    expect(screen.getByTestId('bank-name-banner')).toBeTruthy();
  });

  it('offers a retry when the read fails, and does not break the page', async () => {
    theServerRefusesTheRead();

    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@bank.test', roles: ['MAKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-profile-error')).toBeTruthy();
    });

    // THE PAGE IS STILL THE PAGE. The role and the branch are a convenience; a failed
    // read must not put an error banner across the console.
    expect(screen.getByTestId('bank-name-banner')).toBeTruthy();
    expect(screen.getByText('Demo Bank of Bangladesh')).toBeTruthy();
    // AND THE RETRY IS THERE.
    expect(screen.getByRole('button', { name: /try again/i })).toBeTruthy();
  });

  it('asks again when the retry is pressed', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/tenant/me')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: () =>
            Promise.resolve({
              data: { id: 'tenant-1', name: 'Demo Bank of Bangladesh' },
              error: null,
              requestId: 'r',
            }),
        } as unknown as Response;
      }
      return {
        ok: false,
        status: 500,
        headers: { get: () => null },
        json: () =>
          Promise.resolve({
            data: null,
            error: { code: 'server.error', message: 'The read failed.', details: {} },
            requestId: 'r',
          }),
      } as unknown as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@bank.test', roles: ['MAKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-profile-error')).toBeTruthy();
    });

    const before = fetchMock.mock.calls.length;

    act(() => {
      screen.getByRole('button', { name: /try again/i }).click();
    });

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(before);
    });
  });

  // ---------------------------------------------------------------------------
  //  One user, then another
  // ---------------------------------------------------------------------------

  it('shows the SECOND user\'s branch after a sign-out and a sign-in', async () => {
    theServerSays({
      roles: ['MAKER'],
      roleLabels: ['Maker'],
      tenantName: 'Demo Bank of Bangladesh',
      branch: {
        code: 'BR002',
        name: 'Rangpur Sadar Branch',
        districtName: 'Rangpur',
        thanaName: 'Rangpur Sadar',
        active: true,
      },
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'first@bank.test', roles: ['MAKER'] });
    });

    renderWithProviders(<BankNameBanner />);

    await waitFor(() => {
      expect(screen.getByTestId('staff-branch-line').textContent).toBe(
        'Rangpur Sadar Branch (BR002)',
      );
    });

    // THE SIGN-OUT CLEARS THE HEADER'S FACTS. A branch left behind would be the previous
    // user's branch on the next user's screen.
    act(() => {
      useStaffStore.getState().signOut();
    });

    expect(useStaffStore.getState().branch).toBeNull();
    expect(useStaffStore.getState().roleLabel).toBeNull();

    // AND THE NEXT SIGN-IN ASKS AGAIN, RATHER THAN READING THE CACHE.
    theServerSays({
      roles: ['CHECKER'],
      roleLabels: ['Checker'],
      tenantName: 'Demo Bank of Bangladesh',
      branch: {
        code: 'BR011',
        name: 'Dhaka Division Branch',
        districtName: 'Dhaka',
        thanaName: 'Ramna',
        active: true,
      },
    });

    act(() => {
      useStaffStore.getState().signIn({ email: 'second@bank.test', roles: ['CHECKER'] });
    });

    await waitFor(() => {
      expect(screen.getByTestId('staff-branch-line').textContent).toBe(
        'Dhaka Division Branch (BR011)',
      );
    });

    expect(screen.getByTestId('staff-role-badge').textContent).toBe('Checker');
  });
});
