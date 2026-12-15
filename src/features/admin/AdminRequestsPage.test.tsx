import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@/i18n';
import { AdminRequestsPage } from './AdminRequestsPage';

/**
 * THE ADMIN MONITORING CONSOLE'S TEST.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> Four things, and the first is the one
 * the whole page exists for.
 *
 * <ol>
 *   <li><strong>THE PAGE CANNOT DECIDE.</strong> There is no approve button and no
 *       reject button anywhere on it — not for a pending case, not for any case. The
 *       server refuses an administrator's decision with a 403, and a page that offered
 *       the button would offer an action the reader does not have.</li>
 *   <li><strong>IT READS THE SAME ROUTE THE REVIEWER USES, AND IT COVERS THE DECIDED
 *       CASES TOO.</strong> The monitoring list is the two open queues AND the accepted
 *       and rejected ones, because an administrator watching a bank's work wants the
 *       history as well as the queue.</li>
 *   <li><strong>AN UNFILTERED LIST IS FOUR REQUESTS.</strong> The list route takes one
 *       status at a time, so "everything" is four calls merged — and the merged page is
 *       de-duplicated on the record id.</li>
 *   <li><strong>THE FILTERS ARE THE SERVER'S.</strong> A status filter asks for one
 *       status, and a branch filter narrows the query; neither filters the page in the
 *       browser, because a client-side filter can only filter what was fetched.</li>
 * </ol>
 *
 * <p><strong>AND THE DETAIL IS READ FROM THE SINGLE-RECORD ROUTE.</strong> The list route
 * carries an empty trail, and the trail is the point of opening a request — an
 * administrator wants to know WHICH maker and WHICH checker acted.
 */

/**
 * A record, as the server would return it.
 */
function record(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    recordId: 'session-1',
    sessionId: 'session-1',
    applicationId: 'app-1',
    customerReference: 'CUST-001',
    status: 'PENDING_MAKER',
    verdict: null,
    decisionSource: null,
    riskGrade: null,
    riskScore: null,
    branchCode: 'BRANCH-001',
    branchName: 'গ্রীল্যান্ড ব্রাঞ্চ',
    branchDistrict: 'ঢাকা',
    branchThana: 'পল্টন',
    completedSteps: ['PHONE_OTP'],
    failedAtStep: null,
    phoneMasked: '+8801******789',
    customerEmailMasked: 'c***@example.com',
    questionnaireAnswers: null,
    nidResult: null,
    customerInformation: null,
    accountType: null,
    accountInformation: null,
    nomineeInformation: null,
    serviceEnrollment: null,
    decision: null,
    trail: [],
    submittedAt: '2026-12-01T10:00:00Z',
    decidedAt: null,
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
 * The stubbed fetch, typed so its recorded calls carry both arguments.
 */
type FetchStub = ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;

/**
 * A stub that answers the three routes the page reads.
 *
 * <p><strong>THE ROUTES HAVE DIFFERENT SHAPES, AND THE STUB MUST KNOW.</strong> The
 * list route answers with a PAGE; the single-record route answers with a RECORD; the
 * branches route answers with an ARRAY. A stub that answers them all with the same thing
 * makes the page read a page as a record — and a test that manufactures that is testing
 * a shape the server never sends.
 *
 * @param records the page of records the LIST route answers with
 * @param branches the branches the branches route answers with
 * @param oneRecord the record the SINGLE-RECORD route answers with
 * @returns the implementation
 */
function stubRoutes(
  records: unknown,
  branches: unknown = [],
  oneRecord: unknown = null,
): (url: string, init?: RequestInit) => Promise<Response> {
  return async (url: string) => {
    const path = String(url);
    if (path.includes('/client/branches')) {
      return envelope(branches);
    }
    if (path.includes('/reviews/records/')) {
      return envelope(oneRecord);
    }
    return envelope(records);
  };
}

/**
 * Renders the console with a fresh query client.
 */
function renderPage(locale: 'en' | 'bn' = 'en') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <I18nProvider initialLocale={locale}>
      <QueryClientProvider client={queryClient}>
        <AdminRequestsPage />
      </QueryClientProvider>
    </I18nProvider>,
  );
}

/**
 * The status parameter of a recorded call.
 *
 * @param call one entry of the mock's recorded calls
 * @returns the status asked for, or null
 */
function statusOf(call: [string, RequestInit?] | undefined): string | null {
  const url = String(call?.[0] ?? '');
  const match = /[?&]status=([^&]+)/.exec(url);
  if (match === null || match[1] === undefined) {
    return null;
  }
  return decodeURIComponent(match[1]);
}

describe('the admin monitoring console', () => {
  let fetchStub: FetchStub;

  beforeEach(() => {
    fetchStub = vi.fn(
      stubRoutes({ records: [], page: { page: 0, size: 25, total: 0 } }),
    );
    globalThis.fetch = fetchStub as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
  });

  it('BREAK: carries NO approve and NO reject button — the administrator may not decide', async () => {
    fetchStub.mockImplementation(
      stubRoutes(
        {
          records: [record({ status: 'PENDING_MAKER' })],
          page: { page: 0, size: 25, total: 1 },
        },
        [],
        record({ status: 'PENDING_MAKER' }),
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('CUST-001')).toBeTruthy();
    });

    // Open the request so the detail panel is on screen too — the buttons must be
    // absent in BOTH places, not merely absent from the list.
    await user.click(screen.getByText('CUST-001'));

    await waitFor(() => {
      expect(screen.getByText('The request')).toBeTruthy();
    });

    // THE ASSERTIONS ARE BY TEXT, NOT BY ROLE. A disabled button is out of the
    // accessibility tree, so a `queryByRole` for one would return null whether the
    // button was there or not — and the assertion would pass for the wrong reason.
    expect(screen.queryByText('Approve')).toBeNull();
    expect(screen.queryByText('Reject')).toBeNull();
    // AND NO REASON-CODE SELECT — the control only exists to make a decision.
    expect(screen.queryByLabelText('Reason code')).toBeNull();
    expect(screen.queryByLabelText('Comment')).toBeNull();
  });

  it('BREAK: an unfiltered list asks for ALL FOUR statuses, and the two open queues plus the decided ones', async () => {
    fetchStub.mockImplementation(
      stubRoutes({ records: [], page: { page: 0, size: 25, total: 0 } }),
    );

    renderPage();

    await waitFor(() => {
      expect(fetchStub.mock.calls.length).toBeGreaterThanOrEqual(4);
    });

    const statuses = fetchStub.mock.calls.map((call) => statusOf(call));

    // THE FOUR MONITORED STATUSES, AND NOT THE CUSTOMER'S JOURNEY STATES. A
    // monitoring console about the review workflow that listed a customer's
    // half-finished forms would be answering a different question.
    expect(statuses).toContain('PENDING_MAKER');
    expect(statuses).toContain('PENDING_CHECKER');
    expect(statuses).toContain('ACCEPTED');
    expect(statuses).toContain('REJECTED');
    expect(statuses).not.toContain('IN_PROGRESS');
    expect(statuses).not.toContain('FAILED');
    expect(statuses).not.toContain('ABANDONED');
  });

  it('BREAK: a status filter asks for THAT status alone', async () => {
    fetchStub.mockImplementation(
      stubRoutes({ records: [], page: { page: 0, size: 25, total: 0 } }),
    );

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(fetchStub.mock.calls.length).toBeGreaterThanOrEqual(4);
    });

    fetchStub.mockClear();

    await user.selectOptions(await screen.findByLabelText('Status'), 'ACCEPTED');

    await waitFor(() => {
      expect(fetchStub.mock.calls.length).toBeGreaterThanOrEqual(1);
    });

    const statuses = fetchStub.mock.calls.map((call) => statusOf(call));
    expect(statuses).toEqual(['ACCEPTED']);
  });

  it('BREAK: the branch filter is sent to the SERVER, not applied to the page', async () => {
    fetchStub.mockImplementation(
      stubRoutes(
        {
          records: [record({ branchCode: 'BRANCH-001' })],
          page: { page: 0, size: 25, total: 1 },
        },
        [
          {
            code: 'BRANCH-002',
            name: 'চট্টগ্রাম শাখা',
            nameEn: 'Chattogram',
            district: 'চট্টগ্রাম',
            status: 'ACTIVE',
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:00:00Z',
          },
        ],
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('CUST-001')).toBeTruthy();
    });

    fetchStub.mockClear();

    await user.selectOptions(await screen.findByLabelText('Branch'), 'BRANCH-002');

    await waitFor(() => {
      expect(fetchStub.mock.calls.length).toBeGreaterThanOrEqual(1);
    });

    // EVERY call carries the branch. A filter applied in the browser would send
    // nothing and filter the fetched page — and a page is a page of a larger set, so
    // that would silently show fewer records than the bank has.
    const recordCalls = fetchStub.mock.calls.filter((call) =>
      String(call[0]).includes('/reviews/records'),
    );
    expect(recordCalls.length).toBeGreaterThanOrEqual(1);
    for (const call of recordCalls) {
      expect(String(call[0])).toContain('branchCode=BRANCH-002');
    }
  });

  it('BREAK: the merge de-duplicates on the record id', async () => {
    // The SAME record under two statuses — which happens when a case changes state
    // between two of the parallel requests.
    fetchStub.mockImplementation(
      stubRoutes({
        records: [record({ recordId: 'session-1' })],
        page: { page: 0, size: 25, total: 1 },
      }),
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getAllByText('CUST-001')).toHaveLength(1);
    });
  });

  it('BREAK: opening a request reads its decision trail from the single-record route', async () => {
    fetchStub.mockImplementation(
      stubRoutes(
        {
          records: [record({ status: 'ACCEPTED' })],
          page: { page: 0, size: 25, total: 1 },
        },
        [],
        record({
          decision: {
            reviewers: [
              {
                role: 'MAKER',
                action: 'APPROVE',
                userId: 'maker-1',
                reasonCode: null,
                decidedAt: '2026-12-02T09:00:00Z',
              },
              {
                role: 'CHECKER',
                action: 'APPROVE',
                userId: 'checker-1',
                reasonCode: null,
                decidedAt: '2026-12-02T11:00:00Z',
              },
            ],
            reasonCodes: [],
          },
          trail: [
            {
              eventId: 'e1',
              sequenceNumber: 1,
              eventType: 'review.recorded',
              action: 'APPROVE',
              actorType: 'USER',
              actorId: 'maker-1',
              occurredAt: '2026-12-02T09:00:00Z',
            },
          ],
        }),
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('CUST-001')).toBeTruthy();
    });

    await user.click(screen.getByText('CUST-001'));

    await waitFor(() => {
      expect(screen.getByText('MAKER')).toBeTruthy();
    });

    // WHO ACTED. This is the "identify relevant Maker/Checker information" the
    // requirement asks for.
    expect(screen.getByText('CHECKER')).toBeTruthy();
    // AND THE TRAIL.
    expect(screen.getByText(/review\.recorded/)).toBeTruthy();
  });

  it('BREAK: the page says in plain words that the administrator may not decide', async () => {
    fetchStub.mockImplementation(
      stubRoutes(
        {
          records: [record()],
          page: { page: 0, size: 25, total: 1 },
        },
        [],
        record(),
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('CUST-001')).toBeTruthy();
    });

    await user.click(screen.getByText('CUST-001'));

    await waitFor(() => {
      expect(screen.getByText(/may not approve or reject/i)).toBeTruthy();
    });
  });

  it('BREAK: an empty result says so, rather than showing an empty table', async () => {
    fetchStub.mockImplementation(
      stubRoutes({ records: [], page: { page: 0, size: 25, total: 0 } }),
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('No request matches these filters.')).toBeTruthy();
    });
  });

  it('BREAK: the Bangla locale carries the same read-only note', async () => {
    fetchStub.mockImplementation(
      stubRoutes(
        {
          records: [record()],
          page: { page: 0, size: 25, total: 1 },
        },
        [],
        record(),
      ),
    );

    const user = userEvent.setup();
    renderPage('bn');

    await waitFor(() => {
      expect(screen.getByText('CUST-001')).toBeTruthy();
    });

    await user.click(screen.getByText('CUST-001'));

    await waitFor(() => {
      expect(screen.getByText(/অনুমোদন বা প্রত্যাখ্যান করতে পারেন না/)).toBeTruthy();
    });
  });

  it('BREAK: a load failure is shown with a retry', async () => {
    let attempts = 0;
    fetchStub.mockImplementation(async (url: string) => {
      // THE BRANCHES ROUTE ALWAYS SUCCEEDS, SO THE RECORDS ROUTE IS THE ONE THAT
      // FAILS — otherwise the branches query would fail too and the test would pass
      // for the wrong reason.
      if (String(url).includes('/client/branches')) {
        return envelope([]);
      }
      attempts += 1;
      if (attempts === 1) {
        return {
          ok: false,
          status: 500,
          headers: { get: () => null },
          json: () =>
            Promise.resolve({
              data: null,
              error: { code: 'record.unexpected', message: 'the records could not be read' },
              requestId: 'req-9',
            }) as unknown as never,
        } as unknown as Response;
      }
      return envelope({
        records: [record()],
        page: { page: 0, size: 25, total: 1 },
      });
    });

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getAllByText('The requests could not be loaded.').length).toBeGreaterThan(0);
    });

    const retry = screen.getAllByRole('button', { name: 'Try again' })[0];
    expect(retry).toBeTruthy();
    await user.click(retry as HTMLElement);

    await waitFor(() => {
      expect(screen.getByText('CUST-001')).toBeTruthy();
    });
  });

  // THE REQUEST IS A MODAL OVER THE LIST.
  //
  // The request carries a facts grid, a nominees list and three photographs, and it is
  // taller than any pane. A pane would push the list off the screen; a modal puts the
  // request on top of the list, and closing it puts the administrator back exactly
  // where they were.
  // ---------------------------------------------------------------------------

  it('opens the request in a MODAL, and the list behind it', async () => {
    fetchStub.mockImplementation(
      stubRoutes(
        {
          records: [record()],
          page: { page: 0, size: 25, total: 1 },
        },
        [],
        record(),
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('CUST-001')).toBeTruthy();
    });

    // THE MODAL IS NOT OPEN YET. The dialog element is always on the page — it is the
    // BROWSER that decides whether it is shown — so the question is whether it is OPEN.
    expect(document.querySelector('dialog')?.hasAttribute('open')).toBe(false);

    await user.click(screen.getByText('CUST-001'));

    await waitFor(() => {
      expect(document.querySelector('dialog')?.hasAttribute('open')).toBe(true);
    });

    // AND THE LIST IS STILL THERE BEHIND IT. The customer reference appears twice —
    // once in the row and once in the detail — so the assertion counts them.
    expect(screen.getAllByText('CUST-001').length).toBeGreaterThanOrEqual(2);
  });

  it('shows the administrator the SAME detail the reviewer sees', async () => {
    // THE DETAIL IS SHARED. The administrator reads the same cards, the same
    // photographs and the same trail — the body component is shared — so a request
    // cannot read one way to a maker and another way to an administrator. What differs
    // is what they may DO.
    fetchStub.mockImplementation(
      stubRoutes(
        {
          records: [record()],
          page: { page: 0, size: 25, total: 1 },
        },
        [],
        record({
          customerInformation: JSON.stringify({ fullName: 'Ayesha Rahman', profession: 'Teacher' }),
          accountType: JSON.stringify({ accountType: 'SAVINGS' }),
        }),
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('CUST-001')).toBeTruthy();
    });

    await user.click(screen.getByText('CUST-001'));

    await waitFor(() => {
      expect(screen.getByText('Ayesha Rahman')).toBeTruthy();
    });

    // THE CUSTOMER'S PARTICULARS, IN THE REVIEWER'S WORDS.
    expect(screen.getByText('Full name')).toBeTruthy();
    expect(screen.getByText('Profession')).toBeTruthy();
    expect(screen.getByText('SAVINGS')).toBeTruthy();

    // AND NOT THE SERVER'S OWN FIELD NAMES.
    const text = document.body.textContent ?? '';
    expect(text).not.toContain('fullName');
    expect(text).not.toContain('accountType');
  });

  it('closes the modal and leaves the list exactly as it was', async () => {
    fetchStub.mockImplementation(
      stubRoutes(
        {
          records: [record()],
          page: { page: 0, size: 25, total: 1 },
        },
        [],
        record(),
      ),
    );

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('CUST-001')).toBeTruthy();
    });

    await user.click(screen.getByText('CUST-001'));

    await waitFor(() => {
      expect(document.querySelector('dialog')?.hasAttribute('open')).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => {
      expect(document.querySelector('dialog')?.hasAttribute('open')).toBe(false);
    });

    // AND THE LIST IS STILL WORKABLE.
    expect(screen.getByText('CUST-001')).toBeTruthy();
  });
});
