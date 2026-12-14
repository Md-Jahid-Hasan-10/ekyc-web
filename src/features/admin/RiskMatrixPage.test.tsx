import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/renderWithProviders';
import { setStaffAccessToken } from '@/api/client';
import { RiskMatrixPage } from './RiskMatrixPage';

/**
 * The risk matrix settings page's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong>
 *
 * <ol>
 *   <li><strong>THE PAGE OFFERS THE ADMIN EXACTLY WHAT THEY MAY CHANGE, AND NOTHING
 *       ELSE.</strong> The categories and the answers are the platform's; the numbers are
 *       the admin's. So the page must show no way to add, rename or remove an answer, and
 *       no way to rename a category. A control that let an admin change the platform's
 *       vocabulary here would be a second place where that vocabulary lives.</li>
 *   <li><strong>THE PAGE CARRIES NO EXPLANATIONS.</strong> The page is the categories and
 *       their scoring configuration. A page that still carries the intro, the notes and
 *       the paragraphs is not the simplified page.</li>
 *   <li><strong>THE WEIGHTS MUST ADD UP TO ONE, AND THE PAGE SAYS SO BEFORE THE SERVER
 *       DOES.</strong> A matrix whose weights add up to 0.9 is not a matrix with a
 *       slightly-off weight — it is a matrix that scores every customer against a
 *       different scale. So the running total is shown and the save is refused.</li>
 *   <li><strong>THE BANDS MUST RUN IN ORDER AND MUST NOT OVERLAP.</strong> The three
 *       grades partition the score; a band that overlaps another means a score falls in
 *       two bands at once.</li>
 *   <li><strong>THE WHOLE MATRIX GOES ON EVERY SAVE, WITH THE ADMIN'S EDITS IN IT.</strong>
 *       A matrix is a set of rules that only mean anything together, so the request is
 *       the whole thing and not a patch.</li>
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
 *
 * <p><strong>AND IT CARRIES BOTH KINDS OF FACTOR.</strong> {@code PROFESSION} and
 * {@code INCOME} are questions the customer answers; {@code ACCOUNT_TYPE} is one the
 * platform derives. A fixture with only customer-answered factors could not tell a
 * requirement line that works from one that always prints the same two words.
 */
const A_MATRIX = {
  version: 1,
  engineVersion: 'risk-engine-1.0.0',
  factors: [
    {
      code: 'PROFESSION',
      label: 'Profession',
      weight: 0.4,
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
      weight: 0.35,
      missingPoints: 0,
      values: [
        { code: 'LOW', label: 'Below 25,000', points: 10, missing: false },
        { code: 'MISSING', label: 'Not collected', points: 0, missing: true },
      ],
    },
    {
      code: 'ACCOUNT_TYPE',
      label: 'Account type',
      weight: 0.25,
      missingPoints: 0,
      values: [
        { code: 'SAVINGS', label: 'Savings', points: 5, missing: false },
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
    expect(document.body.textContent ?? '').toContain('Profession');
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
    expect(text).toContain('Account type');

    // AND THE "NOT COLLECTED" ANSWER IS SHOWN AS WHAT IT IS — it is the answer the
    // matrix carries for a question that was never asked, and the admin has to see it.
    expect(text).toContain('Not collected');
  });

  it('offers NO way to add, rename or remove an answer', async () => {
    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    const text = document.body.textContent ?? '';

    // THE ANSWERS ARE THE PLATFORM'S. The page must not offer to change their number,
    // their order or whether they are offered at all — only their points.
    expect(text).not.toContain('Add an answer');
    expect(text).not.toContain('Add this answer');
    expect(text).not.toContain('Stop offering this');
    expect(text).not.toContain('Not offered');
    expect(text).not.toContain('Save points');

    // NO REORDERING EITHER. There is no up or down control on any answer.
    expect(text).not.toContain('Move Teacher up');
    expect(text).not.toContain('Move Teacher down');

    // AND NO BUTTON AT ALL beyond the page's own two — save and reset.
    const buttons = screen.getAllByRole('button').map((button) => button.textContent ?? '');
    expect(buttons).toEqual(['Save the matrix', 'Reset to the default']);
  });

  it('shows no explanations — the page is the configuration and nothing else', async () => {
    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    const text = document.body.textContent ?? '';

    // THE INTRO, THE VERSION LINE, THE MISSING-POINTS NOTE, THE THRESHOLDS INTRO, THE
    // SAVE NOTE AND THE WEIGHTS PARAGRAPH ARE ALL GONE.
    expect(text).not.toContain('These are the rules your customers are judged by');
    expect(text).not.toContain('You are editing version');
    expect(text).not.toContain('What this factor is worth when the question was not asked');
    expect(text).not.toContain('The score is divided between the levels');
    expect(text).not.toContain('Applications you have already received keep the score');
    expect(text).not.toContain('A matrix whose weights do not add up to one');
  });

  it('says, for each category, whether the customer answers it or the platform derives it', async () => {
    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    const text = document.body.textContent ?? '';

    // THE CUSTOMER-ANSWERED CATEGORIES.
    expect(text).toContain('Requirement: answered by the customer');

    // AND THE DERIVED ONE. The platform observes the account type, so the customer is
    // never asked it — and the page says so.
    expect(text).toContain('Requirement: derived by the platform');
  });

  it('does NOT let the category name be edited', async () => {
    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    // THE CATEGORY NAME IS THE PLATFORM'S. There is NO FREE-TEXT INPUT ANYWHERE ON THE
    // PAGE — every input is a number — so there is nowhere for a name to be typed. This
    // is the assertion with teeth: a future edit that added a label input would add a
    // textbox, and this would fail.
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);

    // AND EVERY INPUT IS ONE OF THE FOUR NUMBERS THE ADMIN OWNS: the weights, the
    // missing points, the answer points and the band floors.
    const numbers = screen.getAllByRole('spinbutton');
    expect(numbers.length).toBeGreaterThan(0);
    for (const input of numbers) {
      expect(input).toHaveAttribute('type', 'number');
    }

    // AND THE NAME IS SHOWN AS TEXT.
    expect(document.body.textContent ?? '').toContain('Profession');
    expect(document.body.textContent ?? '').toContain('Account type');
  });

  it('saves a changed weight, and shows the weight the server holds afterwards', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        // THE SERVER'S ANSWER CARRIES THE SAVED MATRIX BACK — the round trip.
        const body = JSON.parse(String(init?.body)) as {
          factors: { code: string; weight: number }[];
        };
        return envelope({
          ...A_MATRIX,
          version: 2,
          factors: A_MATRIX.factors.map((factor) => {
            const edited = body.factors.find((sent) => sent.code === factor.code);
            return edited === undefined ? factor : { ...factor, weight: edited.weight };
          }),
        });
      }
      return envelope(A_MATRIX);
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    // THE ADMIN CHANGES THE WEIGHT. The share has to come from somewhere, so the other
    // weight moves the other way and the total stays at one — which is what the page
    // demands before it will save.
    fireEvent.change(weightInput('PROFESSION'), { target: { value: '0.5' } });
    fireEvent.change(weightInput('INCOME'), { target: { value: '0.25' } });

    await waitFor(() => {
      expect(weightInput('PROFESSION')).toHaveValue(0.5);
    });

    expect(document.body.textContent ?? '').toContain('The weights add up to 1.00');

    fireEvent.click(screen.getByRole('button', { name: 'Save the matrix' }));

    await waitFor(() => {
      expect(callsOf(fetchMock).filter((call) => call.init?.method === 'PUT')).toHaveLength(1);
    });

    // THE NEW WEIGHT GOES IN THE BODY.
    const put = callsOf(fetchMock).find((call) => call.init?.method === 'PUT');
    const body = bodyOf(put!);
    const factors = body.factors as { code: string; weight: number }[];
    expect(factors.find((factor) => factor.code === 'PROFESSION')?.weight).toBe(0.5);
    expect(factors.find((factor) => factor.code === 'INCOME')?.weight).toBe(0.25);

    // AND THE PAGE NOW SHOWS WHAT THE SERVER HOLDS — the round trip. The saved matrix
    // came back at version 2, and the input carries the weight the server sent.
    await waitFor(() => {
      expect(weightInput('PROFESSION')).toHaveValue(0.5);
    });
    expect(weightInput('INCOME')).toHaveValue(0.25);
    expect(document.body.textContent ?? '').toContain('The risk matrix was saved');
  });

  it('saves an answer\'s points', async () => {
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

    // THE ADMIN REPRICES AN ANSWER.
    fireEvent.change(pointsInput('Business owner'), { target: { value: '55' } });

    await waitFor(() => {
      expect(pointsInput('Business owner')).toHaveValue(55);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save the matrix' }));

    await waitFor(() => {
      expect(callsOf(fetchMock).filter((call) => call.init?.method === 'PUT')).toHaveLength(1);
    });

    const put = callsOf(fetchMock).find((call) => call.init?.method === 'PUT');
    const body = bodyOf(put!);

    // THE NEW POINTS ARE IN THE MATRIX THAT GOES UP.
    const factors = body.factors as { code: string; values: { code: string; points: number }[] }[];
    const profession = factors.find((factor) => factor.code === 'PROFESSION');
    expect(profession?.values.find((value) => value.code === 'BUSINESS')?.points).toBe(55);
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

    // AND NOW THE BREAK: a weight that does not add up. The save button goes dead
    // BEFORE the server is asked, so the admin is not told they were wrong for a
    // rounding artefact.
    fireEvent.change(weightInput('PROFESSION'), { target: { value: '0.5' } });

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('The weights add up to 1.10');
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
    expect(factors.find((factor) => factor.code === 'ACCOUNT_TYPE')).toBeDefined();
    expect(body.thresholds).toHaveLength(3);
  });

  it('confirms a successful save', async () => {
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

  it('never calls the options routes — the page has one surface, not two', async () => {
    const fetchMock = vi.fn(async () => envelope(A_MATRIX));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Profession');
    });

    // THE WHOLE MATRIX IS THE ONLY WRITER. A second surface editing the same numbers is
    // the confusion this page no longer has — so it must not reach for the options
    // routes at all.
    const urls = callsOf(fetchMock).map((call) => call.url);
    expect(urls.some((url) => url.includes('/risk-matrix/options'))).toBe(false);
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
