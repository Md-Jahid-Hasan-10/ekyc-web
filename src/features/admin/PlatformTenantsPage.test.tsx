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
  isPlatform: false,
};

/**
 * THE PLATFORM TENANT, as the directory route serves it.
 *
 * <p><strong>IT IS MARKED, NOT NAMED.</strong> The server marks the platform tenant with a
 * real column, and the marker travels with the row. A test that called it "eKYC Platform"
 * and relied on the name would be testing the label, not the fact — and a bank that
 * happened to be named that way would be erased by the same mistake.
 */
const THE_PLATFORM = {
  id: 'platform-1',
  name: 'eKYC Platform',
  environment: 'SANDBOX',
  status: 'ACTIVE',
  contactEmail: 'platform@ekyc.test',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  isPlatform: true,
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

/*
 * THE BANK'S STANDING.
 *
 * <p><strong>EVERY TEST HERE NAMES THE BREAK IT GUARDS.</strong> The break is in the
 * comment where it happens, and it says what the page would do without the mechanism.
 */
describe("the platform tenants page's bank standing", () => {
  beforeEach(() => {
    setStaffAccessToken('staff-jwt');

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

  it('shows an ACTIVE bank as "Active", and never prints the raw enum', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    expect(screen.getByText('Active')).toBeInTheDocument();

    // THE BREAK: the badge printing the enum. The database says SUSPENDED; a bank
    // administrator reads "Deactivated". An implementation detail on the screen is a
    // detail the reader has to translate before they can act on it.
    expect(document.body.textContent ?? '').not.toContain('SUSPENDED');
  });

  it('shows a DEACTIVATED bank as "Deactivated"', async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/platform/tenants/') && String(url).includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([{ ...A_BANK, status: 'SUSPENDED' }]);
    }) as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    expect(screen.getByText('Deactivated')).toBeInTheDocument();

    // THE BREAK: the raw enum reaching the screen.
    expect(document.body.textContent ?? '').not.toContain('SUSPENDED');
  });

  it('shows the badge in Bangla too', async () => {
    renderPage('bn');
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    expect(screen.getByText('সক্রিয়')).toBeInTheDocument();
  });

  it('offers DEACTIVATE for an active bank, and ACTIVATE for a deactivated one', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeInTheDocument();

    // THE BREAK: the button naming the STATE rather than the ACT. A button that says
    // "Active" next to an active bank means the administrator has to work out which way
    // it goes.
    expect(screen.queryByRole('button', { name: 'Activate' })).toBeNull();
  });

  it('offers ACTIVATE for a deactivated bank', async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/platform/tenants/') && String(url).includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([{ ...A_BANK, status: 'SUSPENDED' }]);
    }) as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    expect(screen.getByRole('button', { name: 'Activate' })).toBeInTheDocument();

    // THE BREAK: the deactivate button offered for a bank that is already out of
    // service. It would be a second way to do nothing.
    expect(screen.queryByRole('button', { name: 'Deactivate' })).toBeNull();
  });

  it('does NOT act until the dialog is confirmed', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));

    // THE BREAK: the button acting without a confirmation. Taking a bank out of service
    // is the one thing on this page that cannot be undone by clicking again — well, it
    // CAN be, but only by a second deliberate act, and the first one must be deliberate.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Deactivate bank' })).toBeInTheDocument(),
    );

    const standingCalls = callsOf(fetchMock).filter(
      (call) => call.url.includes('/deactivate') || call.url.includes('/activate'),
    );
    expect(standingCalls.length).toBe(0);
  });

  it('cancels without acting', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Deactivate bank' })).toBeNull(),
    );

    const standingCalls = callsOf(fetchMock).filter(
      (call) => call.url.includes('/deactivate') || call.url.includes('/activate'),
    );
    expect(standingCalls.length).toBe(0);
  });

  it('confirms a DEACTIVATION against the tenant named in the path', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/deactivate')) {
        return envelope({ ...A_BANK, status: 'SUSPENDED' });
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

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Deactivate bank' })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate bank' }));

    await waitFor(() => {
      const standingCalls = callsOf(fetchMock).filter((call) =>
        call.url.includes('/deactivate'),
      );
      expect(standingCalls.length).toBe(1);
    });

    const standingCall = callsOf(fetchMock).find((call) => call.url.includes('/deactivate'));

    // THE TENANT IS IN THE PATH. Naming a tenant is the platform tier's job.
    expect(standingCall?.url).toContain('/dashboard/v1/platform/tenants/bank-1/deactivate');
    expect(standingCall?.init?.method).toBe('POST');
  });

  it('confirms an ACTIVATION against the tenant named in the path', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/activate')) {
        return envelope({ ...A_BANK, status: 'ACTIVE' });
      }
      if (target.includes('/platform/tenants/') && target.includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([{ ...A_BANK, status: 'SUSPENDED' }]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Activate' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Activate bank' })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Activate bank' }));

    await waitFor(() => {
      const standingCalls = callsOf(fetchMock).filter((call) => call.url.includes('/activate'));
      expect(standingCalls.length).toBe(1);
    });

    const standingCall = callsOf(fetchMock).find((call) => call.url.includes('/activate'));

    expect(standingCall?.url).toContain('/dashboard/v1/platform/tenants/bank-1/activate');
    expect(standingCall?.init?.method).toBe('POST');
  });

  it('re-reads the list from the server after a change', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/deactivate')) {
        return envelope({ ...A_BANK, status: 'SUSPENDED' });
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

    const directoryCallsBefore = callsOf(fetchMock).filter((call) =>
      call.url.includes('/dashboard/v1/platform/tenants'),
    ).length;

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Deactivate bank' })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate bank' }));

    // THE BREAK: the list being patched locally. The server's answer is the one that
    // matters, and a locally-patched list is a list that can disagree with the database.
    await waitFor(() => {
      const directoryCallsAfter = callsOf(fetchMock).filter((call) =>
        call.url.includes('/dashboard/v1/platform/tenants'),
      ).length;
      expect(directoryCallsAfter).toBeGreaterThan(directoryCallsBefore);
    });
  });

  it('says the bank could not be changed, and KEEPS the dialog open', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/deactivate')) {
        return refusal('client.tenant_not_active', 'That bank is not active.');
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

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Deactivate bank' })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate bank' }));

    await waitFor(() => {
      expect(
        screen.getByText("The bank's standing could not be changed."),
      ).toBeInTheDocument();
    });

    // THE BREAK: the dialog closing on a refusal. A refusal that closed the dialog would
    // throw away the context of what went wrong, and the administrator would have to
    // start again from the directory.
    expect(screen.getByRole('button', { name: 'Deactivate bank' })).toBeInTheDocument();
  });

  it('disables the confirm button while the change is in flight', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/deactivate')) {
        await gate;
        return envelope({ ...A_BANK, status: 'SUSPENDED' });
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

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Deactivate bank' })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate bank' }));

    // THE BREAK: the button staying clickable. A second click would send a second
    // request while the first is still in flight.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Please wait...' })).toBeDisabled(),
    );

    release?.();
  });

  it('names the bank in the success notice', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/deactivate')) {
        return envelope({ ...A_BANK, status: 'SUSPENDED' });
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

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Deactivate bank' })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate bank' }));

    // THE BREAK: the notice not naming the bank. "The bank was deactivated" says that
    // something happened and not to what — and the administrator is about to go and tell
    // somebody which bank it was.
    await waitFor(() => {
      expect(screen.getByText('Bank deactivated')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Demo Bank cannot start new customer verifications/),
    ).toBeInTheDocument();
  });

  it('says the standing in Bangla too', async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/platform/tenants/') && String(url).includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([{ ...A_BANK, status: 'SUSPENDED' }]);
    }) as unknown as typeof fetch;

    renderPage('bn');
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    expect(screen.getByText('নিষ্ক্রিয়')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'সক্রিয় করুন' })).toBeInTheDocument();
  });
});

/*
 * THE ERASURE.
 *
 * <p><strong>THE PAGE'S ONE IRREVERSIBLE ACTION.</strong> Deactivation preserves everything
 * and is undone by pressing "Activate" again. Erasure is undone by nothing. So the tests
 * here are about the two things that separate it from every other action on the page: the
 * administrator has to TYPE the bank's name, and the server refuses anything else.
 *
 * <p><strong>EVERY TEST HERE NAMES THE BREAK IT GUARDS.</strong> The break is in the
 * comment where it happens, and it says what the page would do without the mechanism.
 */
describe("the platform tenants page's erasure", () => {
  beforeEach(() => {
    setStaffAccessToken('staff-jwt');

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

  it('offers a Delete action on an ordinary bank', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    // THE BREAK: the button missing. Then the platform administrator has no way to
    // erase a bank that was onboarded by mistake.
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('offers Delete as a SEPARATE action from Activate and Deactivate', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    // THE BREAK: the three actions collapsed into one button that changes meaning. Then
    // the administrator has to work out which way the button goes before clicking it,
    // and a bank that is already out of service offers an action that does nothing.
    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('does NOT offer Delete for the PLATFORM TENANT', async () => {
    globalThis.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/platform/tenants/') && String(url).includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([THE_PLATFORM, A_BANK]);
    }) as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('eKYC Platform'));

    // THE BREAK: the button offered for the platform tenant. The server refuses to
    // erase it — it holds the platform administrator's own account — and offering a
    // button that is known to fail teaches administrators that this page's buttons do
    // not always work.
    //
    // The bank in the same list STILL gets one. The button is withheld from the
    // platform tenant, not from the page.
    const deleteButtons = screen.getAllByRole('button', { name: 'Delete' });
    expect(deleteButtons.length).toBe(1);

    // AND THE PLATFORM TENANT'S OWN ROW IS STILL THERE, WHOLE.
    const platformRow = screen.getByText('eKYC Platform').closest('tr');
    expect(platformRow?.textContent ?? '').not.toContain('Delete');
  });

  it('warns that the operation is permanent and irreversible', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(
        screen.getByText('This operation is permanent and irreversible.'),
      ).toBeInTheDocument(),
    );

    // THE BREAK: the warning missing, or shortened to the point where it says nothing.
    // "Delete" is a word people click without reading; the sentence below is the one
    // that tells them what is actually about to stop existing.
    expect(
      screen.getByText(/permanently remove all associated users, End User information/),
    ).toBeInTheDocument();
  });

  it('does NOT act until the name is typed correctly', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument(),
    );

    // THE BREAK: the button acting without the name. A confirmation button is clicked
    // without being read; typing a name is not.
    const deleteCalls = callsOf(fetchMock).filter((call) => call.url.includes('/delete'));
    expect(deleteCalls.length).toBe(0);

    // AND THE CONFIRM BUTTON IS DISABLED.
    expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeDisabled();
  });

  it('keeps the confirm button disabled when the typed name is wrong', async () => {
    renderPage();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText('Type the bank’s exact name to confirm:'), {
      target: { value: 'demo bank' },
    });

    // THE BREAK: the comparison being case-insensitive, or trimmed of more than the
    // whitespace. The server's comparison is exact and case-sensitive, so a console
    // that accepted "demo bank" would let the administrator through the gate and then
    // be refused by the server — with the bank still standing and no explanation on
    // screen of which rule was broken.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeDisabled(),
    );
    expect(
      screen.getByText('The name does not match. Type it exactly as it appears above.'),
    ).toBeInTheDocument();
  });

  it('cancels without acting', async () => {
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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Delete permanently' })).toBeNull(),
    );

    const deleteCalls = callsOf(fetchMock).filter((call) => call.url.includes('/delete'));
    expect(deleteCalls.length).toBe(0);
  });

  it('confirms against the tenant named in the path, carrying the typed name', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/delete')) {
        return envelope({ clientId: 'bank-1', name: 'Demo Bank' });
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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText('Type the bank’s exact name to confirm:'), {
      target: { value: 'Demo Bank' },
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));

    await waitFor(() => {
      const deleteCalls = callsOf(fetchMock).filter((call) => call.url.includes('/delete'));
      expect(deleteCalls.length).toBe(1);
    });

    const deleteCall = callsOf(fetchMock).find((call) => call.url.includes('/delete'));

    // THE TENANT IS IN THE PATH. Naming a tenant is the platform tier's job.
    expect(deleteCall?.url).toContain('/dashboard/v1/platform/tenants/bank-1/delete');
    expect(deleteCall?.init?.method).toBe('POST');

    // AND THE TYPED NAME GOES WITH IT.
    //
    // The server enforces the name, so a request without it is refused and the bank
    // survives. Sending the name is the whole point of the typed field.
    expect(String(deleteCall?.init?.body ?? '')).toContain('Demo Bank');
  });

  it('re-reads the list from the server after the erasure', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/delete')) {
        return envelope({ clientId: 'bank-1', name: 'Demo Bank' });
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

    const directoryCallsBefore = callsOf(fetchMock).filter((call) =>
      call.url.includes('/dashboard/v1/platform/tenants'),
    ).length;

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText('Type the bank’s exact name to confirm:'), {
      target: { value: 'Demo Bank' },
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));

    // THE BREAK: the row being removed locally. The server's answer is the one that
    // matters, and a locally-patched list is a list that can disagree with the
    // database — and here the row is gone for good, so the server must be the one to
    // say so.
    await waitFor(() => {
      const directoryCallsAfter = callsOf(fetchMock).filter((call) =>
        call.url.includes('/dashboard/v1/platform/tenants'),
      ).length;
      expect(directoryCallsAfter).toBeGreaterThan(directoryCallsBefore);
    });
  });

  it('says the bank could not be deleted, and KEEPS the dialog open', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/delete')) {
        return refusal('client.tenant_name_mismatch', 'The name does not match.');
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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText('Type the bank’s exact name to confirm:'), {
      target: { value: 'Demo Bank' },
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));

    await waitFor(() => {
      expect(screen.getByText('The bank could not be deleted.')).toBeInTheDocument();
    });

    // THE BREAK: the dialog closing on a refusal. A refusal that closed the dialog would
    // throw away the context of what went wrong, and the administrator would have to
    // start again from the directory.
    expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument();
  });

  it('disables the confirm button while the erasure is in flight', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/delete')) {
        await gate;
        return envelope({ clientId: 'bank-1', name: 'Demo Bank' });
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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText('Type the bank’s exact name to confirm:'), {
      target: { value: 'Demo Bank' },
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));

    // THE BREAK: the button staying clickable. A second click would send a second
    // erasure request while the first is still in flight — and an erasure is not
    // something to be sent twice.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Please wait...' })).toBeDisabled(),
    );

    release?.();
  });

  it('names the bank in the success notice', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/delete')) {
        return envelope({ clientId: 'bank-1', name: 'Demo Bank' });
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

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText('Type the bank’s exact name to confirm:'), {
      target: { value: 'Demo Bank' },
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete permanently' })).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));

    // THE BREAK: the notice not naming the bank. The bank is gone, so its name is all
    // that is left of it — and the administrator is about to go and tell somebody which
    // bank it was.
    await waitFor(() => {
      expect(screen.getByText('Bank deleted')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Demo Bank and everything it owned has been permanently deleted/),
    ).toBeInTheDocument();
  });

  it('says the erasure in Bangla too', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/delete')) {
        return envelope({ clientId: 'bank-1', name: 'Demo Bank' });
      }
      if (target.includes('/platform/tenants/') && target.includes('/staff')) {
        return envelope(THE_BANK_STAFF);
      }
      return envelope([A_BANK]);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage('bn');
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('Demo Bank'));

    expect(screen.getByRole('button', { name: 'মুছে ফেলুন' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'মুছে ফেলুন' }));

    await waitFor(() =>
      expect(
        screen.getByText('এই কাজটি স্থায়ী এবং অপরিবর্তনীয়।'),
      ).toBeInTheDocument(),
    );

    // AND THE CONFIRM BUTTON IS TRANSLATED TOO, so the administrator is not asked to
    // read the danger in one language and the action in another.
    expect(screen.getByRole('button', { name: 'স্থায়ীভাবে মুছে ফেলুন' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('নিশ্চিত করতে ব্যাংকের নামটি হুবহু লিখুন:'), {
      target: { value: 'Demo Bank' },
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'স্থায়ীভাবে মুছে ফেলুন' })).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'স্থায়ীভাবে মুছে ফেলুন' }));

    await waitFor(() => {
      expect(screen.getByText('ব্যাংক মুছে ফেলা হয়েছে')).toBeInTheDocument();
    });
  });
});
