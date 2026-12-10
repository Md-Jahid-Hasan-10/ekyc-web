import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { I18nProvider } from '@/i18n';
import { useStaffStore } from '@/stores/staffStore';
import { ReviewQueuePage } from './ReviewQueuePage';

/**
 * The reviewer queue's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The queue is the screen a reviewer
 * spends their day on, so the properties that matter are about their hands and their
 * eyes:
 *
 * <ol>
 *   <li><strong>THE SHORTCUTS WORK — AND NOT WHILE A FIELD HAS FOCUS.</strong> A
 *       reviewer works through a queue, so approve must be reachable without the mouse.
 *       But a reviewer typing "A" into the comment box must not approve the case: the
 *       shortcut is skipped while a field has focus.</li>
 *   <li><strong>THE EMPTY AND LOADING STATES SAY WHAT THEY MEAN.</strong> A blank
 *       panel is indistinguishable from a broken app.</li>
 *   <li><strong>THE SERVER'S REFUSAL IS SHOWN, NOT WORKED AROUND.</strong></li>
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
 * {@code (url: string) => ...} records a call as a ONE-length tuple, and every
 * assertion that reads {@code call[1]} — the request's headers and body — then fails
 * to type-check. So the mock's signature says what the client actually calls:
 * {@code fetch(url, init)}.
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
  completedSteps: ['PHONE_OTP'],
  failedAtStep: null,
  phoneMasked: '+8801******89',
  customerEmailMasked: 'c***@example.com',
  decision: null,
  trail: [],
  submittedAt: '2026-12-01T10:00:00Z',
  decidedAt: null,
};

/**
 * Renders the queue page.
 */
function renderQueue() {
  return render(
    <I18nProvider initialLocale="en">
      <ReviewQueuePage />
    </I18nProvider>,
  );
}

/**
 * SIGNS IN A REVIEWER WITH A ROLE.
 *
 * <p><strong>THE ROLE IS WHAT DECIDES THE QUEUE, SO THE TEST MUST SET ONE.</strong> The
 * page reads the reviewer's roles from the staff store — the same store the login page
 * fills in — and they decide which queue is fetched. A test that rendered the page with
 * no roles would be testing a user who is not a reviewer, whose queue is empty.
 *
 * @param roles the roles the reviewer holds
 */
function signIn(roles: string[] = ['MAKER']): void {
  useStaffStore.getState().signIn({ email: 'reviewer@bank.test', roles });
}

/**
 * Enters the credentials and lets the queue load.
 */
async function connect(): Promise<void> {
  const keyInput = screen.getAllByLabelText(/API key/i)[0] as HTMLInputElement;
  const tokenInput = screen.getAllByLabelText(/staff token/i)[0] as HTMLInputElement;

  fireEvent.change(keyInput, { target: { value: 'key-123' } });
  fireEvent.change(tokenInput, { target: { value: 'staff-jwt' } });

  await waitFor(() => {
    expect(globalThis.fetch).toHaveBeenCalled();
  });
}

describe('the reviewer queue', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    ) as unknown as typeof fetch;

    // A SIGNED-IN REVIEWER. The page reads the roles from the staff store and they
    // decide which queue is fetched — see the signIn helper's javadoc.
    signIn(['MAKER']);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    useStaffStore.getState().signOut();
  });

  it('says plainly when there are no cases, rather than showing an empty panel', async () => {
    globalThis.fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [], page: { page: 0, size: 25, total: 0 } }),
    ) as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain(
        'There are no cases waiting for review',
      ),
    );
  });

  it('says plainly when the filter is too narrow, and says how to widen it', async () => {
    globalThis.fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [], page: { page: 0, size: 25, total: 0 } }),
    ) as unknown as typeof fetch;

    renderQueue();
    await connect();

    // NARROW THE LIST. A reviewer who filtered to HIGH risk and sees nothing needs to
    // know whether the queue is empty or the filter is.
    const riskSelect = screen.getAllByLabelText(/Risk grade/i)[0] as HTMLSelectElement;
    fireEvent.change(riskSelect, { target: { value: 'CRITICAL' } });

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('No case matches these filters'),
    );
    expect(document.body.textContent ?? '').toContain('Clear them');
  });

  it('shows a loading state while the cases are on their way', async () => {
    // THE PROMISE IS HELD OPEN, so the loading state is on screen while the assertion
    // runs. A stub that resolves immediately would let the state pass by unnoticed.
    //
    // AND THE RELEASE HOLDER IS A REF, NOT A PLAIN VARIABLE. A variable assigned inside
    // a callback is narrowed away by the compiler — it cannot see that the callback runs
    // before the read — so `release?.()` fails to type-check and the workaround people
    // reach for is a cast. A ref carries the value past the narrowing.
    const release = { fn: null as null | (() => void) };
    globalThis.fetch = vi.fn(
      (_url: string, _init?: RequestInit) =>
        new Promise<Response>((resolve) => {
          release.fn = (): void => {
            resolve(
              envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
            );
          };
        }),
    ) as unknown as typeof fetch;

    renderQueue();

    const keyInput = screen.getAllByLabelText(/API key/i)[0] as HTMLInputElement;
    fireEvent.change(keyInput, { target: { value: 'key-123' } });

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('Loading cases'),
    );

    release.fn?.();
  });

  it('approves with the keyboard, without the mouse', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/decision')) {
        return envelope({
          reviewId: 'rev-1',
          verdict: 'APPROVE',
          decisionSource: null,
          status: 'PENDING_CHECKER',
          version: 2,
          decidedAt: '2026-12-07T10:00:00Z',
        });
      }
      if (target.includes('/api/v1/kyc-records/rec-1')) {
        return envelope(A_RECORD);
      }
      return envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    // OPEN THE CASE. The shortcut approves the case the reviewer is LOOKING AT, and a
    // reviewer looking at nothing approves nothing.
    await waitFor(() => expect(document.body.textContent ?? '').toContain('CUST-1'));
    fireEvent.click(screen.getByRole('button', { name: 'CUST-1' }));

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('Customer reference'),
    );

    // AND THE SHORTCUT.
    fireEvent.keyDown(document, { key: 'a' });

    await waitFor(() =>
      expect(callsOf(fetchMock).some((call) => call.url.includes('/decision'))).toBe(true),
    );

    const decisionCall = callsOf(fetchMock).find((call) =>
      call.url.includes('/decision'),
    );
    const headers = (decisionCall?.init?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer staff-jwt');

    const body = JSON.parse(String(decisionCall?.init?.body)) as Record<string, unknown>;
    expect(body.action).toBe('APPROVE');
  });

  it('does NOT approve when the reviewer is typing in a field', async () => {
    // A REVIEWER TYPING "A" INTO THE COMMENT BOX MUST NOT APPROVE THE CASE. The
    // shortcut is for the mouse-free case, and a comment box is not that.
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/api/v1/kyc-records/rec-1')) {
        return envelope(A_RECORD);
      }
      return envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('CUST-1'));
    fireEvent.click(screen.getByRole('button', { name: 'CUST-1' }));
    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('Customer reference'),
    );

    const commentBox = document.querySelector('textarea') as HTMLTextAreaElement;
    fireEvent.keyDown(commentBox, { key: 'a' });

    // AND NOTHING WAS SENT.
    expect(callsOf(fetchMock).some((call) => call.url.includes('/decision'))).toBe(false);
  });

  it('shows the server\'s refusal when the decision is refused, and does not pretend it worked', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/decision')) {
        return refusal(
          'review.four_eyes_violation',
          'This case has already been decided by the same person.',
        );
      }
      if (target.includes('/api/v1/kyc-records/rec-1')) {
        return envelope(A_RECORD);
      }
      return envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('CUST-1'));
    fireEvent.click(screen.getByRole('button', { name: 'CUST-1' }));
    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('Customer reference'),
    );

    fireEvent.keyDown(document, { key: 'a' });

    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('review.four_eyes_violation'),
    );

    const text = document.body.textContent ?? '';
    // THE SERVER'S OWN MESSAGE, not a paraphrase.
    expect(text).toContain('already been decided by the same person');
    // AND NO FALSE SUCCESS. The page does not claim the case was approved.
    expect(text).not.toContain('Approved. The case is now');
  });

  it('never puts the reviewer identity in the decision body', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/decision')) {
        return envelope({ status: 'ACCEPTED', version: 3 });
      }
      if (target.includes('/api/v1/kyc-records/rec-1')) {
        return envelope(A_RECORD);
      }
      return envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() => expect(document.body.textContent ?? '').toContain('CUST-1'));
    fireEvent.click(screen.getByRole('button', { name: 'CUST-1' }));
    await waitFor(() =>
      expect(document.body.textContent ?? '').toContain('Customer reference'),
    );

    fireEvent.keyDown(document, { key: 'a' });

    await waitFor(() =>
      expect(callsOf(fetchMock).some((call) => call.url.includes('/decision'))).toBe(true),
    );

    const decisionCall = callsOf(fetchMock).find((call) => call.url.includes('/decision'));
    const body = JSON.parse(String(decisionCall?.init?.body)) as Record<string, unknown>;

    expect(Object.keys(body)).not.toContain('reviewerId');
    expect(Object.keys(body)).not.toContain('actorId');
    expect(Object.keys(body)).not.toContain('userId');
  });

  it('sends every filter to the server rather than filtering what it fetched', async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    const branchInput = screen.getAllByLabelText(/Branch/i)[0] as HTMLInputElement;
    fireEvent.change(branchInput, { target: { value: 'BRANCH-9' } });

    await waitFor(() => {
      const urls = callsOf(fetchMock).map((call) => call.url);
      expect(urls.some((url) => url.includes('branchCode=BRANCH-9'))).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // THE QUEUE A REVIEWER SEES IS THE QUEUE THEIR ROLE WORKS.
  //
  // A maker works the maker queue and a checker works the checker queue. They are two
  // different JOBS — the first pair of eyes and the second — and a reviewer's own staff
  // role says which job they hold.
  //
  // Each test below names a BREAK: the change that would make it go red. A test that
  // cannot fail is not testing the thing it names.
  // ---------------------------------------------------------------------------

  it('asks for the MAKER queue only, when the reviewer is a maker', async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    signIn(['MAKER']);
    renderQueue();
    await connect();

    await waitFor(() => {
      const urls = callsOf(fetchMock).map((call) => call.url);
      expect(urls.some((url) => url.includes('status=PENDING_MAKER'))).toBe(true);
    });

    // THE BREAK: fetching both queues again — which is what the code did before the
    // role was consulted.
    const urls = callsOf(fetchMock).map((call) => call.url);
    expect(urls.some((url) => url.includes('status=PENDING_CHECKER'))).toBe(false);
  });

  it('asks for the CHECKER queue only, when the reviewer is a checker', async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    signIn(['CHECKER']);
    renderQueue();
    await connect();

    await waitFor(() => {
      const urls = callsOf(fetchMock).map((call) => call.url);
      expect(urls.some((url) => url.includes('status=PENDING_CHECKER'))).toBe(true);
    });

    // THE BREAK: the maker queue being fetched as well.
    const urls = callsOf(fetchMock).map((call) => call.url);
    expect(urls.some((url) => url.includes('status=PENDING_MAKER'))).toBe(false);
  });

  it('does not fetch the maker queue for a checker who FILTERS to it', async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    signIn(['CHECKER']);
    renderQueue();
    await connect();

    const statusSelect = screen.getAllByLabelText(/Status/i)[0] as HTMLSelectElement;
    fireEvent.change(statusSelect, { target: { value: 'PENDING_MAKER' } });

    // THE BREAK: the filter widening the authority — the maker queue being fetched for
    // a checker. A request cannot widen an authority, so the fetch must not happen at
    // all: asking the server for a queue the reviewer may not see and then hiding the
    // rows would still have fetched them.
    await waitFor(() => {
      const urls = callsOf(fetchMock).map((call) => call.url);
      expect(urls.some((url) => url.includes('status=PENDING_MAKER'))).toBe(false);
    });
  });

  it('offers a checker only the checker queue in the status filter', async () => {
    signIn(['CHECKER']);
    renderQueue();
    await connect();

    const statusSelect = screen.getAllByLabelText(/Status/i)[0] as HTMLSelectElement;
    const options = Array.from(statusSelect.options).map((option) => option.value);

    // THE BREAK: the maker queue appearing in the dropdown — which is what it did
    // before the filter was role-aware.
    expect(options).toContain('PENDING_CHECKER');
    expect(options).not.toContain('PENDING_MAKER');
  });

  it('still offers a checker the DECIDED states, which are history and not queues', async () => {
    signIn(['CHECKER']);
    renderQueue();
    await connect();

    const statusSelect = screen.getAllByLabelText(/Status/i)[0] as HTMLSelectElement;
    const options = Array.from(statusSelect.options).map((option) => option.value);

    // THE BREAK: the decided states being filtered out along with the maker queue. They
    // are not queues — a decided case is history, and history belongs to everybody.
    expect(options).toContain('ACCEPTED');
    expect(options).toContain('REJECTED');
  });

  it('fetches BOTH queues for an admin, who may work either', async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    signIn(['TENANT_ADMIN']);
    renderQueue();
    await connect();

    await waitFor(() => {
      const urls = callsOf(fetchMock).map((call) => call.url);
      expect(urls.some((url) => url.includes('status=PENDING_MAKER'))).toBe(true);
      expect(urls.some((url) => url.includes('status=PENDING_CHECKER'))).toBe(true);
    });
  });
});
