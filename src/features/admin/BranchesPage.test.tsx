import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@/i18n';
import { BranchesPage } from './BranchesPage';

/**
 * THE ADMIN BRANCH CONSOLE'S TEST.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> Three things, and the second is the one
 * that bites.
 *
 * <ol>
 *   <li><strong>THE CONSOLE READS THE LIVE TABLE, NOT A PINNED CONFIG.</strong> The list
 *       comes from the server on every load, so a branch closed an hour ago is gone from
 *       the customer's list — and the console shows it as closed rather than hiding it.</li>
 *   <li><strong>A RENAME CANNOT RE-OPEN A CLOSED BRANCH.</strong> This is the trap. The
 *       save for an existing branch sends NO status, because a status field sent on a
 *       rename would set the branch back to ACTIVE — and a closed branch that takes
 *       customers again is a compliance problem, not a cosmetic one. The create sends
 *       {@code status: ACTIVE}, because a branch that does not exist yet has no status.</li>
 *   <li><strong>THE CODE IS LOCKED ON AN EXISTING BRANCH.</strong> The code is what every
 *       case carries, so changing it would orphan the cases that name it. The field is
 *       read-only once the branch exists.</li>
 * </ol>
 *
 * <p><strong>AND THE BRANCH-IN-USE REFUSAL IS SHOWN IN THE BANK'S OWN WORDS.</strong> The
 * server's message is English and this page is not — and the admin has to know the branch
 * cannot be closed because PEOPLE WORK THERE, not because something went wrong.
 */

/**
 * A branch, as the server would return it.
 */
function branch(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    code: 'BRANCH-001',
    name: 'ঢাকা প্রধান শাখা',
    nameEn: 'Dhaka Main',
    district: 'ঢাকা',
    status: 'ACTIVE',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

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
 * The stubbed fetch, typed so its recorded calls carry both arguments.
 */
type FetchStub = ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;

/**
 * Renders the console with a fresh query client.
 *
 * <p><strong>THE LOCALE IS A PARAMETER, BECAUSE THE PAGE IS BILINGUAL.</strong> The refusal
 * sentence is the bank's own words in whichever language the console is in — and a test
 * that only ever renders the English locale cannot prove that the Bangla sentence is
 * there at all, because the English locale's sentence is the English text.
 */
function renderPage(locale: 'en' | 'bn' = 'en') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <I18nProvider initialLocale={locale}>
      <QueryClientProvider client={queryClient}>
        <BranchesPage />
      </QueryClientProvider>
    </I18nProvider>,
  );
}

/**
 * The body of a recorded request.
 *
 * <p><strong>A MOCK'S RECORDED CALL IS AN ARRAY, NOT AN OBJECT.</strong> {@code vi.fn()}
 * records each call as {@code [url, init]}, so the init is at index 1. Reading
 * {@code call.init} returns undefined, the body parses as {@code {}}, and every
 * assertion about the body is vacuously true against an empty object — a test that
 * passes while proving nothing.
 *
 * @param call one entry of the mock's recorded calls
 * @returns the parsed request body
 */
function bodyOf(call: [string, RequestInit?] | undefined): Record<string, unknown> {
  return JSON.parse(String(call?.[1]?.body ?? '{}')) as Record<string, unknown>;
}

describe('the admin branch console', () => {
  let fetchStub: FetchStub;

  beforeEach(() => {
    fetchStub = vi.fn(async () => envelope([]));
    globalThis.fetch = fetchStub as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
  });

  it('lists the branches the server returned', async () => {
    fetchStub.mockImplementation(async () =>
      envelope([
        branch(),
        branch({ code: 'BRANCH-002', name: 'চট্টগ্রাম শাখা', status: 'INACTIVE' }),
      ]),
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('BRANCH-001')).toBeTruthy();
    });
    expect(screen.getByText('ঢাকা প্রধান শাখা')).toBeTruthy();
    expect(screen.getByText('BRANCH-002')).toBeTruthy();
  });

  it('shows a closed branch as closed rather than hiding it', async () => {
    fetchStub.mockImplementation(async () =>
      envelope([branch({ code: 'BRANCH-002', name: 'চট্টগ্রাম শাখা', status: 'INACTIVE' })]),
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('BRANCH-002')).toBeTruthy();
    });
    // The badge says closed...
    expect(screen.getByText('Closed')).toBeTruthy();
    // ...and the row offers a re-open rather than a close.
    expect(screen.getByRole('button', { name: 'Re-open' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('BREAK: a rename sends NO status, so it cannot re-open a closed branch', async () => {
    fetchStub.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'GET') {
        return envelope([branch({ code: 'BRANCH-002', status: 'INACTIVE' })]);
      }
      return envelope(branch({ code: 'BRANCH-002', status: 'INACTIVE' }));
    });

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('BRANCH-002')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const nameField = await screen.findByLabelText('Name');
    await user.clear(nameField);
    await user.type(nameField, 'নতুন নাম');
    await user.click(screen.getByRole('button', { name: 'Save the branch' }));

    await waitFor(() => {
      const put = fetchStub.mock.calls.find((call) => call[1]?.method === 'PUT');
      expect(put).toBeTruthy();
    });

    const put = fetchStub.mock.calls.find((call) => call[1]?.method === 'PUT');
    const body = bodyOf(put);

    // THE LOAD-BEARING ASSERTION. If the page sent `status: 'ACTIVE'` here, then
    // renaming a closed branch would silently RE-OPEN it — and the branch would start
    // taking customers again without anyone deciding that.
    expect(body.status).toBeUndefined();
    expect(body.name).toBe('নতুন নাম');
  });

  it('BREAK: a create DOES send a status, because a branch that does not exist has none', async () => {
    fetchStub.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'GET') {
        return envelope([]);
      }
      return envelope(branch({ code: 'BRANCH-009' }));
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Add a branch' }));

    await user.type(await screen.findByLabelText('Branch code'), 'branch-009');
    await user.type(screen.getByLabelText('Name'), 'নতুন শাখা');
    await user.click(screen.getByRole('button', { name: 'Save the branch' }));

    await waitFor(() => {
      const put = fetchStub.mock.calls.find((call) => call[1]?.method === 'PUT');
      expect(put).toBeTruthy();
    });

    const put = fetchStub.mock.calls.find((call) => call[1]?.method === 'PUT');
    expect(bodyOf(put).status).toBe('ACTIVE');
  });

  it('BREAK: the code is read-only once the branch exists', async () => {
    fetchStub.mockImplementation(async () => envelope([branch()]));

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('BRANCH-001')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Edit' }));

    const codeField = (await screen.findByLabelText('Branch code')) as HTMLInputElement;
    expect(codeField.readOnly).toBe(true);
    // AND THE PAGE SAYS WHY. A locked field with no explanation looks like a bug.
    expect(screen.getByText(/the applications already filed under it are named by it/)).toBeTruthy();
  });

  it('BREAK: the branch-in-use refusal is shown in the bank\'s own words', async () => {
    fetchStub.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'GET') {
        return envelope([branch()]);
      }
      return refusal('client.branch_in_use', 'the branch has staff assigned to it');
    });

    const user = userEvent.setup();
    // THE BANGLA LOCALE. In English the refusal sentence and the server's English
    // message could look alike by accident; only the Bangla locale proves the page
    // translated the CODE rather than echoing the server's message.
    renderPage('bn');

    await waitFor(() => {
      expect(screen.getByText('BRANCH-001')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'বন্ধ করুন' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });

    const alert = screen.getByRole('alert');
    // The server's English sentence is NOT what the admin is shown.
    expect(within(alert).queryByText(/staff assigned to it/)).toBeNull();
    // THE BANK'S OWN SENTENCE IS.
    expect(within(alert).getByText(/কর্মী নিয়োজিত/)).toBeTruthy();
  });

  it('BREAK: the list is re-read from the server after a close, not patched locally', async () => {
    let closed = false;
    fetchStub.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url).endsWith('/close')) {
        closed = true;
        return envelope(branch({ status: 'INACTIVE' }));
      }
      if (init?.method === 'GET') {
        return envelope([branch({ status: closed ? 'INACTIVE' : 'ACTIVE' })]);
      }
      return envelope(branch());
    });

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('BRANCH-001')).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Re-open' })).toBeTruthy();
    });

    // AND THE SERVER WAS ASKED AGAIN. A console that patched the row itself could show
    // a state the server never agreed to.
    const gets = fetchStub.mock.calls.filter((call) => call[1]?.method === 'GET');
    expect(gets.length).toBeGreaterThanOrEqual(2);
  });

  it('BREAK: a load failure is shown with a retry, and the retry re-asks the server', async () => {
    let attempts = 0;
    fetchStub.mockImplementation(async () => {
      attempts += 1;
      if (attempts === 1) {
        return refusal('client.unexpected', 'the branches could not be read', 500);
      }
      return envelope([branch()]);
    });

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('The branches could not be loaded.')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByText('BRANCH-001')).toBeTruthy();
    });
  });

  it('BREAK: a bank with no branches says so, rather than showing an empty table', async () => {
    fetchStub.mockImplementation(async () => envelope([]));

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('This bank has no branches yet.')).toBeTruthy();
    });
  });

  it('BREAK: the code is sent upper-cased, so the customer sees one spelling', async () => {
    fetchStub.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'GET') {
        return envelope([]);
      }
      return envelope(branch({ code: 'BRANCH-009' }));
    });

    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Add a branch' }));

    const codeField = (await screen.findByLabelText('Branch code')) as HTMLInputElement;
    await user.type(codeField, 'branch-009');

    // EVERY CHARACTER IS KEPT. This is the assertion that matters: a field that
    // upper-cases on every keystroke resets the caret to the start on each character,
    // so the admin ends up with a single letter and a code that names nothing.
    expect(codeField.value).toBe('branch-009');

    await user.type(screen.getByLabelText('Name'), 'নতুন শাখা');
    await user.click(screen.getByRole('button', { name: 'Save the branch' }));

    await waitFor(() => {
      const put = fetchStub.mock.calls.find((call) => call[1]?.method === 'PUT');
      expect(put).toBeTruthy();
    });

    const put = fetchStub.mock.calls.find((call) => call[1]?.method === 'PUT');
    // THE CODE IS UPPER-CASED IN THE URL, WHICH IS WHERE THE SERVER READS IT.
    expect(String(put?.[0])).toContain('/BRANCH-009');
  });

  it('BREAK: the closed-branch notice explains what closing did', async () => {
    let closed = false;
    fetchStub.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && String(url).endsWith('/close')) {
        closed = true;
        return envelope(branch({ status: 'INACTIVE' }));
      }
      if (init?.method === 'GET') {
        return envelope([branch({ status: closed ? 'INACTIVE' : 'ACTIVE' })]);
      }
      return envelope(branch());
    });

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('BRANCH-001')).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => {
      const status = screen.getByRole('status');
      expect(within(status).getByText('The branch was closed')).toBeTruthy();
    });

    // AND IT SAYS THAT THE BRANCH IS KEPT. A console that implied a close was a delete
    // would be telling the admin something untrue — the applications already filed
    // under the branch still name it.
    const status = screen.getByRole('status');
    expect(within(status).getByText(/the branch itself is kept/i)).toBeTruthy();
  });
});
