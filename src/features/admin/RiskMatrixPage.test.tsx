import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/renderWithProviders';
import { setStaffAccessToken } from '@/api/client';
import { RiskMatrixPage } from './RiskMatrixPage';

/**
 * The risk matrix settings page's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> This page decides what makes a bank's
 * customers risky, so the properties that matter are:
 *
 * <ol>
 *   <li><strong>THE WEIGHTS MUST ADD UP TO ONE, AND THE PAGE SAYS SO BEFORE THE SERVER
 *       DOES.</strong> A matrix whose weights add up to 0.9 is not a matrix with a
 *       slightly-off weight — it is a matrix that scores every customer against a
 *       different scale. So the running total is shown and the save is refused.</li>
 *   <li><strong>THE BANDS MUST RUN IN ORDER AND MUST NOT OVERLAP.</strong> The three
 *       grades partition the score; a band that overlaps another means a score falls in
 *       two bands at once.</li>
 *   <li><strong>THE WHOLE MATRIX GOES ON EVERY SAVE.</strong> A matrix is a set of rules
 *       that only mean anything together, so the request is the whole thing and not a
 *       patch.</li>
 *   <li><strong>AND THE SERVER'S REFUSALS ARE SHOWN IN THE PAGE'S OWN LANGUAGE.</strong>
 *       The server's sentences are in English; the page's are not.</li>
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
 * A matrix, as the setting route serves it.
 *
 * <p><strong>THE WEIGHTS ADD UP TO ONE, SO THE PAGE STARTS IN A SAVEABLE STATE.</strong>
 * A fixture whose weights were wrong would make every test about the save button a test
 * about the wrong thing.
 */
const A_MATRIX = {
  version: 1,
  engineVersion: 'risk-engine-1.0.0',
  factors: [
    {
      code: 'PROFESSION',
      label: 'Profession',
      weight: 0.6,
      missingPoints: 0,
      values: [
        { code: 'TEACHER', label: 'Teacher', points: 20, missing: false },
        { code: 'BUSINESS', label: 'Business owner', points: 40, missing: false },
        { code: 'MISSING', label: 'Not collected', points: 0, missing: true },
      ],
    },
    {
      code: 'INCOME',
      label: 'Monthly income',
      weight: 0.4,
      missingPoints: 0,
      values: [
        { code: 'LOW', label: 'Below 25,000', points: 10, missing: false },
        { code: 'MISSING', label: 'Not collected', points: 0, missing: true },
      ],
    },
  ],
  thresholds: [
    { band: 'LOW', grade: 'LOW', minimumScore: 0 },
    { band: 'MEDIUM', grade: 'MEDIUM', minimumScore: 30 },
    { band: 'HIGH', grade: 'HIGH', minimumScore: 60 },
  ],
};

/**
 * Renders the page.
 */
function renderPage(locale: 'en' | 'bn' = 'en') {
  return renderWithProviders(<RiskMatrixPage />, { locale });
}

/**
 * Lets the matrix load.
 *
 * <p><strong>WHY IT WAITS FOR THE DATA AND NOT ONLY FOR THE REQUEST.</strong> The obvious
 * helper waits for {@code fetch} to have been CALLED — which happens the instant the query
 * starts, before the promise resolves and before the page has anything to render. A test
 * that then asserts on rendered text races the render, and it loses under load: measured on
 * 13 Dec 2026, one full-suite run in four failed on exactly that, while the same test
 * passed in isolation every time.
 *
 * <p>So this waits for the page's own content to be there. The matrix is fetched by the
 * query client and rendered from its result, so the factor's weight input only exists once
 * the response has been parsed and painted.
 */
async function connect(): Promise<void> {
  await waitFor(() => {
    expect(globalThis.fetch).toHaveBeenCalled();
  });
  await waitFor(() => {
    expect(document.body.textContent ?? '').toContain('PROFESSION');
  });
}

/**
 * The weight input for a factor.
 */
function weightInput(factorCode: string): HTMLInputElement {
  return screen.getByLabelText('Weight', {
    selector: `#weight-${factorCode}`,
  }) as HTMLInputElement;
}

/**
 * The points input for an answer, by its visible name.
 */
function pointsInput(label: string): HTMLInputElement {
  return screen.getByLabelText(`Points: ${label}`) as HTMLInputElement;
}

/**
 * The floor input for a grade.
 */
function floorInput(grade: string): HTMLInputElement {
  return screen.getByLabelText(`From score: ${grade}`) as HTMLInputElement;
}

describe('the risk matrix settings page', () => {
  beforeEach(() => {
    setStaffAccessToken('staff-jwt');

    globalThis.fetch = vi.fn(async () => envelope(A_MATRIX)) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    setStaffAccessToken(null);
  });

  it('shows every factor, its answers and its points', async () => {
    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    const text = document.body.textContent ?? '';

    // THE FACTOR, THE ANSWERS, AND WHAT EACH ANSWER IS WORTH.
    expect(text).toContain('Teacher');
    expect(text).toContain('Business owner');
    expect(text).toContain('Monthly income');

    // AND THE "NOT COLLECTED" ANSWER IS SHOWN AS WHAT IT IS. It is not the same as an
    // answer worth zero points — it is the absence, and the admin has to see that they
    // are being asked to price an absence.
    expect(text).toContain('Not collected');
  });

  it('shows the weight total, and refuses to save when the weights do not add up', async () => {
    const fetchMock = vi.fn(async () => envelope(A_MATRIX));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    // THE TOTAL IS SHOWN ALWAYS — an admin editing a weight needs to see the share it
    // took from the other factors.
    expect(document.body.textContent ?? '').toContain('The weights add up to 1.00');

    // AND NOW THE BREAK: a weight that does not add up. The save button goes dead and
    // the page says why — BEFORE the server is asked, so the admin is not told they
    // were wrong for a rounding artefact.
    fireEvent.change(weightInput('PROFESSION'), { target: { value: '0.5' } });

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('The weights must add up to 1.00');
    });

    const save = screen.getByRole('button', { name: 'Save the matrix' });
    expect(save).toBeDisabled();

    fireEvent.click(save);

    // AND NOTHING WAS SENT.
    expect(callsOf(fetchMock).filter((call) => call.init?.method === 'PUT')).toHaveLength(0);
  });

  it('refuses to save when the risk levels overlap', async () => {
    const fetchMock = vi.fn(async () => envelope(A_MATRIX));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    // THE BREAK: two bands starting at the same score. A score would fall in both.
    fireEvent.change(floorInput('MEDIUM'), { target: { value: '0' } });

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('must not overlap');
    });

    expect(screen.getByRole('button', { name: 'Save the matrix' })).toBeDisabled();
    expect(callsOf(fetchMock).filter((call) => call.init?.method === 'PUT')).toHaveLength(0);
  });

  it('sends the WHOLE matrix when the admin saves it', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return envelope(A_MATRIX);
      }
      return envelope(A_MATRIX);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    fireEvent.change(pointsInput('Teacher'), { target: { value: '25' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save the matrix' }));

    await waitFor(() => {
      expect(callsOf(fetchMock).filter((call) => call.init?.method === 'PUT')).toHaveLength(1);
    });

    const put = callsOf(fetchMock).find((call) => call.init?.method === 'PUT');
    expect(put?.url).toContain('/dashboard/v1/settings/risk-matrix');

    const body = bodyOf(put!);

    // THE WHOLE MATRIX GOES. A matrix is a set of rules that only mean anything
    // together, so the request is the whole thing and not a patch — and the EDITED
    // points are in it.
    const factors = body.factors as { code: string; values: { code: string; points: number }[] }[];
    const profession = factors.find((factor) => factor.code === 'PROFESSION');
    expect(profession?.values.find((value) => value.code === 'TEACHER')?.points).toBe(25);

    // AND THE FACTORS THE ADMIN DID NOT TOUCH ARE STILL THERE.
    expect(factors.find((factor) => factor.code === 'INCOME')).toBeDefined();
    expect(body.thresholds).toHaveLength(3);
  });

  it('confirms a successful save and says what it does NOT change', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return envelope(A_MATRIX);
      }
      return envelope(A_MATRIX);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    fireEvent.change(pointsInput('Teacher'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save the matrix' }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('The risk matrix was saved');
    });

    // AND THE ADMIN IS TOLD THAT THE CASES THEY ALREADY HAVE KEEP THEIR SCORE. An
    // admin who thought they were re-writing history would be badly misled.
    expect(document.body.textContent ?? '').toContain(
      'Applications you have already received keep the score they were given',
    );
  });

  it('shows the server\'s refusal in the page\'s own language', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return refusal(
          'client.invalid_risk_weights',
          'The weights must add up to 1. They add up to 0.9000.',
        );
      }
      return envelope(A_MATRIX);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    fireEvent.change(pointsInput('Teacher'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save the matrix' }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('The weights must add up to 1.');
    });

    // The server's own English sentence must NOT be what the bank administrator reads.
    expect(document.body.textContent ?? '').not.toContain('They add up to 0.9000.');
  });

  it('shows the refusal for a factor the platform does not offer, in its own language', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return refusal(
          'client.unknown_risk_factor',
          'These are not risk factors this platform offers: MOON_PHASE.',
        );
      }
      return envelope(A_MATRIX);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    fireEvent.change(pointsInput('Teacher'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save the matrix' }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'One of the factors or answers is not one the platform offers.',
      );
    });
  });

  it('resets to the platform default, and asks first', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return envelope(A_MATRIX);
      }
      return envelope(A_MATRIX);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset to the default' }));

    // THE RESET IS CONFIRMED, BECAUSE IT THROWS THE ADMIN'S EDITS AWAY — and the
    // drafts are not saved anywhere else.
    expect(confirmSpy).toHaveBeenCalled();
    expect(callsOf(fetchMock).filter((call) => call.init?.method === 'POST')).toHaveLength(0);

    confirmSpy.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Reset to the default' }));

    await waitFor(() => {
      expect(callsOf(fetchMock).filter((call) => call.init?.method === 'POST')).toHaveLength(1);
    });

    const post = callsOf(fetchMock).find((call) => call.init?.method === 'POST');
    expect(post?.url).toContain('/dashboard/v1/settings/risk-matrix/reset');
  });

  it('reads from the settings route and names no tenant', async () => {
    const fetchMock = vi.fn(async () => envelope(A_MATRIX));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    const read = callsOf(fetchMock).find((call) => call.init?.method === 'GET');

    expect(read?.url).toContain('/dashboard/v1/settings/risk-matrix');

    // THE TENANT IS THE JWT'S CLAIM. A URL that could name a tenant would let a caller
    // address another bank's rules.
    expect(read?.url).not.toContain('/tenants/');
    expect(read?.url).not.toContain('clientId');
  });

  it('sends the staff token, and no bank API key', async () => {
    const fetchMock = vi.fn(async () => envelope(A_MATRIX));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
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
    renderPage('bn');
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('রিস্ক ম্যাট্রিক্স');
    });

    // THE PAGE'S OWN WORDS ARE IN BANGLA. The factor LABELS are not — they come from
    // the server, in the tenant's own words, because a bank's factor names are the
    // bank's own vocabulary and the console does not invent translations for them.
    expect(document.body.textContent ?? '').toContain('রিস্ক ম্যাট্রিক্স');
    expect(document.body.textContent ?? '').toContain('ওজন');
    expect(document.body.textContent ?? '').toContain('ম্যাট্রিক্স সংরক্ষণ করুন');
  });
});
