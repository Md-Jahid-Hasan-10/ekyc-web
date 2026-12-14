import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { setStaffAccessToken } from '@/api/client';
import {
  NO_FILTERS,
  fetchReasonCodes,
  fetchRecord,
  listRecords,
  submitDecision,
  type ReviewFilters,
} from './reviewApi';

/**
 * The reviewer's API layer's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> Three things that are easy to get
 * wrong and expensive when they are:
 *
 * <ol>
 *   <li><strong>ONE CREDENTIAL, AND IT IS THE STAFF TOKEN.</strong> Every call here goes
 *       out with the reviewer's own JWT, over {@code /dashboard/v1/reviews/**}. The bank's
 *       API key is a MACHINE credential that names a bank — it belongs in the bank's own
 *       server, never in a person's browser. And a key sent to a decision route would put
 *       "the bank" into the review row, so two requests with the same key would be the
 *       same "person" and the second would be refused by the four-eyes rule.</li>
 *   <li><strong>THE BODY CARRIES NO IDENTITY.</strong> The reviewer comes from the
 *       token. A body field would be an identity the caller chooses.</li>
 *   <li><strong>"NO STATUS" IS TWO REQUESTS, MERGED.</strong> The API's list route takes
 *       ONE status, so a queue with no status filter is the two review queues fetched
 *       together — and the merge must not duplicate a case.</li>
 * </ol>
 */

/**
 * A fetch stub that answers with the platform's envelope.
 *
 * <p><strong>AND IT CARRIES HEADERS AND A {@code json()} METHOD, BECAUSE THE CLIENT READS
 * BOTH.</strong> The client asks the response for the echoed correlation id and for a
 * {@code Retry-After}, and it parses the body with {@code json()} rather than
 * {@code text()}. A stub missing either throws before the envelope is parsed — and the
 * failure looks like a bug in the API layer rather than in the stub.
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
function refusal(code: string, message: string, status = 409): Response {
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
 *
 * <p><strong>WHY THE SIGNATURE SAYS TWO ARGUMENTS.</strong> A mock typed as
 * {@code () => ...} records a call as a ZERO-length tuple, and every assertion that
 * reads {@code call[0]} then fails to type-check — and the fix people reach for is a
 * cast that hides the very thing being checked. So the mock's signature says what the
 * client actually calls: {@code fetch(url, init)}.
 */
type FetchStub = ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;

/**
 * The calls a stubbed fetch recorded.
 */
function callsOf(mock: FetchStub): { url: string; init?: RequestInit }[] {
  return mock.mock.calls.map((call) => ({ url: String(call[0]), init: call[1] }));
}

/** A record, as the list route serves it. */
const A_RECORD = {
  recordId: 'rec-1',
  sessionId: 'sess-1',
  applicationId: 'app-1',
  customerReference: 'CUST-1',
  status: 'PENDING_MAKER',
  verdict: null,
  decisionSource: null,
  riskGrade: 'HIGH',
  riskScore: 82.5,
  branchCode: 'BRANCH-1',
  branchName: 'গ্রীল্যান্ড ব্রাঞ্চ',
  branchDistrict: 'ঢাকা',
  branchThana: 'পল্টন',
  completedSteps: ['PHONE_OTP'],
  failedAtStep: null,
  phoneMasked: '+8801******89',
  customerEmailMasked: 'c***@example.com',
  questionnaireAnswers: null,
  nidResult: null,
  decision: null,
  trail: [],
  submittedAt: '2026-12-01T10:00:00Z',
  decidedAt: null,
};

describe('the reviewer API layer', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    // THE REVIEWER IS SIGNED IN. The token lives in the API client's own module-level
    // variable, exactly as the customer's session token lives in the session store's —
    // and this layer reads it from there, so the test has to put it there too.
    setStaffAccessToken('staff-jwt');
  });

  afterEach(() => {
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    setStaffAccessToken(null);
  });

  it('reads the case list with the staff token and NOT with the bank\'s API key', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await listRecords({ ...NO_FILTERS, status: 'PENDING_MAKER' }, ['MAKER']);

    const call = callsOf(fetchMock)[0];
    const url = call?.url ?? '';
    const headers = (call?.init?.headers ?? {}) as Record<string, string>;

    // THE REVIEWER'S OWN ROUTE. The bank route still exists for the bank's backend,
    // but the reviewer queue reads over the staff token.
    expect(url).toContain('/dashboard/v1/reviews/records');
    expect(url).toContain('status=PENDING_MAKER');
    // THE STAFF TOKEN, AND NO BANK KEY.
    expect(headers.Authorization).toBe('Bearer staff-jwt');
    expect(headers['X-API-Key']).toBeUndefined();
  });

  it('fetches the two review queues and merges them for an ADMIN, who may work either', async () => {
    // THE API'S LIST ROUTE TAKES ONE STATUS. "Every case" is therefore two requests,
    // and a case that is in both must not appear twice.
    //
    // AND IT IS TWO REQUESTS FOR AN ADMIN — a tenant admin may act on a case on behalf
    // of a deactivated reviewer, so an admin's list is the union of the two queues. A
    // MAKER's list is the maker queue alone.
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      const target = String(url);
      if (target.includes('status=PENDING_MAKER')) {
        return envelope({
          records: [A_RECORD],
          page: { page: 0, size: 25, total: 1 },
        });
      }
      if (target.includes('status=PENDING_CHECKER')) {
        return envelope({
          records: [{ ...A_RECORD, recordId: 'rec-2', customerReference: 'CUST-2' }],
          page: { page: 0, size: 25, total: 1 },
        });
      }
      return envelope({ records: [], page: { page: 0, size: 25, total: 0 } });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const page = await listRecords(NO_FILTERS, ['TENANT_ADMIN']);

    // TWO REQUESTS — one per queue.
    expect(fetchMock.mock.calls.length).toBe(2);
    // AND BOTH CASES ARE IN THE MERGED PAGE.
    expect(page.records.map((record) => record.customerReference)).toEqual([
      'CUST-1',
      'CUST-2',
    ]);
  });

  it('fetches ONLY the maker queue for a maker', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await listRecords(NO_FILTERS, ['MAKER']);

    // THE BREAK: both queues being fetched — which is what the code did before the
    // reviewer's role was consulted.
    expect(fetchMock.mock.calls.length).toBe(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('status=PENDING_MAKER');
  });

  it('fetches ONLY the checker queue for a checker', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await listRecords(NO_FILTERS, ['CHECKER']);

    // THE BREAK: both queues being fetched.
    expect(fetchMock.mock.calls.length).toBe(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('status=PENDING_CHECKER');
  });

  it('does NOT fetch a queue the reviewer may not work, even when it is FILTERED for', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await listRecords({ ...NO_FILTERS, status: 'PENDING_MAKER' }, ['CHECKER']);

    // THE BREAK: the filter widening the authority. A request cannot widen an
    // authority — and asking the server for a queue the reviewer may not see and then
    // hiding the rows would still have fetched them.
    expect(fetchMock.mock.calls.length).toBe(0);
  });

  it('fetches a DECIDED state for anybody, because a decided case is history', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await listRecords({ ...NO_FILTERS, status: 'ACCEPTED' }, ['CHECKER']);

    // THE BREAK: the decided states being filtered out along with the maker queue.
    expect(fetchMock.mock.calls.length).toBe(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('status=ACCEPTED');
  });

  it('de-duplicates a case that appears in both queues', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const page = await listRecords(NO_FILTERS, ['TENANT_ADMIN']);

    expect(page.records.length).toBe(1);
    expect(page.page.total).toBe(1);
  });

  it('sends every filter to the server rather than filtering what it fetched', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [], page: { page: 0, size: 25, total: 0 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const filters: ReviewFilters = {
      status: 'PENDING_CHECKER',
      riskGrade: 'HIGH',
      branchCode: 'BRANCH-9',
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-07T23:59:59.999Z',
      page: 0,
      size: 25,
    };

    // AND THE REVIEWER IS A CHECKER — the filter names the checker queue, and only a
    // checker (or an admin) may ask for it. A reviewer with no role would fetch nothing,
    // and the filter assertions would pass vacuously.
    await listRecords(filters, ['CHECKER']);

    const url = callsOf(fetchMock)[0]?.url ?? '';
    expect(url).toContain('status=PENDING_CHECKER');
    expect(url).toContain('riskGrade=HIGH');
    expect(url).toContain('branchCode=BRANCH-9');
    expect(url).toContain('from=');
    expect(url).toContain('to=');
  });

  it('records a decision with the staff token and NOT with the API key', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({
        reviewId: 'rev-1',
        verdict: 'APPROVE',
        decisionSource: 'FOUR_EYES',
        status: 'PENDING_CHECKER',
        version: 2,
        decidedAt: '2026-12-07T10:00:00Z',
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await submitDecision('app-1', 'APPROVE', null, null, null);

    const call = callsOf(fetchMock)[0];
    const headers = (call?.init?.headers ?? {}) as Record<string, string>;

    // THE STAFF TOKEN IS SENT, because the four-eyes rule is about PEOPLE.
    expect(headers.Authorization).toBe('Bearer staff-jwt');
    // AND THE BANK'S KEY IS NOT — a key names a BANK, not a reviewer, and it never
    // belongs in a reviewer's browser.
    expect(headers['X-API-Key']).toBeUndefined();
  });

  it('never puts the reviewer identity in the decision body', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => envelope({ status: 'ACCEPTED', version: 3 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await submitDecision('app-1', 'REJECT', 'NID_MISMATCH', 'a note', null);

    const body = JSON.parse(String(callsOf(fetchMock)[0]?.init?.body)) as Record<
      string,
      unknown
    >;

    expect(body.action).toBe('REJECT');
    expect(body.reasonCode).toBe('NID_MISMATCH');
    expect(body.comment).toBe('a note');

    // AND NO IDENTITY FIELD OF ANY KIND. The reviewer comes from the token's `sub`.
    expect(Object.keys(body)).not.toContain('reviewerId');
    expect(Object.keys(body)).not.toContain('actorId');
    expect(Object.keys(body)).not.toContain('userId');
  });

  it('sends the expected version when there is one, so a stale read is refused', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => envelope({ status: 'ACCEPTED', version: 4 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await submitDecision('app-1', 'APPROVE', null, null, 3);

    const body = JSON.parse(String(callsOf(fetchMock)[0]?.init?.body)) as Record<
      string,
      unknown
    >;
    expect(body.expectedVersion).toBe(3);
  });

  it('surfaces the server\'s refusal with its code and message', async () => {
    globalThis.fetch = vi.fn(async () =>
      refusal(
        'review.four_eyes_violation',
        'This case has already been decided by the same person.',
      ),
    ) as unknown as typeof fetch;

    // THE REFUSAL IS NOT SWALLOWED. The reviewer is told what the server said.
    await expect(submitDecision('app-1', 'APPROVE', null, null, null)).rejects.toThrow(
      'already been decided by the same person',
    );
  });

  it('fetches the reason codes through the staff route', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => envelope(['NID_MISMATCH', 'OTP_EXPIRED']));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const codes = await fetchReasonCodes();

    expect(codes).toEqual(['NID_MISMATCH', 'OTP_EXPIRED']);
    expect(callsOf(fetchMock)[0]?.url ?? '').toContain('/dashboard/v1/reviews/reason-codes');
    const headers = (callsOf(fetchMock)[0]?.init?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer staff-jwt');
  });

  it('fetches one case over the staff route, not the bank route', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => envelope(A_RECORD));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await fetchRecord('rec-1');

    const call = callsOf(fetchMock)[0];
    expect(call?.url ?? '').toContain('/dashboard/v1/reviews/records/rec-1');
    const headers = (call?.init?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer staff-jwt');
    expect(headers['X-API-Key']).toBeUndefined();
  });
});
