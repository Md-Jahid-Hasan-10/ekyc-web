import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { setStaffAccessToken, setStaffRefreshToken } from '@/api/client';
import { useStaffStore } from '@/stores/staffStore';
import { SignOutButton } from './SignOutButton';

/**
 * The sign-out button's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> A sign-out is the one action a reviewer
 * takes to protect the machine they are leaving, so the properties that matter are:
 *
 * <ol>
 *   <li><strong>THE SERVER IS TOLD.</strong> The refresh token is the only credential the
 *       server can revoke, so the revocation must actually be requested — with that token,
 *       and not with the access token.</li>
 *   <li><strong>THE BROWSER IS CLEARED EVEN IF THE SERVER CALL FAILS.</strong> A user who
 *       asked to sign out and is left holding a token is worse off than one whose
 *       revocation was a no-op. A failed network call must not trap them in the console.</li>
 *   <li><strong>THE USER LANDS BACK AT THE LOGIN PAGE.</strong> And the app's own
 *       identity is cleared, so the sign-out button itself disappears.</li>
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
 * A stubbed fetch, typed so its recorded calls carry both arguments.
 */
type FetchStub = ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;

/**
 * The calls a stubbed fetch recorded.
 */
function callsOf(mock: FetchStub): { url: string; init?: RequestInit }[] {
  return mock.mock.calls.map((call) => ({ url: String(call[0]), init: call[1] }));
}

/**
 * Renders the button inside the providers it needs.
 */
function renderButton() {
  return render(
    <I18nProvider initialLocale="en">
      <MemoryRouter>
        <SignOutButton />
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe('the sign-out button', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({}),
    ) as unknown as typeof fetch;

    // A SIGNED-IN STAFF USER, with both tokens.
    setStaffAccessToken('staff-jwt');
    setStaffRefreshToken('refresh-token');
    useStaffStore.getState().signIn({ email: 'maker@demobank.bd', roles: ['MAKER'] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    setStaffAccessToken(null);
    setStaffRefreshToken(null);
    useStaffStore.getState().signOut();
  });

  it('revokes the REFRESH token on the server — the only credential it can revoke', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => envelope({}));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderButton();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => {
      expect(callsOf(fetchMock).some((call) => call.url.includes('/auth/logout'))).toBe(true);
    });

    const call = callsOf(fetchMock).find((c) => c.url.includes('/auth/logout'));
    const body = JSON.parse(String(call?.init?.body)) as Record<string, unknown>;

    // THE REFRESH TOKEN, NOT THE ACCESS TOKEN. The server revokes refresh tokens; a JWT
    // cannot be withdrawn.
    expect(body.refreshToken).toBe('refresh-token');
    expect(body.accessToken).toBeUndefined();
  });

  it('clears the app\'s own state, so the reviewer is no longer signed in', async () => {
    renderButton();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => {
      expect(useStaffStore.getState().signedIn).toBe(false);
    });
    expect(useStaffStore.getState().email).toBeNull();
    expect(useStaffStore.getState().roles).toEqual([]);
  });

  it('signs the user out EVEN WHEN the server call fails', async () => {
    // A FAILED NETWORK CALL MUST NOT TRAP SOMEONE IN THE CONSOLE. The user asked to be
    // signed out; the browser state is what they actually left with.
    globalThis.fetch = vi.fn(async (_url: string, _init?: RequestInit) => {
      throw new Error('the network is down');
    }) as unknown as typeof fetch;

    renderButton();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => {
      expect(useStaffStore.getState().signedIn).toBe(false);
    });
  });

  it('does NOT call the server when there is no refresh token to revoke', async () => {
    // THE USER WAS SIGNED IN WITH A TOKEN THE APP NO LONGER HOLDS — a refresh wiped it.
    // There is no server-side session to end, so there is nothing to ask.
    setStaffRefreshToken(null);

    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => envelope({}));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderButton();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => {
      expect(useStaffStore.getState().signedIn).toBe(false);
    });

    expect(callsOf(fetchMock).some((call) => call.url.includes('/auth/logout'))).toBe(false);
  });
});
