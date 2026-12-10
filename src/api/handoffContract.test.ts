import { afterEach, describe, expect, it, vi } from 'vitest';
import { exchangeHandoff } from './verifyApi';

/**
 * The handoff exchange — the client's half of the contract.
 *
 * <p><strong>WHY THIS TEST EXISTS, AND WHY THE GAP GOT THROUGH.</strong> The customer
 * journey's first call was broken in TWO ways at once, and neither was caught:
 *
 * <ol>
 *   <li>the client posted to {@code /verify/v1/handoff}, a route the server never
 *       implemented — the server's route is {@code POST /api/v1/sessions/exchange};</li>
 *   <li>the client read {@code sessionId} and {@code customerReference} as TOP-LEVEL
 *       fields, while the server nests them under a {@code session} object.</li>
 * </ol>
 *
 * <p>The gap survived because every existing test was blind to it in the same way. The
 * only test that mentioned the path was {@code client.test.ts}'s header test, which
 * stubs {@code fetch} and asserts which headers are attached — it never checks that the
 * path RESOLVES. And the response shape was never exercised at all: {@code exchangeHandoff}
 * had no test, so nothing ever read its answer.
 *
 * <p><strong>THE FIXTURE HERE IS THE SERVER'S REAL ANSWER.</strong> It is written in the
 * server's shape — {@code {sessionToken, session: {...}}} — because a fixture written in
 * the client's shape would reproduce the exact blind spot that let the gap through: the
 * test would hand the client its own vocabulary and pass whether or not the translation
 * worked.
 *
 * <p>The API's own {@code SessionContractIT} is the server's half of this pair.
 */
describe('the handoff exchange', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** The server's real answer, in the server's real shape. */
  const SERVER_ANSWER = {
    sessionToken: 'session-token-value',
    session: {
      sessionId: '38b9d622-3435-488a-b188-96c99ff5c9ee',
      customerReference: 'cust-1796898199',
      status: 'IN_PROGRESS',
      currentStep: null,
      currentStepIndex: 0,
      configVersionId: 'a9ea8435-db5f-48a9-9b06-115d4a153abc',
      expiresAt: '2026-12-11T10:23:19.684221Z',
      createdAt: '2026-12-10T10:23:19.684221Z',
    },
  };

  it('posts to the route the server implements', async () => {
    const calls: Array<{ url: string }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        calls.push({ url: String(url) });
        return new Response(
          JSON.stringify({ data: SERVER_ANSWER, error: undefined, requestId: 'req-1' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }),
    );

    await exchangeHandoff({ handoffCode: 'the-code' });

    // THE ROUTE IS THE POINT. The old path was /verify/v1/handoff, which the server
    // does not implement — it answered 401 because the session-token filter demands a
    // token on every /verify/v1/ route, so the request never reached a handler.
    expect(calls[0]?.url).toContain('/api/v1/sessions/exchange');
  });

  it('reads the session id and the customer reference out of the nested session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ data: SERVER_ANSWER, error: undefined, requestId: 'req-1' }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );

    const response = await exchangeHandoff({ handoffCode: 'the-code' });

    // The token is a SIBLING of the session, not a field of it.
    expect(response.sessionToken).toBe('session-token-value');
    expect(response.session.sessionId).toBe('38b9d622-3435-488a-b188-96c99ff5c9ee');
    expect(response.session.customerReference).toBe('cust-1796898199');
    expect(response.session.status).toBe('IN_PROGRESS');
  });
});
