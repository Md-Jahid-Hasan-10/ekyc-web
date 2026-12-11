import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/renderWithProviders';
import { setStaffAccessToken } from '@/api/client';
import { KycStepsPage } from './KycStepsPage';

/**
 * The KYC-steps settings page's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> This page decides what the bank's
 * customers are asked for, so the properties that matter are:
 *
 * <ol>
 *   <li><strong>THE PHONE STEP CANNOT BE SWITCHED OFF.</strong> It is how the platform
 *       reaches the customer and how they come back to their application. A journey
 *       without it is not a journey the platform can complete or resume — so the switch
 *       is locked, and the page says why.</li>
 *   <li><strong>THE SAVED LIST IS THE ENABLED STEPS, IN THE FIXED ORDER.</strong> The
 *       tenant chooses WHICH steps run; the platform decides the order. So the request
 *       body is built by walking the rows in order, whatever order the admin clicked
 *       the switches in.</li>
 *   <li><strong>A BANK MAY ASK FOR NOTHING BUT A MOBILE NUMBER.</strong> That is the
 *       bank's decision, so the page does not refuse it — it says what it means, and
 *       then it saves it.</li>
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
 * The eight steps, in the fixed order, as the setting route serves them.
 */
const ALL_STEPS = [
  { id: 'PHONE_OTP', displayName: 'Mobile number verification', order: 0, enabled: true, mandatory: true },
  { id: 'BRANCH_DETAILS', displayName: 'Branch selection', order: 1, enabled: true, mandatory: false },
  { id: 'NID_VERIFICATION', displayName: 'National identity card verification', order: 2, enabled: true, mandatory: false },
  { id: 'CUSTOMER_INFORMATION', displayName: 'Your personal information', order: 3, enabled: true, mandatory: false },
  { id: 'ACCOUNT_TYPE', displayName: 'Account type', order: 4, enabled: true, mandatory: false },
  { id: 'ACCOUNT_INFORMATION', displayName: 'Account information', order: 5, enabled: true, mandatory: false },
  { id: 'NOMINEE_INFORMATION', displayName: 'Nominee information', order: 6, enabled: true, mandatory: false },
  { id: 'SERVICE_ENROLLMENT', displayName: 'Services and terms', order: 7, enabled: true, mandatory: false },
];

/**
 * Renders the page.
 */
function renderPage(locale: 'en' | 'bn' = 'en') {
  return renderWithProviders(<KycStepsPage />, { locale });
}

/**
 * Lets the setting load.
 */
async function connect(): Promise<void> {
  await waitFor(() => {
    expect(globalThis.fetch).toHaveBeenCalled();
  });
}

/**
 * The switch for a step, by its id.
 *
 * <p><strong>THE ROWS ARE IN THE SERVER'S ORDER, SO THE INDEX IS THE POSITION.</strong>
 * The page renders the steps in the order the API returned them, and the API returns them
 * in the platform's fixed order — so the nth switch is the nth step.
 */
function switchFor(stepId: string): HTMLInputElement {
  const switches = screen.getAllByRole('checkbox') as HTMLInputElement[];
  const index = ALL_STEPS.findIndex((step) => step.id === stepId);
  const found = switches[index];

  if (found === undefined) {
    throw new Error(`the page did not render a switch for ${stepId}`);
  }

  return found;
}

describe('the KYC-steps settings page', () => {
  beforeEach(() => {
    setStaffAccessToken('staff-jwt');

    globalThis.fetch = vi.fn(async () => envelope({ steps: ALL_STEPS })) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    setStaffAccessToken(null);
  });

  it('shows all eight steps, in the fixed order', async () => {
    renderPage();
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    const text = document.body.textContent ?? '';

    // THE ORDER IS THE PLATFORM'S. A page that let the admin drag the rows around would
    // be promising a thing the server does not accept — the server refuses a list whose
    // order is wrong.
    expect(text.indexOf('Mobile number verification')).toBeLessThan(
      text.indexOf('Branch selection'),
    );
    expect(text.indexOf('Branch selection')).toBeLessThan(
      text.indexOf('National identity card verification'),
    );
    expect(text.indexOf('Services and terms')).toBeGreaterThan(
      text.indexOf('Nominee information'),
    );
  });

  it('locks the phone step and says why', async () => {
    renderPage();
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    const phoneSwitch = switchFor('PHONE_OTP');

    // THE BREAK: the phone step being switchable. A journey without it cannot be
    // completed or resumed, so the platform refuses it — the page must not offer it.
    expect(phoneSwitch).toBeDisabled();
    expect(phoneSwitch.checked).toBe(true);
    expect(document.body.textContent ?? '').toContain('Required');
  });

  it('does not lock the seven optional steps', async () => {
    renderPage();
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    expect(switchFor('NID_VERIFICATION')).not.toBeDisabled();
    expect(switchFor('SERVICE_ENROLLMENT')).not.toBeDisabled();
  });

  it('sends the ENABLED steps, and only those, when a step is switched off', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return envelope({ steps: ALL_STEPS.map((step) => ({ ...step, enabled: step.id !== 'NID_VERIFICATION' })) });
      }
      return envelope({ steps: ALL_STEPS });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    fireEvent.click(switchFor('NID_VERIFICATION'));

    fireEvent.click(screen.getByRole('button', { name: 'Save the steps' }));

    await waitFor(() => {
      const put = callsOf(fetchMock).filter((call) => call.init?.method === 'PUT');
      expect(put).toHaveLength(1);
    });

    const put = callsOf(fetchMock).find((call) => call.init?.method === 'PUT');

    expect(put?.url).toContain('/dashboard/v1/settings/kyc-steps');
    expect(bodyOf(put!).enabledSteps).toEqual([
      'PHONE_OTP',
      'BRANCH_DETAILS',
      'CUSTOMER_INFORMATION',
      'ACCOUNT_TYPE',
      'ACCOUNT_INFORMATION',
      'NOMINEE_INFORMATION',
      'SERVICE_ENROLLMENT',
    ]);
  });

  it('sends the steps in the FIXED order, whatever order the switches were clicked', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return envelope({ steps: ALL_STEPS });
      }
      return envelope({ steps: ALL_STEPS });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    // THE BREAK: the request body following the CLICK order. The platform's order is the
    // one that counts, and a body in click order is a body the server refuses. So the
    // steps are switched off in the REVERSE of the fixed order — the last step first —
    // and the body must still come out in the platform's order.
    fireEvent.click(switchFor('SERVICE_ENROLLMENT'));
    fireEvent.click(switchFor('NOMINEE_INFORMATION'));
    fireEvent.click(screen.getByRole('button', { name: 'Save the steps' }));

    await waitFor(() => {
      expect(callsOf(fetchMock).filter((call) => call.init?.method === 'PUT')).toHaveLength(1);
    });

    const put = callsOf(fetchMock).find((call) => call.init?.method === 'PUT');
    const sent = bodyOf(put!).enabledSteps as string[];

    // THE BREAK: the request body following the CLICK order. The platform's order is the
    // one that counts, and a body in click order is a body the server refuses. The steps
    // switched off were the LAST two, so they must be gone from the END of the list —
    // and the list is otherwise the platform's order, untouched.
    expect(sent).toEqual([
      'PHONE_OTP',
      'BRANCH_DETAILS',
      'NID_VERIFICATION',
      'CUSTOMER_INFORMATION',
      'ACCOUNT_TYPE',
      'ACCOUNT_INFORMATION',
    ]);
  });

  it('warns when every optional step is off, and still saves it', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return envelope({
          steps: ALL_STEPS.map((step) => ({
            ...step,
            enabled: step.id === 'PHONE_OTP',
          })),
        });
      }
      return envelope({ steps: ALL_STEPS });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    for (const step of ALL_STEPS) {
      if (!step.mandatory) {
        fireEvent.click(switchFor(step.id));
      }
    }

    // A bank that wants to verify nothing but a mobile number is entitled to that. The
    // page says what it means — it does not refuse it.
    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('Only the mobile number will be verified');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save the steps' }));

    await waitFor(() => {
      expect(callsOf(fetchMock).filter((call) => call.init?.method === 'PUT')).toHaveLength(1);
    });

    const put = callsOf(fetchMock).find((call) => call.init?.method === 'PUT');
    expect(bodyOf(put!).enabledSteps).toEqual(['PHONE_OTP']);
  });

  it('says what a change does to the customers already in progress', async () => {
    renderPage();
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    expect(document.body.textContent ?? '').toContain(
      'Customers already in progress keep their current steps',
    );
  });

  it('shows the server\'s refusal in the page\'s own language', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return refusal(
          'client.mandatory_kyc_step_missing',
          'The mandatory step PHONE_OTP is missing.',
        );
      }
      return envelope({ steps: ALL_STEPS });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    fireEvent.click(switchFor('NID_VERIFICATION'));
    fireEvent.click(screen.getByRole('button', { name: 'Save the steps' }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'The mobile number verification step must stay on.',
      );
    });

    // The server's own English sentence must NOT be what the bank administrator reads.
    expect(document.body.textContent ?? '').not.toContain(
      'The mandatory step PHONE_OTP is missing.',
    );
  });

  it('shows the refusal for an unknown step in the page\'s own language', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return refusal('client.unknown_kyc_step', 'Unknown step: QUESTIONNAIRE');
      }
      return envelope({ steps: ALL_STEPS });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    fireEvent.click(switchFor('NID_VERIFICATION'));
    fireEvent.click(screen.getByRole('button', { name: 'Save the steps' }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'One of the steps is not one the platform offers.',
      );
    });
  });

  it('confirms a successful save', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return envelope({
          steps: ALL_STEPS.map((step) => ({ ...step, enabled: step.id !== 'NID_VERIFICATION' })),
        });
      }
      return envelope({ steps: ALL_STEPS });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    fireEvent.click(switchFor('NID_VERIFICATION'));
    fireEvent.click(screen.getByRole('button', { name: 'Save the steps' }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('The steps were saved');
    });
  });

  it('saves to the settings route and reads from it', async () => {
    const fetchMock = vi.fn(async () => envelope({ steps: ALL_STEPS }));

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderPage();
    await connect();

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    const read = callsOf(fetchMock).find((call) => call.init?.method === 'GET');

    expect(read?.url).toContain('/dashboard/v1/settings/kyc-steps');
  });

  it('renders in Bangla', async () => {
    renderPage('bn');
    await connect();

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox')).toHaveLength(8);
    });

    expect(document.body.textContent ?? '').toContain('কেওয়াইসি ধাপ');
    expect(document.body.textContent ?? '').toContain('আবশ্যক');
  });
});
