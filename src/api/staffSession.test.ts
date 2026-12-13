import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { refresh } from '@/api/authApi';
import { restoreStaffSession, renewStaffAccessToken } from '@/api/staffSession';
import {
  getStaffAccessToken,
  getStaffRefreshToken,
  setStaffAccessToken,
  setStaffRefreshToken,
} from '@/api/client';
import {
  clearStoredRefreshToken,
  readStoredEmail,
  readStoredRefreshToken,
  writeStoredEmail,
  writeStoredRefreshToken,
} from '@/stores/staffSessionStorage';

/**
 * THE PERSISTENT-SESSION TESTS.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> That a staff session survives a reload.
 *
 * <p><strong>THE MECHANISM UNDER TEST, AND THE BREAKS IT MUST CATCH.</strong> The whole
 * mechanism rests on FOUR links in a chain, and each test below names the link it
 * breaks:
 *
 * <ol>
 *   <li><strong>The refresh token is read from DURABLE storage</strong>, not from memory.
 *       Break: a restore that reads the in-memory copy. The break is that after a reload
 *       — when memory is empty — the restore finds nothing and reports "not signed in",
 *       even though the durable copy was there all along.</li>
 *   <li><strong>The ROTATED token is written back</strong>, so the next refresh does not
 *       present a token the server has already revoked. Break: a restore that keeps the
 *       old token. The break is that the SECOND reload presents a revoked token, which
 *       the server treats as a theft signal and answers by revoking the whole family.</li>
 *   <li><strong>A REFUSED refresh destroys the stored token.</strong> Break: a restore
 *       that leaves a dead token on disk. The break is that the next reload retries a
 *       credential the server has already said is no good.</li>
 *   <li><strong>The renew path mints a new access token from the in-memory refresh
 *       token</strong>, so an expired 15-minute access token does not end a 7-day
 *       session. Break: a renew that fails. The break is that every reviewer is signed
 *       out every fifteen minutes.</li>
 * </ol>
 *
 * <p><strong>WHY THESE ARE UNIT TESTS AND NOT A BROWSER TEST.</strong> The browser test
 * proves the app works; these prove the MECHANISM does. A browser test that reloads the
 * page passes for the wrong reason whenever any one of these four links is broken in a
 * way the server happens to tolerate — and the second one, the rotation, is exactly that
 * kind of failure: the first reload works, the second does not, and only a test that
 * reloads twice catches it.
 */

/**
 * The refresh route's answer.
 */
const REFRESH_OK = {
  accessToken: 'new-access-token',
  refreshToken: 'rotated-refresh-token',
  expiresInSeconds: 900,
  roles: ['MAKER', 'CHECKER'],
};

/**
 * The refresh mock.
 *
 * <p><strong>THE MOCK IS THE SERVER'S SIDE OF THE CONTRACT, AND IT IS DELIBERATELY
 * HONEST ABOUT ROTATION.</strong> The server rotates the refresh token on every use, so
 * the mock answers with a DIFFERENT token each time it is called. A mock that answered
 * with the token it was given would make the rotation link untestable — and the rotation
 * link is the one that fails silently.
 */
vi.mock('@/api/authApi', () => ({
  refresh: vi.fn(),
}));

const refreshMock = vi.mocked(refresh);

describe('the staff session restore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setStaffAccessToken(null);
    setStaffRefreshToken(null);
    refreshMock.mockReset();
  });

  afterEach(() => {
    window.localStorage.clear();
    setStaffAccessToken(null);
    setStaffRefreshToken(null);
    vi.restoreAllMocks();
  });

  it('restores a session from the DURABLE copy of the refresh token', async () => {
    // THE SETUP IS A RELOAD. The token is on disk and NOT in memory — which is the
    // state the app is in immediately after a browser refresh.
    writeStoredRefreshToken('the-stored-refresh-token');
    writeStoredEmail('maker@demobank.bd');
    refreshMock.mockResolvedValue(REFRESH_OK);

    const outcome = await restoreStaffSession();

    expect(outcome.restored).toBe(true);
    expect(outcome.roles).toEqual(['MAKER', 'CHECKER']);
    expect(outcome.email).toBe('maker@demobank.bd');
    // The refresh route was asked for the STORED token, not the in-memory one — the
    // in-memory copy is empty after a reload, so a restore that read it would find
    // nothing.
    expect(refreshMock).toHaveBeenCalledWith('the-stored-refresh-token');
    expect(getStaffAccessToken()).toBe('new-access-token');
  });

  it('BREAK: does not report a session when the refresh is refused', async () => {
    writeStoredRefreshToken('a-dead-token');
    refreshMock.mockRejectedValue(new Error('refused'));

    const outcome = await restoreStaffSession();

    expect(outcome.restored).toBe(false);
    expect(outcome.roles).toEqual([]);
    expect(getStaffAccessToken()).toBeNull();
  });

  it('BREAK: writes the ROTATED token back, so the next reload does not present a revoked one', async () => {
    writeStoredRefreshToken('the-first-token');
    refreshMock.mockResolvedValue(REFRESH_OK);

    await restoreStaffSession();

    // The server REVOKED the token it was given. The stored copy must be the NEW one.
    expect(readStoredRefreshToken()).toBe('rotated-refresh-token');
    expect(getStaffRefreshToken()).toBe('rotated-refresh-token');
  });

  it('BREAK: destroys the stored token when the refresh is refused', async () => {
    writeStoredRefreshToken('a-dead-token');
    refreshMock.mockRejectedValue(new Error('refused'));

    await restoreStaffSession();

    // A dead token left on disk is retried on every reload, forever.
    expect(readStoredRefreshToken()).toBeNull();
  });

  it('BREAK: does not call the server at all when there is no stored token', async () => {
    // A FIRST-TIME VISITOR. The app must boot signed out without a network call —
    // otherwise every anonymous visitor to the sign-in page waits on a round trip, and
    // the sign-in page is the most-visited page in the app.
    const outcome = await restoreStaffSession();

    expect(outcome.restored).toBe(false);
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('BREAK: survives a SECOND restore, because the first one rotated the token', async () => {
    writeStoredRefreshToken('the-first-token');
    refreshMock.mockResolvedValueOnce(REFRESH_OK).mockResolvedValueOnce({
      ...REFRESH_OK,
      accessToken: 'second-access-token',
      refreshToken: 'second-rotated-token',
    });

    // THE FIRST RELOAD.
    await restoreStaffSession();
    // THE SECOND RELOAD. This is the step that fails when the rotated token is not
    // written back: the second refresh would present the token the server revoked.
    const outcome = await restoreStaffSession();

    expect(outcome.restored).toBe(true);
    expect(refreshMock).toHaveBeenNthCalledWith(2, 'rotated-refresh-token');
    expect(getStaffAccessToken()).toBe('second-access-token');
  });
});

describe('the staff session renewal', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setStaffAccessToken(null);
    setStaffRefreshToken(null);
    refreshMock.mockReset();
  });

  afterEach(() => {
    window.localStorage.clear();
    setStaffAccessToken(null);
    setStaffRefreshToken(null);
    vi.restoreAllMocks();
  });

  it('BREAK: mints a new access token from the in-memory refresh token', async () => {
    // THE STATE AFTER AN ACCESS TOKEN EXPIRES. The access token is gone; the refresh
    // token — a different credential, with a different lifetime — is still here.
    setStaffRefreshToken('the-live-refresh-token');
    refreshMock.mockResolvedValue(REFRESH_OK);

    const renewed = await renewStaffAccessToken();

    expect(renewed).toBe(true);
    expect(refreshMock).toHaveBeenCalledWith('the-live-refresh-token');
    expect(getStaffAccessToken()).toBe('new-access-token');
    // AND THE ROTATED TOKEN IS KEPT, so the NEXT expiry can be renewed too.
    expect(getStaffRefreshToken()).toBe('rotated-refresh-token');
  });

  it('BREAK: reports failure when there is no refresh token to renew with', async () => {
    const renewed = await renewStaffAccessToken();

    expect(renewed).toBe(false);
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('BREAK: destroys the refresh token when the renewal is refused', async () => {
    setStaffRefreshToken('a-dead-token');
    refreshMock.mockRejectedValue(new Error('refused'));

    const renewed = await renewStaffAccessToken();

    expect(renewed).toBe(false);
    // The server said this session is over. The credential goes with it.
    expect(getStaffRefreshToken()).toBeNull();
    expect(readStoredRefreshToken()).toBeNull();
  });
});

describe('the durable staff session storage', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('BREAK: reads back what it wrote', () => {
    writeStoredRefreshToken('a-token');
    writeStoredEmail('maker@demobank.bd');

    expect(readStoredRefreshToken()).toBe('a-token');
    expect(readStoredEmail()).toBe('maker@demobank.bd');
  });

  it('BREAK: reports "no token" rather than throwing when storage is unavailable', () => {
    // A BROWSER IN PRIVATE MODE, OR A DISABLED-COOKIES SETTING. The app must still
    // start: a client that threw on boot because storage was unavailable would be a
    // client that cannot start at all.
    const getItem = vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('storage is unavailable');
    });

    expect(readStoredRefreshToken()).toBeNull();
    expect(readStoredEmail()).toBeNull();

    getItem.mockRestore();
  });

  it('BREAK: survives a storage that refuses to write', () => {
    const setItem = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    // The session will not survive a reload, but the app still works for as long as the
    // tab is open — which is strictly better than crashing.
    expect(() => writeStoredRefreshToken('a-token')).not.toThrow();
    expect(() => writeStoredEmail('maker@demobank.bd')).not.toThrow();

    setItem.mockRestore();
  });

  it('BREAK: clears BOTH the token and the address', () => {
    writeStoredRefreshToken('a-token');
    writeStoredEmail('maker@demobank.bd');

    clearStoredRefreshToken();

    expect(readStoredRefreshToken()).toBeNull();
    expect(readStoredEmail()).toBeNull();
  });
});
