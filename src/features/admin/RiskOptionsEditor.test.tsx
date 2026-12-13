import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '@/test/renderWithProviders';
import { setStaffAccessToken } from '@/api/client';
import { RiskOptionsEditor } from './RiskOptionsEditor';

/**
 * THE ADMINISTRATOR'S DROPDOWN OPTIONS — the editor's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> This editor decides what answers a bank's
 * customers may give, and what each answer is worth. So the properties that matter are:
 *
 * <ol>
 *   <li><strong>AN OPTION IS DEACTIVATED, NEVER DELETED.</strong> A customer may already
 *       have chosen it, and a case that chose it must still be able to say what it chose.
 *       So the editor offers a deactivation, and never a delete.</li>
 *   <li><strong>AN OPTION THAT IS ALREADY TAKEN IS STILL VISIBLE.</strong> An
 *       administrator who has deactivated three options needs to see that they are still
 *       there — they are part of the matrix, and they are what the old cases were scored
 *       under.</li>
 *   <li><strong>THE SERVER'S REFUSAL IS SHOWN IN THE ADMINISTRATOR'S OWN LANGUAGE.</strong>
 *       The server's sentence is in English; the console's is not.</li>
 *   <li><strong>AND EVERY CHANGE IS THE CHANGE.</strong> There is no "save" button —
 *       each action publishes a new matrix version, and each action says what it did.</li>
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

/**
 * ONE FACTOR'S OPTIONS, as the route serves them.
 */
const A_FACTOR = {
  factorCode: 'PROFESSION',
  factorLabel: 'Profession',
  options: [
    { code: 'SALARIED_PRIVATE', label: 'Salaried (private)', points: 1, position: 0, active: true },
    { code: 'BUSINESS_OWNER', label: 'Business owner', points: 3, position: 1, active: true },
    {
      code: 'STUDENT',
      label: 'Student',
      points: 2,
      position: 2,
      active: false,
    },
  ],
};

/**
 * Renders the editor.
 */
function renderEditor(): void {
  renderWithProviders(
    <RiskOptionsEditor factorCode="PROFESSION" factorLabel="Profession" />,
  );
}

/**
 * Lets the options load.
 */
async function connect(): Promise<void> {
  await waitFor(() => {
    expect(globalThis.fetch).toHaveBeenCalled();
  });
}

describe("the risk factor's options editor", () => {
  beforeEach(() => {
    setStaffAccessToken('staff-jwt');

    globalThis.fetch = vi.fn(async () => envelope(A_FACTOR)) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    setStaffAccessToken(null);
  });

  it('shows every option, its label and its points', async () => {
    renderEditor();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Salaried (private)');
    });

    const text = document.body.textContent ?? '';
    expect(text).toContain('Business owner');
    expect(text).toContain('Profession');
  });

  it('shows an inactive option, and says it is inactive', async () => {
    renderEditor();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Student');
    });

    // THE INACTIVE OPTION IS STILL THERE. It is part of the matrix, and it is what the
    // old cases were scored under — so it cannot disappear from the administrator's
    // view.
    expect(document.body.textContent ?? '').toContain('Student');
    expect(document.body.textContent ?? '').toContain('Not offered');
  });

  it('never offers a delete — an option is deactivated, not deleted', async () => {
    renderEditor();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Business owner');
    });

    // THERE IS NO DELETE ANYWHERE. A customer may already have chosen this answer, and
    // a case that chose it must still be able to say what it chose.
    expect(screen.queryByRole('button', { name: /^delete/i })).toBeNull();
  });

  it('deactivates an option through the server route, and keeps the row', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return envelope({
          ...A_FACTOR,
          options: A_FACTOR.options.map((option) =>
            option.code === 'BUSINESS_OWNER' ? { ...option, active: false } : option,
          ),
        });
      }
      return envelope(A_FACTOR);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderEditor();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Business owner');
    });

    // THE BUTTON BELONGS TO THE ROW IT IS IN. The two active options each have one,
    // and the third option — already inactive — has none.
    const deactivate = screen.getAllByRole('button', { name: 'Stop offering this' });
    expect(deactivate).toHaveLength(2);

    const businessRow = screen.getByRole('row', { name: /Business owner/ });
    fireEvent.click(
      within(businessRow).getByRole('button', { name: 'Stop offering this' }),
    );

    await waitFor(() => {
      expect(callsOf(fetchMock).filter((call) => call.init?.method === 'POST')).toHaveLength(1);
    });

    const post = callsOf(fetchMock).find((call) => call.init?.method === 'POST');
    expect(post?.url).toContain(
      '/dashboard/v1/settings/risk-matrix/options/PROFESSION/BUSINESS_OWNER/deactivate',
    );

    // AND THE ROW SURVIVES — it comes back as inactive, not gone.
    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Business owner');
    });
  });

  it('moves an option up, and names the place it went to', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return envelope(A_FACTOR);
      }
      return envelope(A_FACTOR);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderEditor();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Business owner');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Move Business owner up' }));

    await waitFor(() => {
      expect(callsOf(fetchMock).filter((call) => call.init?.method === 'POST')).toHaveLength(1);
    });

    const post = callsOf(fetchMock).find((call) => call.init?.method === 'POST');
    expect(post?.url).toContain('/position');
    expect(post?.url).toContain('position=0');
  });

  it('edits the points in place, and sends the new number', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return envelope(A_FACTOR);
      }
      return envelope(A_FACTOR);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderEditor();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Salaried (private)');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Points: Salaried (private)' }));

    const input = screen.getByLabelText('Points: Salaried (private)');
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save points' }));

    await waitFor(() => {
      expect(callsOf(fetchMock).filter((call) => call.init?.method === 'PUT')).toHaveLength(1);
    });

    const put = callsOf(fetchMock).find((call) => call.init?.method === 'PUT');
    expect(put?.url).toContain(
      '/dashboard/v1/settings/risk-matrix/options/PROFESSION/SALARIED_PRIVATE',
    );

    const body = bodyOf(put!);
    expect(body.points).toBe(5);

    // AND THE LABEL IS NOT CHANGED BY A POINTS EDIT. A console that renames an option
    // must not also move it, and a console that moves an option must not also rename
    // it.
    expect(body.label).toBe('Salaried (private)');
  });

  it('adds an option with its code, its label and its points', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return envelope(A_FACTOR);
      }
      return envelope(A_FACTOR);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderEditor();
    await connect();

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'FREELANCER' } });
    fireEvent.change(screen.getByLabelText('Label'), { target: { value: 'Freelancer' } });
    fireEvent.change(screen.getByLabelText('Points'), { target: { value: '2' } });

    fireEvent.click(screen.getByRole('button', { name: 'Add this answer' }));

    await waitFor(() => {
      expect(callsOf(fetchMock).filter((call) => call.init?.method === 'POST')).toHaveLength(1);
    });

    const post = callsOf(fetchMock).find((call) => call.init?.method === 'POST');
    expect(post?.url).toContain('/dashboard/v1/settings/risk-matrix/options/PROFESSION');

    const body = bodyOf(post!);
    expect(body.code).toBe('FREELANCER');
    expect(body.label).toBe('Freelancer');
    expect(body.points).toBe(2);
  });

  it('will not add an option that has no label', async () => {
    const fetchMock = vi.fn(async () => envelope(A_FACTOR));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderEditor();
    await connect();

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'FREELANCER' } });

    // A HALF-TYPED OPTION IS NOT AN OPTION. The server would refuse it anyway, so the
    // button does not pretend otherwise.
    expect(screen.getByRole('button', { name: 'Add this answer' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Add this answer' }));

    expect(callsOf(fetchMock).filter((call) => call.init?.method === 'POST')).toHaveLength(0);
  });

  it('shows the server\'s refusal in the administrator\'s own language', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return refusal(
          'client.duplicate_risk_option_label',
          'Another answer on this factor already uses that label.',
        );
      }
      return envelope(A_FACTOR);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderEditor();
    await connect();

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'FREELANCER' } });
    fireEvent.change(screen.getByLabelText('Label'), { target: { value: 'Business owner' } });
    fireEvent.change(screen.getByLabelText('Points'), { target: { value: '2' } });

    fireEvent.click(screen.getByRole('button', { name: 'Add this answer' }));

    // THE CONSOLE'S OWN SENTENCE IS WHAT THE ADMINISTRATOR READS. The server's code is
    // kept alongside it — that code is what support will ask for.
    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'Another answer on this question already uses that text.',
      );
    });

    // The server's own English sentence must NOT be what the administrator reads.
    expect(document.body.textContent ?? '').not.toContain(
      'Another answer on this factor already uses that label.',
    );
  });

  it('reads from the settings route and names no tenant', async () => {
    const fetchMock = vi.fn(async () => envelope(A_FACTOR));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderEditor();
    await connect();

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    const read = callsOf(fetchMock).find((call) => call.init?.method === 'GET');
    expect(read?.url).toContain('/dashboard/v1/settings/risk-matrix/options/PROFESSION');

    // THE TENANT IS THE JWT'S CLAIM. A URL that could name a tenant would let a caller
    // address another bank's answers.
    expect(read?.url).not.toContain('/tenants/');
    expect(read?.url).not.toContain('clientId');
  });

  it('sends the staff token, and no bank API key', async () => {
    const fetchMock = vi.fn(async () => envelope(A_FACTOR));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderEditor();
    await connect();

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    const headers = callsOf(fetchMock).map(
      (call) => (call.init?.headers ?? {}) as Record<string, string>,
    );
    expect(headers.every((sent) => sent['X-API-Key'] === undefined)).toBe(true);
    expect(headers.every((sent) => sent.Authorization === 'Bearer staff-jwt')).toBe(true);
  });

  it('renders in Bangla', async () => {
    renderWithProviders(
      <RiskOptionsEditor factorCode="PROFESSION" factorLabel="Profession" />,
      { locale: 'bn' },
    );
    await connect();

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    // THE CONSOLE'S OWN WORDS ARE IN BANGLA. The option LABELS are not — they come
    // from the server, in the tenant's own words.
    expect(document.body.textContent ?? '').toContain('একটি উত্তর যোগ করুন');
  });
});
