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
};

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
 */
function addBulkRow(email: string, role: string): void {
  const emails = screen.getAllByLabelText(/Email address/i);
  const emailField = emails[emails.length - 1] as HTMLInputElement;
  fireEvent.change(emailField, { target: { value: email } });

  const roles = screen.getAllByLabelText(/^Role/i);
  const roleField = roles[roles.length - 1] as HTMLSelectElement;
  fireEvent.change(roleField, { target: { value: role } });
}

describe('the tenant staff page', () => {
  beforeEach(() => {
    setStaffAccessToken('staff-jwt');

    globalThis.fetch = vi.fn(async () => envelope([AN_ADMIN])) as unknown as typeof fetch;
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

  it('sends one request carrying every row of the batch', async () => {
    const fetchMock = vi.fn(async (url: string) => {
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

    expect(body.invitations).toEqual([
      { email: 'one@bank.test', role: 'MAKER' },
      { email: 'two@bank.test', role: 'CHECKER' },
    ]);
  });

  it('shows each person their OWN invitation token', async () => {
    const fetchMock = vi.fn(async (url: string) => {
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
    const fetchMock = vi.fn(async () => envelope([AN_ADMIN]));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    const headers = callsOf(fetchMock).map((call) => (call.init?.headers ?? {}) as Record<string, string>);

    // THE BREAK: the page asking for the bank's API key. That credential belongs to the
    // bank's own server, and the admin's staff token is all this page needs.
    expect(headers.every((sent) => sent['X-API-Key'] === undefined)).toBe(true);
    expect(headers.every((sent) => sent.Authorization === 'Bearer staff-jwt')).toBe(true);
  });
});
