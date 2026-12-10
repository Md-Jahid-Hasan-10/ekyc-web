import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  CLIENT_ERROR_CODES,
  NetworkError,
  TimeoutError,
  apiRequest,
  parseRetryAfter,
  setStaffAccessToken,
  setUnauthorizedHandler,
} from './client';
import { setSessionToken } from '@/stores/sessionStore';

/**
 * The tests for the HTTP client.
 *
 * <p><strong>Why the fetch is stubbed at the network boundary rather than at the client
 * boundary.</strong> The thing under test IS the client — its envelope unwrapping, its
 * error mapping, its timeout, its correlation id. Stubbing {@code apiRequest} would test
 * the test. So the stub sits BELOW the client, at {@code globalThis.fetch}, and every
 * assertion is about what the client did with the bytes it was given.
 *
 * <p><strong>Why each test asserts on a behaviour, not on a call count.</strong> "The
 * error code is X" is a behaviour. "fetch was called once" is a fact about the
 * implementation that a refactor would break without breaking anything.
 */

/** A minimal envelope builder. */
function envelope<T>(data: T | undefined, requestId = 'req-1') {
  return { data, error: undefined, requestId };
}

/** A minimal error envelope. */
function errorEnvelope(code: string, message: string, details: Record<string, unknown> = {}) {
  return { data: undefined, error: { code, message, details }, requestId: 'req-err' };
}

/**
 * Replaces global fetch with a stub that returns the given responses in order.
 *
 * <p>A queued item that is a {@link Response} is returned; anything else is THROWN. The
 * thrown value is not restricted to {@link Error} — an abort is a {@link DOMException},
 * and {@code DOMException} does not extend {@code Error}, so an {@code instanceof Error}
 * check here would silently reclassify an abort as a successful response.
 */
function stubFetch(responses: Array<Response | unknown>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let index = 0;

  const mock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = responses[index];
    index += 1;
    if (next === undefined) {
      throw new Error('the stub ran out of responses');
    }
    if (next instanceof Response) {
      return next;
    }
    throw next;
  });

  vi.stubGlobal('fetch', mock);
  return calls;
}

/** Builds a Response carrying a JSON envelope. */
function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedHandler(null);
});

describe('apiRequest — the envelope', () => {
  it('returns the data field on success', async () => {
    stubFetch([jsonResponse(200, envelope({ sessionId: 'session-1' }))]);

    const result = await apiRequest<{ sessionId: string }>({ path: '/verify/v1/session' });

    expect(result).toEqual({ sessionId: 'session-1' });
  });

  it('throws an ApiError carrying the code, message and details on a failure envelope', async () => {
    stubFetch([
      jsonResponse(422, errorEnvelope('validation.failed', 'the code is wrong', { field: 'otp' })),
    ]);

    const caught = await apiRequest({ path: '/verify/v1/steps/PHONE_OTP' }).catch(
      (error: unknown) => error,
    );

    expect(caught).toBeInstanceOf(ApiError);
    const apiError = caught as ApiError;
    expect(apiError.code).toBe('validation.failed');
    expect(apiError.message).toBe('the code is wrong');
    expect(apiError.details).toEqual({ field: 'otp' });
    expect(apiError.status).toBe(422);
  });

  it('rejects a response that is neither data nor an error', async () => {
    stubFetch([jsonResponse(200, { requestId: 'req-1' })]);

    const caught = await apiRequest({ path: '/verify/v1/session' }).catch(
      (error: unknown) => error,
    );

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).code).toBe(CLIENT_ERROR_CODES.malformed);
  });

  it('rejects a response that is not JSON at all', async () => {
    stubFetch([new Response('<html>gateway error</html>', { status: 502 })]);

    const caught = await apiRequest({ path: '/verify/v1/session' }).catch(
      (error: unknown) => error,
    );

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).code).toBe(CLIENT_ERROR_CODES.malformed);
  });

  it('is a real instanceof — the prototype chain survives', async () => {
    // Without the explicit setPrototypeOf, a compiled-to-ES5 Error subclass breaks
    // `instanceof`, and every `catch (e) { if (e instanceof ApiError) }` in the app
    // silently takes the wrong branch.
    stubFetch([jsonResponse(400, errorEnvelope('bad.request', 'nope'))]);

    const caught = await apiRequest({ path: '/x' }).catch((error: unknown) => error);

    expect(caught instanceof ApiError).toBe(true);
    expect(caught instanceof Error).toBe(true);
  });
});

describe('apiRequest — the correlation id', () => {
  it('sends one on every request', async () => {
    const calls = stubFetch([jsonResponse(200, envelope({ ok: true }))]);

    await apiRequest({ path: '/verify/v1/session' });

    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['X-Correlation-Id']).toBeDefined();
    expect(headers['X-Correlation-Id']?.length ?? 0).toBeGreaterThan(0);
  });

  it('sends the one it was given, unchanged', async () => {
    const calls = stubFetch([jsonResponse(200, envelope({ ok: true }))]);

    await apiRequest({ path: '/verify/v1/session', correlationId: 'trace-me' });

    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['X-Correlation-Id']).toBe('trace-me');
  });

  it('reports the id the server echoed back, not the one it was sent', async () => {
    // A server that replaces the id — because ours was malformed, say — must be reported
    // faithfully, or the customer's quoted id does not match the server's log. The
    // response header is read first; the envelope's requestId is the fallback.
    stubFetch([
      jsonResponse(
        500,
        errorEnvelope('server.boom', 'boom', {}),
        { 'X-Correlation-Id': 'server-id' },
      ),
    ]);

    const caught = await apiRequest({ path: '/x' }).catch((error: unknown) => error);

    expect((caught as ApiError).requestId).toBe('server-id');
  });

  it('falls back to the envelope requestId when the header is absent', async () => {
    stubFetch([jsonResponse(500, errorEnvelope('server.boom', 'boom'))]);

    const caught = await apiRequest({ path: '/x' }).catch((error: unknown) => error);

    expect((caught as ApiError).requestId).toBe('req-err');
  });
});

describe('apiRequest — the token', () => {
  it('attaches the session token in X-Session-Token, not in Authorization', async () => {
    // THE HEADER IS THE CONTRACT. The API's `JwtAuthenticationFilter` reads the customer
    // credential from `X-Session-Token` and NEVER from `Authorization` — a staff JWT and a
    // customer session must not be interchangeable. Sending the session token as
    // `Authorization: Bearer` produced a 401 on every customer route with a perfectly
    // valid token. Measured 09 Dec 2026 against the running API.
    const calls = stubFetch([jsonResponse(200, envelope({ ok: true }))]);
    setSessionToken('session-token-value');

    await apiRequest({ path: '/verify/v1/session', auth: 'session' });

    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['X-Session-Token']).toBe('session-token-value');
    expect(headers['Authorization']).toBeUndefined();
  });

  it('attaches the staff token for the staff context', async () => {
    const calls = stubFetch([jsonResponse(200, envelope({ ok: true }))]);
    setStaffAccessToken('staff-token-value');

    await apiRequest({ path: '/api/v1/cases', auth: 'staff' });

    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer staff-token-value');
  });

  it('sends no Authorization header when the context is none', async () => {
    const calls = stubFetch([jsonResponse(200, envelope({ ok: true }))]);

    await apiRequest({ path: '/api/v1/sessions/exchange', auth: 'none' });

    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['Authorization']).toBeUndefined();
    expect(headers['X-Session-Token']).toBeUndefined();
  });

  it('never sends the staff token to a session endpoint', async () => {
    // The two token kinds are held separately precisely so they cannot be sent
    // interchangeably. A session request with only a staff token must be unauthenticated,
    // not authenticated as the staff user.
    const calls = stubFetch([jsonResponse(200, envelope({ ok: true }))]);
    setStaffAccessToken('staff-token-value');

    await apiRequest({ path: '/verify/v1/session', auth: 'session' });

    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers['Authorization']).toBeUndefined();
    expect(headers['X-Session-Token']).toBeUndefined();
  });

  it('does not send cookies', async () => {
    const calls = stubFetch([jsonResponse(200, envelope({ ok: true }))]);

    await apiRequest({ path: '/verify/v1/session', auth: 'session' });

    expect(calls[0]?.init.credentials).toBe('omit');
  });
});

describe('apiRequest — the 401 handler', () => {
  it('clears the session token and calls the handler', async () => {
    stubFetch([jsonResponse(401, errorEnvelope('auth.expired', 'expired'))]);
    setSessionToken('session-token-value');

    const seen: string[] = [];
    setUnauthorizedHandler((context) => seen.push(context));

    await apiRequest({ path: '/verify/v1/session', auth: 'session' }).catch(() => undefined);

    // The token is cleared BEFORE the handler runs, so the handler cannot read a token
    // the server has already refused.
    expect(seen).toEqual(['session']);
    expect(
      (await import('@/stores/sessionStore')).getSessionToken(),
    ).toBeNull();
  });

  it('does not call the handler when the caller opted out', async () => {
    stubFetch([jsonResponse(401, errorEnvelope('auth.expired', 'expired'))]);

    const seen: string[] = [];
    setUnauthorizedHandler((context) => seen.push(context));

    await apiRequest({
      path: '/api/v1/auth/refresh',
      auth: 'staff',
      skipUnauthorizedHandler: true,
    }).catch(() => undefined);

    expect(seen).toEqual([]);
  });

  it('does not call the handler for an UNAUTHENTICATED request', async () => {
    stubFetch([jsonResponse(401, errorEnvelope('auth.invalid_credentials', 'nope'))]);

    const seen: string[] = [];
    setUnauthorizedHandler((context) => seen.push(context));

    // THE REFUSED INVITATION. This request carries no credential, so there is no token
    // to clear and nobody to sign in again — but a refused invitation answers 401, and
    // the handler's fallback branch used to treat every non-customer 401 as a staff
    // 401. The result was that a bank administrator who typed a stale invitation code
    // was navigated AWAY from the sign-up page and never saw the message saying their
    // code was wrong.
    await apiRequest({
      path: '/api/v1/auth/accept-invite',
      method: 'POST',
      body: { invitationToken: 'a-stale-code', password: 'a-long-enough-password' },
      auth: 'none',
    }).catch(() => undefined);

    // The handler does not fire. The error still propagates, so the page can show it.
    expect(seen).toEqual([]);
  });
});

describe('apiRequest — the 429 retry', () => {
  it('retries after the Retry-After delay', async () => {
    const calls = stubFetch([
      jsonResponse(429, errorEnvelope('rate.limited', 'slow down'), { 'Retry-After': '0' }),
      jsonResponse(200, envelope({ ok: true })),
    ]);

    const result = await apiRequest<{ ok: boolean }>({ path: '/verify/v1/session' });

    expect(result).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
  });

  it('gives up after the retry budget and throws the rate-limit error', async () => {
    stubFetch([
      jsonResponse(429, errorEnvelope('rate.limited', 'slow down'), { 'Retry-After': '0' }),
      jsonResponse(429, errorEnvelope('rate.limited', 'slow down'), { 'Retry-After': '0' }),
      jsonResponse(429, errorEnvelope('rate.limited', 'slow down'), { 'Retry-After': '0' }),
    ]);

    const caught = await apiRequest({
      path: '/verify/v1/session',
      maxRetries: 2,
    }).catch((error: unknown) => error);

    expect((caught as ApiError).code).toBe('rate.limited');
  });

  it('honours maxRetries: 0 by not retrying at all', async () => {
    const calls = stubFetch([
      jsonResponse(429, errorEnvelope('rate.limited', 'slow down'), { 'Retry-After': '0' }),
    ]);

    await apiRequest({ path: '/verify/v1/session', maxRetries: 0 }).catch(() => undefined);

    expect(calls).toHaveLength(1);
  });
});

describe('apiRequest — the network failure', () => {
  it('raises a NetworkError when the request never reached the server', async () => {
    stubFetch([new TypeError('Failed to fetch')]);

    const caught = await apiRequest({ path: '/verify/v1/session' }).catch(
      (error: unknown) => error,
    );

    expect(caught).toBeInstanceOf(NetworkError);
    expect(caught).not.toBeInstanceOf(ApiError);
  });

  it('raises a TimeoutError when the request took too long', async () => {
    const abortError = new DOMException('The operation was aborted.', 'AbortError');
    stubFetch([abortError]);

    const caught = await apiRequest({ path: '/verify/v1/session' }).catch(
      (error: unknown) => error,
    );

    expect(caught).toBeInstanceOf(TimeoutError);
    expect((caught as TimeoutError).message).toContain('timed out');
  });
});

describe('parseRetryAfter', () => {
  it('reads a number of seconds', () => {
    expect(parseRetryAfter('30')).toBe(30_000);
  });

  it('reads an HTTP date', () => {
    const when = new Date(Date.now() + 5_000).toUTCString();
    const parsed = parseRetryAfter(when);

    expect(parsed).not.toBeNull();
    // The HTTP date has second granularity, so the delay is up to a second out.
    expect(parsed).toBeGreaterThan(3_000);
    expect(parsed).toBeLessThanOrEqual(6_000);
  });

  it('returns null for an absent or unparseable header', () => {
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter('soon')).toBeNull();
  });

  it('never returns a negative delay for a date in the past', () => {
    const past = new Date(Date.now() - 60_000).toUTCString();
    expect(parseRetryAfter(past)).toBe(0);
  });
});
