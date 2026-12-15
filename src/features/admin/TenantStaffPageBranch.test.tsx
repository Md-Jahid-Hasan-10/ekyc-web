import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/renderWithProviders';
import { setStaffAccessToken } from '@/api/client';
import { TenantStaffPage } from './TenantStaffPage';

/**
 * Moving a maker or a checker to a branch, from the staff list.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong>
 *
 * <ol>
 *   <li><strong>THE STAFF LIST SHOWS THE BRANCH AS A COLUMN.</strong> A maker and a
 *       checker work a queue, and the queue is the branch. An administrator who cannot see
 *       the assignment cannot maintain it — and the branch is what routes the cases.</li>
 *   <li><strong>AND THE MOVE IS OFFERED ONLY TO THE PEOPLE WHO WORK A QUEUE.</strong> An
 *       administrator administers the whole bank, so a branch on them would be a lie — and
 *       the API refuses one.</li>
 *   <li><strong>AND THE MOVE IS A ROW IN THE LIST, NOT A PAGE AWAY.</strong> The point of
 *       the move is that the administrator can SEE the row they are changing.</li>
 *   <li><strong>AND THE DROPDOWN OFFERS ONLY THIS BANK'S OPEN BRANCHES.</strong> A closed
 *       branch takes no customers, so a maker moved there would have an empty queue
 *       forever — and the API refuses it as well.</li>
 * </ol>
 */
describe('the staff list\'s branch column and the move', () => {
  /**
   * A fetch stub that answers with the platform's envelope.
   */
  function envelope(data: unknown, status = 200): Response {
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (name: string) => (name === 'X-Correlation-Id' ? 'req-1' : null) },
      json: () => Promise.resolve({ data, error: null, requestId: 'req-1' }) as unknown as never,
    } as unknown as Response;
  }

  /**
   * A fetch stub that answers with an error envelope.
   */
  function refusal(code: string, message: string, status = 422): Response {
    return {
      ok: false,
      status,
      headers: { get: (name: string) => (name === 'X-Correlation-Id' ? 'req-2' : null) },
      json: () =>
        Promise.resolve({
          data: null,
          error: { code, message, details: {} },
          requestId: 'req-2',
        }) as unknown as never,
    } as unknown as Response;
  }

  /**
   * The bank's branches, as the branch route serves them.
   *
   * <p><strong>TWO OPEN BRANCHES AND ONE CLOSED.</strong> The closed one is here on
   * purpose: a branch the bank no longer takes customers at must not be offered, and a
   * test that only ever seeded open branches could not tell the difference between "the
   * filter works" and "there was nothing to filter".
   */
  const BRANCHES = [
    {
      code: 'BRANCH-001',
      name: 'ঢাকা বিভাগীয় শাখা',
      nameEn: 'Dhaka Division Branch',
      district: 'ঢাকা',
      status: 'ACTIVE',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    },
    {
      code: 'BRANCH-002',
      name: 'চট্টগ্রাম বিভাগীয় শাখা',
      nameEn: 'Chattogram Division Branch',
      district: 'চট্টগ্রাম',
      status: 'ACTIVE',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    },
    {
      code: 'BRANCH-999',
      name: 'বন্ধ শাখা',
      nameEn: 'Closed Branch',
      district: null,
      status: 'INACTIVE',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    },
  ];

  /** A bank administrator, as the staff list serves one. */
  const AN_ADMIN = {
    id: 'user-1',
    email: 'admin@bank.test',
    status: 'ACTIVE',
    mustChangePassword: false,
    createdAt: '2026-12-01T10:00:00Z',
    lastLoginAt: '2026-12-02T09:00:00Z',
    roles: ['TENANT_ADMIN'],
    branchCode: null,
    branchName: null,
  };

  /** A maker hired at the second branch. */
  const A_MAKER = {
    ...AN_ADMIN,
    id: 'user-2',
    email: 'maker@bank.test',
    roles: ['MAKER'],
    branchCode: 'BRANCH-002',
    branchName: 'চট্টগ্রাম বিভাগীয় শাখা',
  };

  /**
   * The calls a stubbed fetch recorded.
   */
  function callsOf(mock: ReturnType<typeof vi.fn>): { url: string; init?: RequestInit }[] {
    return mock.mock.calls.map((call) => ({
      url: String((call as unknown as [string, RequestInit?])[0]),
      init: (call as unknown as [string, RequestInit?])[1],
    }));
  }

  beforeEach(() => {
    setStaffAccessToken('staff-jwt');

    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      return envelope([AN_ADMIN, A_MAKER]);
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    setStaffAccessToken(null);
  });

  /**
   * Renders the page and lets the staff list load.
   */
  async function renderPage(): Promise<void> {
    renderWithProviders(<TenantStaffPage />);
    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('maker@bank.test');
    });
  }

  // ---------------------------------------------------------------------------
  //  The column
  // ---------------------------------------------------------------------------

  it('shows the branch NAME and the branch CODE in the list', async () => {
    await renderPage();

    const text = document.body.textContent ?? '';

    // THE BREAK: only the code. "BRANCH-002" tells an administrator which branch in a
    // list of codes — but "চট্টগ্রাম বিভাগীয় শাখা" is what they read out loud to a member
    // of staff. The code is what a case carries; the name is what a person says.
    expect(text).toContain('চট্টগ্রাম বিভাগীয় শাখা');
    expect(text).toContain('BRANCH-002');
  });

  it('shows a dash for a person who works at no branch', async () => {
    await renderPage();

    const adminRow = screen.getByText('admin@bank.test').closest('tr');
    const makerRow = screen.getByText('maker@bank.test').closest('tr');

    // THE ADMIN HAS NO BRANCH, AND THEIR CELL SAYS SO. An administrator who cannot tell
    // "no branch" from "not loaded" cannot maintain the assignment.
    expect(adminRow?.textContent ?? '').toContain('—');
    // AND THE MAKER'S CELL DOES NOT. The dash is in the admin's cell only.
    expect(makerRow?.textContent ?? '').not.toContain('—');
  });

  // ---------------------------------------------------------------------------
  //  The move
  // ---------------------------------------------------------------------------

  it('offers the move on a maker\'s row', async () => {
    await renderPage();

    const makerRow = screen.getByText('maker@bank.test').closest('tr');
    const button = Array.from(makerRow?.querySelectorAll('button') ?? []).find((candidate) =>
      (candidate.textContent ?? '').includes('Change branch'),
    );

    // THE BREAK: no move offered on a maker's row. Then a transfer cannot be made from
    // the list, and the branch an administrator can see is one they cannot change.
    expect(button).toBeTruthy();
  });

  it('does NOT offer the move on a bank administrator\'s row', async () => {
    await renderPage();

    const adminRow = screen.getByText('admin@bank.test').closest('tr');
    const button = Array.from(adminRow?.querySelectorAll('button') ?? []).find((candidate) =>
      (candidate.textContent ?? '').includes('Change branch'),
    );

    // THE BREAK: the move offered on an administrator. An administrator administers EVERY
    // branch, so a branch on them is a lie — and the API refuses one.
    expect(button).toBeUndefined();
  });

  it('opens the move as a row under the person being moved', async () => {
    await renderPage();

    const makerRow = screen.getByText('maker@bank.test').closest('tr');
    const button = Array.from(makerRow?.querySelectorAll('button') ?? []).find((candidate) =>
      (candidate.textContent ?? '').includes('Change branch'),
    );
    fireEvent.click(button as HTMLButtonElement);

    await waitFor(() => {
      expect(screen.getByLabelText(/^Branch/i)).toBeTruthy();
    });

    // AND THE ROW IS IN THE TABLE, NOT IN A MODAL OVER IT. The point of the move is that
    // the administrator can SEE the list they are working in.
    const select = screen.getByLabelText(/^Branch/i);
    expect(select.closest('tr')).toBeTruthy();
    expect(select.closest('tr')?.parentElement?.tagName).toBe('TBODY');
  });

  it('offers this bank\'s OPEN branches, as "name (code)"', async () => {
    await renderPage();

    const makerRow = screen.getByText('maker@bank.test').closest('tr');
    const button = Array.from(makerRow?.querySelectorAll('button') ?? []).find((candidate) =>
      (candidate.textContent ?? '').includes('Change branch'),
    );
    fireEvent.click(button as HTMLButtonElement);

    const select = screen.getByLabelText(/^Branch/i) as HTMLSelectElement;
    const options = Array.from(select.options);

    const labels = options.map((option) => option.textContent ?? '');
    const values = options.map((option) => option.value);

    // THE BREAK: a closed branch offered. A closed branch takes no customers, so a maker
    // moved there would have an empty queue forever — and the API refuses it too.
    expect(values).not.toContain('BRANCH-999');
    // AND THE SHAPE OF EACH OPTION. "Branch name (code)" is what an administrator reads
    // out loud.
    expect(labels).toContain('ঢাকা বিভাগীয় শাখা (BRANCH-001)');
    expect(labels).toContain('চট্টগ্রাম বিভাগীয় শাখা (BRANCH-002)');
  });

  it('starts the dropdown on the branch the person is already at', async () => {
    await renderPage();

    const makerRow = screen.getByText('maker@bank.test').closest('tr');
    const button = Array.from(makerRow?.querySelectorAll('button') ?? []).find((candidate) =>
      (candidate.textContent ?? '').includes('Change branch'),
    );
    fireEvent.click(button as HTMLButtonElement);

    const select = screen.getByLabelText(/^Branch/i) as HTMLSelectElement;

    // THE BREAK: an empty dropdown on someone who already has a branch. The administrator
    // would have to guess which one they were at — and a wrong guess is a wrong move.
    expect(select.value).toBe('BRANCH-002');
  });

  it('sends the branch the administrator chose', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (init?.method === 'PUT') {
        return envelope({ userId: 'user-2', branchCode: 'BRANCH-001' });
      }
      return envelope([AN_ADMIN, A_MAKER]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await renderPage();

    const makerRow = screen.getByText('maker@bank.test').closest('tr');
    const button = Array.from(makerRow?.querySelectorAll('button') ?? []).find((candidate) =>
      (candidate.textContent ?? '').includes('Change branch'),
    );
    fireEvent.click(button as HTMLButtonElement);

    fireEvent.change(screen.getByLabelText(/^Branch/i), {
      target: { value: 'BRANCH-001' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save branch/i }));

    await waitFor(() => {
      const moves = callsOf(fetchMock).filter((call) =>
        call.url.includes('/staff/user-2/branch'),
      );
      expect(moves.length).toBe(1);
    });

    const move = callsOf(fetchMock).find((call) => call.url.includes('/staff/user-2/branch'));
    expect(move?.init?.method).toBe('PUT');
    expect(JSON.parse(String(move?.init?.body))).toEqual({ branchCode: 'BRANCH-001' });
  });

  it('closes the move without changing anything when it is cancelled', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (init?.method === 'PUT') {
        return envelope({ userId: 'user-2', branchCode: 'BRANCH-001' });
      }
      return envelope([AN_ADMIN, A_MAKER]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await renderPage();

    const makerRow = screen.getByText('maker@bank.test').closest('tr');
    const button = Array.from(makerRow?.querySelectorAll('button') ?? []).find((candidate) =>
      (candidate.textContent ?? '').includes('Change branch'),
    );
    fireEvent.click(button as HTMLButtonElement);

    fireEvent.change(screen.getByLabelText(/^Branch/i), {
      target: { value: 'BRANCH-001' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));

    await waitFor(() => {
      expect(screen.queryByLabelText(/^Branch/i)).toBeNull();
    });

    // AND NOTHING WAS SENT. A cancelled move is a move that did not happen.
    const moves = callsOf(fetchMock).filter((call) => call.init?.method === 'PUT');
    expect(moves.length).toBe(0);
  });

  it('shows the server\'s refusal when the move is refused', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (init?.method === 'PUT') {
        return refusal(
          'client.branch_not_open',
          'That branch is closed, so nobody can be moved to it.',
        );
      }
      return envelope([AN_ADMIN, A_MAKER]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await renderPage();

    const makerRow = screen.getByText('maker@bank.test').closest('tr');
    const button = Array.from(makerRow?.querySelectorAll('button') ?? []).find((candidate) =>
      (candidate.textContent ?? '').includes('Change branch'),
    );
    fireEvent.click(button as HTMLButtonElement);

    fireEvent.change(screen.getByLabelText(/^Branch/i), {
      target: { value: 'BRANCH-001' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save branch/i }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'That branch is closed, so nobody can be moved to it.',
      );
    });

    // AND THE ROW IS STILL OPEN, so the administrator can pick again.
    expect(screen.getByLabelText(/^Branch/i)).toBeTruthy();
  });
});
