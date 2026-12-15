import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@/i18n';
import { WebhookConfigPage } from './WebhookConfigPage';

/**
 * THE TENANT ADMINISTRATOR'S WEBHOOK CONFIGURATION PAGE.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> Four things, and the first two are the
 * ones that matter most.
 *
 * <ol>
 *   <li><strong>THE SECRET IS NEVER IN THE PAGE, AND NEVER IN A REQUEST.</strong> The API
 *       does not return the secret, so the field starts empty — and an empty field means
 *       "leave it alone", NOT "erase it". A save that sent an empty string would tell the
 *       server to erase the tenant's signing secret, and every delivery after it would be
 *       signed with nothing. So the assertion is on the REQUEST BODY: the save must carry
 *       no secret at all unless the administrator typed one.</li>
 *   <li><strong>A ROTATED SECRET IS SHOWN ONCE, AND IT IS THE ONLY TIME.</strong> The
 *       rotation is the one route that returns a secret, and the page shows it in a notice
 *       the administrator can act on.</li>
 *   <li><strong>A REFUSED URL IS EXPLAINED IN THE BANK'S WORDS.</strong> The server's code
 *       is a developer's; the page says what the administrator has to fix.</li>
 *   <li><strong>A DELIVERED DELIVERY CANNOT BE RETRIED.</strong> Retrying it would send
 *       the bank the same verdict twice, and a bank that acts on both opens two
 *       accounts.</li>
 * </ol>
 */

/**
 * The configuration, as the server returns it.
 */
function config(overrides: Record<string, unknown> = {}) {
  return {
    enabled: false,
    url: 'https://api.bank.example/ekyc/events',
    endpointId: '11111111-1111-1111-1111-111111111111',
    endpointStatus: 'ACTIVE',
    secretConfigured: true,
    subscribedEvent: 'ekyc.accepted',
    lastSuccessAt: null,
    lastFailureAt: null,
    successCount: 0,
    failureCount: 0,
    ...overrides,
  };
}

/**
 * One delivery, as the server returns it.
 */
function delivery(overrides: Record<string, unknown> = {}) {
  return {
    id: '22222222-2222-2222-2222-222222222222',
    eventId: '33333333-3333-3333-3333-333333333333',
    eventType: 'ekyc.accepted',
    status: 'FAILED',
    attemptCount: 3,
    lastAttemptAt: '2026-12-07T10:00:00Z',
    nextAttemptAt: '2026-12-07T10:05:00Z',
    httpStatus: 500,
    error: 'the receiving API answered 500',
    endpointUrl: 'https://api.bank.example/ekyc/events',
    correlationId: null,
    createdAt: '2026-12-07T09:59:00Z',
    updatedAt: '2026-12-07T10:00:00Z',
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
 * Renders the page with a fresh query client.
 */
function renderPage(locale: 'en' | 'bn' = 'en') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <I18nProvider initialLocale={locale}>
      <QueryClientProvider client={queryClient}>
        <WebhookConfigPage />
      </QueryClientProvider>
    </I18nProvider>,
  );
}

/**
 * The body of a recorded request.
 *
 * <p><strong>A MOCK'S RECORDED CALL IS AN ARRAY, NOT AN OBJECT.</strong> The init is at
 * index 1 — reading {@code call.init} returns undefined, the body parses as {@code {}}, and
 * every assertion about the body is vacuously true against an empty object.
 *
 * @param call one entry of the mock's recorded calls
 * @returns the parsed request body
 */
function bodyOf(call: [string, RequestInit?] | undefined): Record<string, unknown> {
  return JSON.parse(String(call?.[1]?.body ?? '{}')) as Record<string, unknown>;
}

/**
 * The recorded calls to one route.
 *
 * @param fetchStub the stub
 * @param fragment  the route fragment
 * @returns the matching calls
 */
function callsTo(fetchStub: FetchStub, fragment: string): [string, RequestInit?][] {
  return fetchStub.mock.calls.filter((call) => call[0].includes(fragment));
}

describe('the tenant administrator\'s webhook configuration', () => {
  let fetchStub: FetchStub;

  beforeEach(() => {
    fetchStub = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
      (url: string, init?: RequestInit) => {
        if (init?.method === 'POST' && url.includes('/secret/rotate')) {
          return Promise.resolve(
            envelope({
              secret: 'whsec_rotated_the_new_secret',
              mask: 'whsec_…cret',
              rotatedAt: '2026-12-07T10:00:00Z',
            }),
          );
        }
        if (init?.method === 'POST' && url.includes('/retry')) {
          return Promise.resolve(envelope(delivery({ status: 'PENDING', attemptCount: 4 })));
        }
        if (init?.method === 'PUT') {
          return Promise.resolve(envelope(config({ enabled: true })));
        }
        if (url.includes('/deliveries')) {
          return Promise.resolve(
            envelope({ deliveries: [delivery()], limit: 50, offset: 0 }),
          );
        }
        return Promise.resolve(envelope(config()));
      },
    );
    vi.stubGlobal('fetch', fetchStub);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the SAVED url, and NEVER a secret', async () => {
    renderPage();

    // THE URL IS THE SERVER'S. The administrator's draft follows it.
    await waitFor(() => {
      expect(screen.getByLabelText('Webhook URL')).toHaveValue(
        'https://api.bank.example/ekyc/events',
      );
    });

    // AND THE SECRET FIELD IS EMPTY — the API never sends one, so there is nothing to
    // show. A field full of dots would look like a secret and not be one.
    expect(screen.getByLabelText('Signing secret')).toHaveValue('');
  });

  it('a SAVE carries NO secret when the administrator typed none', async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByLabelText('Webhook URL')).toHaveValue(
        'https://api.bank.example/ekyc/events',
      );
    });

    await user.click(screen.getByRole('button', { name: 'Save configuration' }));

    await waitFor(() => {
      const saves = callsTo(fetchStub, '/dashboard/v1/settings/webhook').filter(
        (call) => call[1]?.method === 'PUT',
      );
      expect(saves).toHaveLength(1);
    });

    const saves = callsTo(fetchStub, '/dashboard/v1/settings/webhook').filter(
      (call) => call[1]?.method === 'PUT',
    );

    expect(saves).toHaveLength(1);

    const body = bodyOf(saves[0]);

    // THE LOAD-BEARING ASSERTION. An empty secret must be sent as NULL — "leave it
    // alone" — and never as an empty string, which the server would read as "erase it".
    expect(body).toHaveProperty('secret', null);
    expect(body).not.toHaveProperty('secret', '');
    expect(body).toHaveProperty('url', 'https://api.bank.example/ekyc/events');
  });

  it('a SAVE carries the secret when the administrator typed one', async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByLabelText('Signing secret')).toBeEnabled();
    });

    await user.type(screen.getByLabelText('Signing secret'), 'whsec_typed_by_hand');
    await user.click(screen.getByRole('button', { name: 'Save configuration' }));

    await waitFor(() => {
      const saves = callsTo(fetchStub, '/dashboard/v1/settings/webhook').filter(
        (call) => call[1]?.method === 'PUT',
      );
      expect(saves).toHaveLength(1);
    });

    const saves = callsTo(fetchStub, '/dashboard/v1/settings/webhook').filter(
      (call) => call[1]?.method === 'PUT',
    );

    expect(bodyOf(saves[0])).toHaveProperty('secret', 'whsec_typed_by_hand');
  });

  it('the ROTATION shows the new secret ONCE, and the page says so', async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Rotate secret' })).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: 'Rotate secret' }));

    // THE SECRET IS SHOWN. This is the ONE time it is ever shown — the bank has to be
    // given it, and the platform will not show it again.
    await waitFor(() => {
      expect(screen.getByText('whsec_rotated_the_new_secret')).toBeInTheDocument();
    });

    expect(screen.getByText(/only time the platform will show it/i)).toBeInTheDocument();
  });

  it('the ROTATION is its OWN route, and it sends NO secret in the body', async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Rotate secret' })).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: 'Rotate secret' }));

    await waitFor(() => {
      expect(callsTo(fetchStub, '/secret/rotate')).toHaveLength(1);
    });

    const rotation = callsTo(fetchStub, '/secret/rotate')[0];

    expect(rotation).toBeDefined();
    expect(rotation?.[1]?.method).toBe('POST');
    // THE NEW SECRET IS THE SERVER'S TO MAKE. The body carries nothing — a secret in
    // the request would be a secret in the browser's network tab.
    expect(bodyOf(rotation)).toEqual({});
  });

  it('a REFUSED url is explained in the bank\'s words, not in a code', async () => {
    fetchStub.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return Promise.resolve(
          refusal(
            'WEBHOOK_URL_PRIVATE_NETWORK',
            'The webhook URL points at a private network address.',
          ),
        );
      }
      if (url.includes('/deliveries')) {
        return Promise.resolve(envelope({ deliveries: [], limit: 50, offset: 0 }));
      }
      return Promise.resolve(envelope(config()));
    });

    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save configuration' })).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: 'Save configuration' }));

    // THE BANK IS TOLD WHAT TO FIX. The server's code is a developer's; the message on
    // the page is the administrator's.
    await waitFor(() => {
      expect(
        screen.getByText(/will not deliver to that address/i),
      ).toBeInTheDocument();
    });

    expect(screen.queryByText(/WEBHOOK_URL_PRIVATE_NETWORK/)).toBeNull();
  });

  it('the LOG shows the delivery\'s FACTS, and offers a retry for the failed one', async () => {
    renderPage();

    await waitFor(() => {
      expect(
        screen.getByText('33333333-3333-3333-3333-333333333333'),
      ).toBeInTheDocument();
    });

    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('500')).toBeInTheDocument();
    expect(screen.getByText('the receiving API answered 500')).toBeInTheDocument();

    // AND A RETRY IS OFFERED — this delivery was not accepted by the bank.
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });

  it('a DELIVERED delivery is NOT offered a retry', async () => {
    fetchStub.mockImplementation((url: string) => {
      if (url.includes('/deliveries')) {
        return Promise.resolve(
          envelope({
            deliveries: [delivery({ status: 'DELIVERED', httpStatus: 200, error: null })],
            limit: 50,
            offset: 0,
          }),
        );
      }
      return Promise.resolve(envelope(config()));
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Delivered')).toBeInTheDocument();
    });

    // THE LOAD-BEARING ASSERTION. Retrying a delivery the bank already accepted would
    // send the bank the same verdict a second time, and a bank that acts on both opens
    // two accounts.
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });

  it('a RETRY is a request to the WORKER, and it names the delivery', async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(callsTo(fetchStub, '/retry')).toHaveLength(1);
    });

    // THE BROWSER IS NOT INVOLVED IN THE DELIVERY. The retry is handed to the worker,
    // which makes the call from its own credentials on its next sweep.
    expect(callsTo(fetchStub, '/retry')[0]?.[0]).toContain(
      '22222222-2222-2222-2222-222222222222',
    );
  });

  it('the API DOCUMENTATION is on the page', async () => {
    renderPage();

    // The bank needs to know what it is about to receive, and the administrator needs
    // to know what they are promising — so the documentation is not a separate page the
    // administrator might never open.
    await waitFor(() => {
      expect(screen.getByText(/when the platform calls your endpoint/i)).toBeInTheDocument();
    });
  });
});
