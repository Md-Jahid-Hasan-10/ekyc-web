import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/renderWithProviders';
import { setStaffAccessToken } from '@/api/client';
import { TenantStaffPage } from './TenantStaffPage';

/**
 * The tenant staff page's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> This page is the bank's own hiring
 * surface, so the properties that matter are:
 *
 * <ol>
 *   <li><strong>A BANK CAN APPOINT A SECOND ADMINISTRATOR.</strong> Every tenant must keep
 *       at least one administrator, so the only way a bank ever gets a second one is through
 *       this page. A role dropdown without TENANT_ADMIN makes that impossible.</li>
 *   <li><strong>A BANK CAN HIRE SEVERAL PEOPLE IN ONE REQUEST.</strong> Each row carries an
 *       address and a role, and every person gets their OWN token — two rows sharing one
 *       token would leave one of them unable to sign up.</li>
 *   <li><strong>THE LAST ADMINISTRATOR'S REFUSAL IS SHOWN IN THE PAGE'S OWN LANGUAGE.</strong>
 *       The server's sentence for this refusal is in English; the page's is not.</li>
 *   <li><strong>AND A PARTIAL BATCH IS REPORTED HONESTLY.</strong> The rows that went
 *       through and the rows that did not are both visible.</li>
 * </ol>
 */

/**
 * A fetch stub that answers with the platform's envelope.
 */
function envelope(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => (name === 'X-Correlation-Id' ? 'req-1' : null) },
    json: () =>
      Promise.resolve({ data, error: null, requestId: 'req-1' }) as unknown as never,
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
 * A stubbed {@code fetch}, typed so its recorded calls carry both arguments.
 */
type FetchStub = ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;

/**
 * The calls a stubbed fetch recorded.
 */
function callsOf(mock: FetchStub): { url: string; init?: RequestInit }[] {
  return mock.mock.calls.map((call) => ({ url: String(call[0]), init: call[1] }));
}

/**
 * The body a call carried, parsed.
 */
function bodyOf(call: { init?: RequestInit }): Record<string, unknown> {
  return JSON.parse(String(call.init?.body)) as Record<string, unknown>;
}

/** A staff member, as the list route serves one. */
const AN_ADMIN = {
  id: 'user-1',
  email: 'admin@bank.test',
  status: 'ACTIVE',
  mustChangePassword: false,
  createdAt: '2026-12-01T10:00:00Z',
  lastLoginAt: '2026-12-02T09:00:00Z',
  roles: ['TENANT_ADMIN'],
  branchCode: null,
};

/**
 * The bank's branches, as the branch route serves them.
 *
 * <p><strong>TWO OPEN BRANCHES AND ONE CLOSED.</strong> The closed one is here on
 * purpose: a branch the bank no longer takes customers at must not be offered for
 * hiring, and a test that only ever seeded open branches could not tell the difference
 * between "the filter works" and "there was nothing to filter".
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

/**
 * Renders the page with a staff list.
 */
function renderPage(locale: 'en' | 'bn' = 'en') {
  return renderWithProviders(<TenantStaffPage />, { locale });
}

/**
 * Lets the staff list load.
 */
async function connect(): Promise<void> {
  await waitFor(() => {
    expect(globalThis.fetch).toHaveBeenCalled();
  });
}

/**
 * Opens the bulk editor and adds a row.
 *
 * <p><strong>THE BRANCH IS PICKED TOO, WHEN THE ROLE NEEDS ONE.</strong> A maker or a
 * checker row carries a branch, and the API refuses a maker row that names none — so a
 * test that filled in the address and the role and nothing else would be testing a
 * request the server rejects.
 */
function addBulkRow(email: string, role: string, branchCode = 'BRANCH-001'): void {
  const emails = screen.getAllByLabelText(/Email address/i);
  const emailField = emails[emails.length - 1] as HTMLInputElement;
  fireEvent.change(emailField, { target: { value: email } });

  const roles = screen.getAllByLabelText(/^Role/i);
  const roleField = roles[roles.length - 1] as HTMLSelectElement;
  fireEvent.change(roleField, { target: { value: role } });

  if (role === 'MAKER' || role === 'CHECKER') {
    const branches = screen.getAllByLabelText(/^Branch/i);
    const branchField = branches[branches.length - 1] as HTMLSelectElement;
    fireEvent.change(branchField, { target: { value: branchCode } });
  }
}

describe('the tenant staff page', () => {
  beforeEach(() => {
    setStaffAccessToken('staff-jwt');

    // THE DEFAULT STUB ANSWERS BOTH ROUTES THE PAGE CALLS.
    //
    // The staff list AND the branch list. A stub that answered everything with the
    // staff list would hand the page a list of "branches" that are staff members, and
    // the branch dropdown would be empty for a reason that had nothing to do with the
    // code under test.
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      return envelope([AN_ADMIN]);
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    setStaffAccessToken(null);
  });

  it('lists the bank\'s own staff', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('admin@bank.test'));
  });

  it('offers TENANT_ADMIN as a role a bank administrator may hand out', async () => {
    renderPage();
    await connect();

    fireEvent.click(screen.getByRole('button', { name: 'Invite a staff member' }));

    const roleSelect = screen.getByLabelText(/^Role/i) as HTMLSelectElement;
    const options = Array.from(roleSelect.options).map((option) => option.value);

    // THE BREAK: TENANT_ADMIN being dropped from the dropdown. That would leave a bank
    // permanently unable to appoint a second administrator — and therefore permanently
    // unable to remove its first one.
    expect(options).toContain('TENANT_ADMIN');
    expect(options).toContain('MAKER');
    expect(options).toContain('CHECKER');
  });

  it('does NOT offer PLATFORM_ADMIN, which belongs to the platform tier', async () => {
    renderPage();
    await connect();

    fireEvent.click(screen.getByRole('button', { name: 'Invite a staff member' }));

    const roleSelect = screen.getByLabelText(/^Role/i) as HTMLSelectElement;
    const options = Array.from(roleSelect.options).map((option) => option.value);

    // THE BREAK: PLATFORM_ADMIN appearing here. A bank administrator must not be able to
    // mint a platform administrator — that role manages every bank.
    expect(options).not.toContain('PLATFORM_ADMIN');
  });

  // ---------------------------------------------------------------------------
  //  The branch a maker or a checker is hired at
  // ---------------------------------------------------------------------------

  it('asks which branch a MAKER is hired at', async () => {
    renderPage();
    await connect();

    fireEvent.click(screen.getByRole('button', { name: 'Invite a staff member' }));

    const branchSelect = screen.getByLabelText(/^Branch/i) as HTMLSelectElement;
    const options = Array.from(branchSelect.options).map((option) => option.value);

    // THE BREAK: the branch dropdown missing, or empty. Then the admin cannot say which
    // branch the maker works at — and the API refuses a maker with no branch, so the
    // console would let the admin fill in a form the server rejects.
    expect(options).toContain('BRANCH-001');
    expect(options).toContain('BRANCH-002');
  });

  it('does NOT offer a CLOSED branch for hiring', async () => {
    renderPage();
    await connect();

    fireEvent.click(screen.getByRole('button', { name: 'Invite a staff member' }));

    const branchSelect = screen.getByLabelText(/^Branch/i) as HTMLSelectElement;
    const options = Array.from(branchSelect.options).map((option) => option.value);

    // THE BREAK: a closed branch being offered. A closed branch takes no customers, so a
    // maker hired there would have an empty queue forever — and the API refuses it too, so
    // the console would be offering something the server rejects.
    expect(options).not.toContain('BRANCH-999');
  });

  it('does NOT ask for a branch when the role is TENANT_ADMIN', async () => {
    renderPage();
    await connect();

    fireEvent.click(screen.getByRole('button', { name: 'Invite a staff member' }));

    const roleSelect = screen.getByLabelText(/^Role/i) as HTMLSelectElement;
    fireEvent.change(roleSelect, { target: { value: 'TENANT_ADMIN' } });

    // THE BREAK: the branch dropdown still being there for an administrator. An
    // administrator administers EVERY branch, so a branch on them is a lie — and the API
    // refuses it.
    expect(screen.queryByLabelText(/^Branch/i)).toBeNull();
  });

  it('sends the branch with a single invitation', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (String(url).includes('/staff/invitations')) {
        return envelope({
          email: 'maker@bank.test',
          role: 'MAKER',
          token: 'token-maker',
          expiresAt: '2026-12-08T10:00:00Z',
        });
      }
      return envelope([AN_ADMIN]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    fireEvent.click(screen.getByRole('button', { name: 'Invite a staff member' }));

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'maker@bank.test' },
    });
    fireEvent.change(screen.getByLabelText(/^Branch/i), {
      target: { value: 'BRANCH-002' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Invite a staff member', hidden: false }));

    await waitFor(() => {
      const inviteCalls = callsOf(fetchMock).filter(
        (call) =>
          call.url.includes('/staff/invitations') &&
          !call.url.includes('/bulk'),
      );
      expect(inviteCalls.length).toBe(1);
    });

    const inviteCall = callsOf(fetchMock).find(
      (call) => call.url.includes('/staff/invitations') && !call.url.includes('/bulk'),
    );
    const body = bodyOf(inviteCall ?? {});

    // THE BRANCH GOES WITH THE INVITATION. A branch the admin chose and the platform
    // forgot is a maker assigned to nobody.
    expect(body.branchCode).toBe('BRANCH-002');
    expect(body.role).toBe('MAKER');
  });

  it('sends NO branch when the role is TENANT_ADMIN', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (String(url).includes('/staff/invitations')) {
        return envelope({
          email: 'admin2@bank.test',
          role: 'TENANT_ADMIN',
          token: 'token-admin',
          expiresAt: '2026-12-08T10:00:00Z',
        });
      }
      return envelope([AN_ADMIN]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    fireEvent.click(screen.getByRole('button', { name: 'Invite a staff member' }));

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'admin2@bank.test' },
    });
    fireEvent.change(screen.getByLabelText(/^Role/i), {
      target: { value: 'TENANT_ADMIN' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Invite a staff member', hidden: false }));

    await waitFor(() => {
      const inviteCalls = callsOf(fetchMock).filter(
        (call) =>
          call.url.includes('/staff/invitations') &&
          !call.url.includes('/bulk'),
      );
      expect(inviteCalls.length).toBe(1);
    });

    const inviteCall = callsOf(fetchMock).find(
      (call) => call.url.includes('/staff/invitations') && !call.url.includes('/bulk'),
    );
    const body = bodyOf(inviteCall ?? {});

    // THE BREAK: a branch being sent for an administrator. The API refuses it, and an
    // administrator belongs to every branch rather than to one.
    expect(body.branchCode).toBeNull();
  });

  it('shows each member\'s branch in the staff list', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      return envelope([
        {
          ...AN_ADMIN,
          id: 'user-2',
          email: 'maker@bank.test',
          roles: ['MAKER'],
          branchCode: 'BRANCH-002',
        },
      ]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('maker@bank.test'),
    );

    // THE BREAK: the staff list not carrying the branch. An administrator who cannot see
    // the assignment cannot maintain it — and the branch is what routes the cases.
    expect(document.body.textContent ?? '').toContain('BRANCH-002');
  });

  it('sends one request carrying every row of the batch', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (String(url).includes('/staff/invitations/bulk')) {
        return envelope({
          issued: [
            {
              email: 'one@bank.test',
              role: 'MAKER',
              token: 'token-one',
              expiresAt: '2026-12-08T10:00:00Z',
            },
            {
              email: 'two@bank.test',
              role: 'CHECKER',
              token: 'token-two',
              expiresAt: '2026-12-08T10:00:00Z',
            },
          ],
          failures: [],
        });
      }
      return envelope([AN_ADMIN]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    fireEvent.click(screen.getByRole('button', { name: 'Add several at once' }));

    addBulkRow('one@bank.test', 'MAKER');
    fireEvent.click(screen.getByRole('button', { name: 'Add another row' }));
    addBulkRow('two@bank.test', 'CHECKER');

    fireEvent.click(screen.getByRole('button', { name: 'Send the invitations' }));

    await waitFor(() => {
      const bulkCalls = callsOf(fetchMock).filter((call) =>
        call.url.includes('/staff/invitations/bulk'),
      );
      expect(bulkCalls.length).toBe(1);
    });

    const bulkCall = callsOf(fetchMock).find((call) =>
      call.url.includes('/staff/invitations/bulk'),
    );
    const body = bodyOf(bulkCall ?? {});

    // AND EACH ROW CARRIES ITS OWN BRANCH. A department is not hired at one place, and
    // the API refuses a maker row that names none — so a row without a branch would be a
    // row the server rejects.
    expect(body.invitations).toEqual([
      { email: 'one@bank.test', role: 'MAKER', branchCode: 'BRANCH-001' },
      { email: 'two@bank.test', role: 'CHECKER', branchCode: 'BRANCH-001' },
    ]);
  });

  it('shows each person their OWN invitation token', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (String(url).includes('/staff/invitations/bulk')) {
        return envelope({
          issued: [
            {
              email: 'one@bank.test',
              role: 'MAKER',
              token: 'token-one',
              expiresAt: '2026-12-08T10:00:00Z',
            },
            {
              email: 'two@bank.test',
              role: 'CHECKER',
              token: 'token-two',
              expiresAt: '2026-12-08T10:00:00Z',
            },
          ],
          failures: [],
        });
      }
      return envelope([AN_ADMIN]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    fireEvent.click(screen.getByRole('button', { name: 'Add several at once' }));
    addBulkRow('one@bank.test', 'MAKER');
    fireEvent.click(screen.getByRole('button', { name: 'Add another row' }));
    addBulkRow('two@bank.test', 'CHECKER');
    fireEvent.click(screen.getByRole('button', { name: 'Send the invitations' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('token-one'),
    );

    const text = document.body.textContent ?? '';

    // THE BREAK: both people being shown the SAME token. Then one of them could sign up
    // and the other could not — and the console would have said both were invited.
    expect(text).toContain('token-one');
    expect(text).toContain('token-two');
  });

  it('reports the rows that did not go through, without hiding the ones that did', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (String(url).includes('/staff/invitations/bulk')) {
        return envelope({
          issued: [
            {
              email: 'one@bank.test',
              role: 'MAKER',
              token: 'token-one',
              expiresAt: '2026-12-08T10:00:00Z',
            },
          ],
          failures: [
            {
              email: 'two@bank.test',
              role: 'CHECKER',
              reason: 'The role is not one this bank may hand out.',
            },
          ],
        });
      }
      return envelope([AN_ADMIN]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    fireEvent.click(screen.getByRole('button', { name: 'Add several at once' }));
    addBulkRow('one@bank.test', 'MAKER');
    fireEvent.click(screen.getByRole('button', { name: 'Add another row' }));
    addBulkRow('two@bank.test', 'CHECKER');
    fireEvent.click(screen.getByRole('button', { name: 'Send the invitations' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('These were not sent'),
    );

    const text = document.body.textContent ?? '';

    // THE ISSUED ONE IS STILL THERE.
    expect(text).toContain('token-one');
    // AND THE FAILED ONE IS NAMED, WITH ITS REASON.
    expect(text).toContain('two@bank.test');
    expect(text).toContain('The role is not one this bank may hand out.');
  });

  it('shows the last-administrator refusal in Bangla, not the server\'s English sentence', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (target.includes('/deactivate')) {
        return refusal(
          'client.last_tenant_admin',
          'A bank must keep at least one administrator. Appoint another administrator before removing this one.',
        );
      }
      if (init?.method === 'POST') {
        return envelope([AN_ADMIN]);
      }
      return envelope([AN_ADMIN]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage('bn');
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('admin@bank.test'));

    fireEvent.click(screen.getByRole('button', { name: 'সরান' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('শেষ প্রশাসক'),
    );

    const text = document.body.textContent ?? '';

    // THE PAGE'S OWN BANGLLA SENTENCE.
    expect(text).toContain('এই ব্যাংকের শেষ প্রশাসক');
    // AND NOT THE SERVER'S ENGLISH ONE. The server's sentence is for the API's log.
    expect(text).not.toContain('Appoint another administrator before removing this one');
  });

  it('keeps the staff list after a refused removal, so the admin sees who is still there', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (String(url).includes('/deactivate')) {
        return refusal(
          'client.last_tenant_admin',
          'A bank must keep at least one administrator.',
        );
      }
      return envelope([AN_ADMIN]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('admin@bank.test'));

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('last administrator of the bank'),
    );

    // THE BREAK: the row being removed from the table on a refused removal. The server
    // refused, so nothing changed — and the admin must see their bank still has its
    // administrator, not an empty table.
    expect(document.body.textContent ?? '').toContain('admin@bank.test');
  });

  it('removes a staff member when the server allows it', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (String(url).includes('/deactivate')) {
        return envelope({});
      }
      return envelope([AN_ADMIN]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('admin@bank.test'));

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => {
      const deactivateCalls = callsOf(fetchMock).filter((call) =>
        call.url.includes('/deactivate'),
      );
      expect(deactivateCalls.length).toBe(1);
    });

    const deactivateCall = callsOf(fetchMock).find((call) => call.url.includes('/deactivate'));
    expect(deactivateCall?.url).toContain('/dashboard/v1/client/staff/');
    expect(deactivateCall?.url).toContain('/deactivate');
  });

  it('sends the staff token, and never a bank API key', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      String(url).includes('/client/branches') ? envelope(BRANCHES) : envelope([AN_ADMIN]),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    const headers = callsOf(fetchMock).map((call) => (call.init?.headers ?? {}) as Record<string, string>);

    // THE BREAK: the page asking for the bank's API key. That credential belongs to the
    // bank's own server, and the admin's staff token is all this page needs.
    expect(headers.every((sent) => sent['X-API-Key'] === undefined)).toBe(true);
    expect(headers.every((sent) => sent.Authorization === 'Bearer staff-jwt')).toBe(true);
  });

  // ---------------------------------------------------------------------------
  //  The password reset key
  // ---------------------------------------------------------------------------

  it('offers a reset key for a MAKER', async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      return envelope([{ ...AN_ADMIN, id: 'user-2', email: 'maker@bank.test', roles: ['MAKER'] }]);
    }) as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('maker@bank.test'),
    );

    // THE BREAK: the button missing for a maker. Then a maker who has lost their
    // password has nobody to ask — the tenant administrator is the tier that answers
    // for them, and this is the page where that answer is given.
    expect(
      screen.getAllByRole('button', { name: 'Generate password reset key' }).length,
    ).toBeGreaterThan(0);
  });

  it('offers a reset key for a CHECKER', async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      return envelope([
        { ...AN_ADMIN, id: 'user-3', email: 'checker@bank.test', roles: ['CHECKER'] },
      ]);
    }) as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('checker@bank.test'),
    );

    expect(
      screen.getAllByRole('button', { name: 'Generate password reset key' }).length,
    ).toBeGreaterThan(0);
  });

  it('does NOT offer a reset key for a TENANT_ADMIN', async () => {
    // THE BREAK: the button being there for another administrator. A bank's
    // administrator tier is answerable to the platform — a bank administrator who could
    // mint a colleague's credential could take the bank's four-eyes rule apart. The API
    // refuses it too; the console is not the thing that decides, but a button that
    // always fails wastes the administrator's time.
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      return envelope([AN_ADMIN]);
    }) as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('admin@bank.test'),
    );

    expect(
      screen.queryByRole('button', { name: 'Generate password reset key' }),
    ).toBeNull();
  });

  it('does NOT offer a reset key for a DEACTIVATED person', async () => {
    // A deactivated user cannot sign in, so a key that could restore their access
    // would be the opposite of what deactivation is for.
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      return envelope([
        {
          ...AN_ADMIN,
          id: 'user-4',
          email: 'gone@bank.test',
          roles: ['MAKER'],
          status: 'DEACTIVATED',
        },
      ]);
    }) as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('gone@bank.test'),
    );

    expect(
      screen.queryByRole('button', { name: 'Generate password reset key' }),
    ).toBeNull();
  });

  it('issues the key for the person whose button was clicked', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (target.includes('/password-reset-keys')) {
        return envelope({
          userId: 'user-2',
          email: 'maker@bank.test',
          roles: ['MAKER'],
          key: 'the-issued-key',
          expiresAt: '2026-12-14T12:30:00Z',
        });
      }
      return envelope([
        { ...AN_ADMIN, id: 'user-2', email: 'maker@bank.test', roles: ['MAKER'] },
      ]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('maker@bank.test'),
    );

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Generate password reset key' })[0] as HTMLElement,
    );

    await waitFor(() => {
      const keyCalls = callsOf(fetchMock).filter((call) =>
        call.url.includes('/password-reset-keys'),
      );
      expect(keyCalls.length).toBe(1);
    });

    const keyCall = callsOf(fetchMock).find((call) =>
      call.url.includes('/password-reset-keys'),
    );

    // THE KEY IS ASKED FOR BY THE PERSON'S OWN ID. The tenant is NOT a parameter —
    // it comes from the staff token's claim, so a caller that could name its own tenant
    // could address another bank's staff.
    expect(keyCall?.url).toContain('/dashboard/v1/client/staff/user-2/password-reset-keys');
    expect(keyCall?.init?.method).toBe('POST');
  });

  it('shows the issued key in the modal, and only there', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (target.includes('/password-reset-keys')) {
        return envelope({
          userId: 'user-2',
          email: 'maker@bank.test',
          roles: ['MAKER'],
          key: 'the-issued-key',
          expiresAt: '2026-12-14T12:30:00Z',
        });
      }
      return envelope([
        { ...AN_ADMIN, id: 'user-2', email: 'maker@bank.test', roles: ['MAKER'] },
      ]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('maker@bank.test'),
    );

    // BEFORE THE CLICK, THE KEY IS NOT ON THE PAGE.
    expect(screen.queryByTestId('reset-key-value')).toBeNull();

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Generate password reset key' })[0] as HTMLElement,
    );

    // AFTER THE CLICK, IT IS. The modal is the one and only moment the key exists in
    // readable form — the platform stores only its hash.
    await waitFor(() => {
      expect(screen.getByTestId('reset-key-value')).toHaveTextContent('the-issued-key');
    });
  });

  it('says the key could not be generated when the server refuses', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      if (target.includes('/password-reset-keys')) {
        return refusal(
          'auth.reset_key_not_permitted',
          'That person may not be given a reset key.',
        );
      }
      return envelope([
        { ...AN_ADMIN, id: 'user-2', email: 'maker@bank.test', roles: ['MAKER'] },
      ]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('maker@bank.test'),
    );

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Generate password reset key' })[0] as HTMLElement,
    );

    await waitFor(() => {
      expect(
        screen.getByText('The password reset key could not be generated.'),
      ).toBeInTheDocument();
    });

    // AND NO KEY IS SHOWN. A refused request produced no key.
    expect(screen.queryByTestId('reset-key-value')).toBeNull();
  });

  it('says the same thing in Bangla', async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/client/branches')) {
        return envelope(BRANCHES);
      }
      return envelope([
        { ...AN_ADMIN, id: 'user-2', email: 'maker@bank.test', roles: ['MAKER'] },
      ]);
    }) as unknown as typeof fetch;

    renderPage('bn');
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('maker@bank.test'),
    );

    // THE BREAK: the English label surviving in the Bangla console. The button an
    // administrator is looking for in the Bangla console must carry the Bangla name.
    expect(
      screen.getAllByRole('button', { name: 'পাসওয়ার্ড রিসেট কী তৈরি করুন' }).length,
    ).toBeGreaterThan(0);
  });
});
