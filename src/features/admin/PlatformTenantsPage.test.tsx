import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/renderWithProviders';
import { setStaffAccessToken } from '@/api/client';
import { PlatformTenantsPage } from './PlatformTenantsPage';

/**
 * The platform tenants page's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> This is the platform administrator's
 * directory of banks, and it is the only page that sees every tenant. The reset-key duty
 * it carries is a duty to a bank's ADMINISTRATOR — the platform looks after the banks,
 * and a bank's administrator looks after its own makers and checkers. So the properties
 * that matter are:
 *
 * <ol>
 *   <li><strong>THE ADMINISTRATORS OF A BANK ARE FETCHED ONLY WHEN THAT BANK IS
 *       OPENED.</strong> The directory lists every bank, and asking each of them for its
 *       staff list the moment the page opened would be a request per bank for a list
 *       nobody asked for.</li>
 *   <li><strong>ONLY THE ADMINISTRATORS ARE LISTED.</strong> The bank's makers and
 *       checkers are that bank's own business — the API refuses the platform
 *       administrator on them — so listing them would be offering a look at people the
 *       platform does not look after.</li>
 *   <li><strong>AND THE KEY IS ISSUED FOR THE TENANT NAMED IN THE PATH.</strong> The
 *       platform's routes name the tenant, because naming a tenant is the platform
 *       tier's job.</li>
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

/** A bank, as the directory route serves one. */
const A_BANK = {
  id: 'bank-1',
  name: 'Demo Bank',
  environment: 'SANDBOX',
  status: 'ACTIVE',
  contactEmail: 'hello@demobank.test',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};

/**
 * A bank's administrator and its maker, as the platform's staff route serves them.
 *
 * <p><strong>BOTH ROLES ARE HERE ON PURPOSE.</strong> The platform's duty is to the
 * administrator, and the maker is in the same response — so a test can tell the difference
 * between "the page filters by role" and "the page filters because the server sent only
 * administrators".
 */
const THE_BANK_STAFF = [
  {
    id: 'user-admin',
    email: 'admin@demobank.test',
    status: 'ACTIVE',
    mustChangePassword: false,
    createdAt: '2026-12-01T10:00:00Z',
    lastLoginAt: '2026-12-02T09:00:00Z',
    roles: ['TENANT_ADMIN'],
    branchCode: null,
  },
  {
    id: 'user-maker',
    email: 'maker@demobank.test',
    status: 'ACTIVE',
    mustChangePassword: false,
    createdAt: '2026-12-01T10:00:00Z',
    lastLoginAt: '2026-12-02T09:00:00Z',
    roles: ['MAKER'],
    branchCode: 'BRANCH-001',
  },
];

/**
 * Renders the page.
 */
function renderPage(locale: 'en' | 'bn' = 'en') {
  return renderWithProviders(<PlatformTenantsPage />, { locale });
}

/**
 * Lets the bank list load.
 */
async function connect(): Promise<void> {
  await waitFor(() => {
    expect(globalThis.fetch).toHaveBeenCalled();
  });
}

describe('the platform tenants page', () => {
  beforeEach(() => {
    setStaffAccessToken('staff-jwt');

    // THE DEFAULT STUB ANSWERS THE DIRECTORY, AND THE STAFF ROUTE ONLY WHEN ASKED.
    //
    // The staff route is answered with a list carrying BOTH roles, so a test that only
    // ever saw administrators could not tell the page's own filter from the server's.
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/platform/tenants/') && String(url).includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([A_BANK]);
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    setStaffAccessToken(null);
  });

  it('lists every bank', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));
  });

  it('does NOT ask for any bank\'s staff until a bank is opened', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/platform/tenants/') && String(url).includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([A_BANK]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    // THE BREAK: the staff route being called on load. The directory lists every bank,
    // and asking each of them for its staff list the moment the page opened would be a
    // request per bank for a list the administrator did not ask for.
    const staffCalls = callsOf(fetchMock).filter(
      (call) => call.url.includes('/platform/tenants/') && call.url.includes('/staff'),
    );
    expect(staffCalls.length).toBe(0);
  });

  it('shows the administrators of a bank when it is opened', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Show administrators' }));

    // THE BREAK: the expansion not listing the administrator. Then the platform has
    // nowhere to find the people whose reset keys it is the platform's job to issue.
    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('admin@demobank.test'),
    );
  });

  it('shows ONLY the administrators, not the bank\'s makers and checkers', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Show administrators' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('admin@demobank.test'),
    );

    // THE BREAK: the maker being listed too. The platform tier's duty is to a bank's
    // administrator; the bank's makers and checkers are that bank's own business, and the
    // API refuses the platform administrator on them — so listing them would be offering
    // a look at people the platform does not look after.
    expect(document.body.textContent ?? '').not.toContain('maker@demobank.test');
  });

  it('offers a reset key for an active administrator', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Show administrators' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('admin@demobank.test'),
    );

    // THE BREAK: the button missing. Then a tenant administrator who has lost their
    // password has nobody at the platform to ask.
    expect(
      screen.getAllByRole('button', { name: 'Generate password reset key' }).length,
    ).toBeGreaterThan(0);
  });

  it('does NOT offer a reset key for a DEACTIVATED administrator', async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/platform/tenants/') && String(url).includes('/staff')) {
        return envelope([
          { ...THE_BANK_STAFF[0], status: 'DEACTIVATED' },
        ]);
      }
      return envelope([A_BANK]);
    }) as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Show administrators' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('admin@demobank.test'),
    );

    // A deactivated user cannot sign in, so a key that could restore their access would
    // be the opposite of what deactivation is for.
    expect(
      screen.queryByRole('button', { name: 'Generate password reset key' }),
    ).toBeNull();
  });

  it('issues the key against the tenant NAMED IN THE PATH', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/password-reset-keys')) {
        return envelope({
          userId: 'user-admin',
          email: 'admin@demobank.test',
          roles: ['TENANT_ADMIN'],
          key: 'the-platform-issued-key',
          expiresAt: '2026-12-14T12:30:00Z',
        });
      }
      if (target.includes('/platform/tenants/') && target.includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([A_BANK]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Show administrators' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('admin@demobank.test'),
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

    // THE TENANT IS IN THE PATH.
    //
    // The platform administrator manages every bank, so their routes name the tenant —
    // the opposite of the tenant tier's rule, and for the same reason. A key request
    // with no tenant in it could be aimed at any bank.
    expect(keyCall?.url).toContain(
      '/dashboard/v1/platform/tenants/bank-1/staff/user-admin/password-reset-keys',
    );
    expect(keyCall?.init?.method).toBe('POST');
  });

  it('shows the issued key in the modal', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/password-reset-keys')) {
        return envelope({
          userId: 'user-admin',
          email: 'admin@demobank.test',
          roles: ['TENANT_ADMIN'],
          key: 'the-platform-issued-key',
          expiresAt: '2026-12-14T12:30:00Z',
        });
      }
      if (target.includes('/platform/tenants/') && target.includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([A_BANK]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Show administrators' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('admin@demobank.test'),
    );

    expect(screen.queryByTestId('reset-key-value')).toBeNull();

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Generate password reset key' })[0] as HTMLElement,
    );

    // THE MODAL IS THE ONE AND ONLY MOMENT THE KEY IS READABLE. The platform stores
    // only its hash, so the key cannot be shown a second time.
    await waitFor(() => {
      expect(screen.getByTestId('reset-key-value')).toHaveTextContent(
        'the-platform-issued-key',
      );
    });
  });

  it('says the key could not be generated when the server refuses', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/password-reset-keys')) {
        return refusal(
          'auth.reset_key_not_permitted',
          'That person may not be given a reset key.',
        );
      }
      if (target.includes('/platform/tenants/') && target.includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([A_BANK]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Show administrators' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('admin@demobank.test'),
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

  it('says the administrators could not be loaded when the staff route fails', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/platform/tenants/') && target.includes('/staff')) {
        return refusal('not.found', 'That bank has no staff.');
      }
      return envelope([A_BANK]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Show administrators' }));

    await waitFor(() => {
      expect(
        screen.getByText("This bank's administrators could not be loaded."),
      ).toBeInTheDocument();
    });
  });

  it('says a bank with no administrator has none, rather than showing nothing', async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/platform/tenants/') && String(url).includes('/staff')) {
        return envelope([THE_BANK_STAFF[1]]);
      }
      return envelope([A_BANK]);
    }) as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Show administrators' }));

    await waitFor(() => {
      expect(
        screen.getByText('This bank has no administrator yet.'),
      ).toBeInTheDocument();
    });
  });

  it('says the same things in Bangla', async () => {
    renderPage('bn');
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'প্রশাসকদের দেখান' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('admin@demobank.test'),
    );

    expect(
      screen.getAllByRole('button', { name: 'পাসওয়ার্ড রিসেট কী তৈরি করুন' }).length,
    ).toBeGreaterThan(0);
  });
});
