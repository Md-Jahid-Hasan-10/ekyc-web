import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { StrictMode } from 'react';
import { I18nProvider } from '@/i18n';
import { HandoffPage } from './HandoffPage';
import { useSessionStore } from '@/stores/sessionStore';
import * as verifyApi from '@/api/verifyApi';
import type { HandoffExchangeResponse } from '@/api/verifyApi';

/**
 * The handoff page's test.
 *
 * <p><strong>WHY THIS PAGE IS TESTED AT ALL.</strong> Because it is the ONE place in the
 * app that performs a single-use, one-shot exchange, and a one-shot exchange is the
 * easiest thing in the codebase to get wrong: it looks correct until the component is
 * mounted twice.
 *
 * <p><strong>THE DEFECT THIS FILE EXISTS FOR.</strong> The handoff code is single-use —
 * the server refuses a second exchange with 422 {@code session.invalid_handoff_code} —
 * and React's StrictMode mounts every component twice in development. So the exchange
 * ran twice, the second attempt failed, and the customer saw "কিছু একটা সমস্যা হয়েছে।
 * আবার চেষ্টা করুন।" instead of the journey. Measured on 11 Dec 2026 against the running
 * stack: the exchange was sent twice, and the page showed that error.
 *
 * <p><strong>WHY THE TEST RENDERS INSIDE {@link StrictMode}.</strong> A test that does
 * not mount twice cannot see the defect. StrictMode is what the app ships in, and it is
 * what makes React run the effect twice — so the test runs it the way the app does.
 *
 * <p><strong>WHY EACH TEST USES ITS OWN CODE.</strong> The page remembers the codes it
 * has exchanged in a module-level map, because that map is what makes the exchange
 * happen once. So a second test with the SAME code would find the exchange already
 * spent and would prove nothing. Each test uses a distinct code, and the codes are
 * unique to this file.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * A successful exchange.
 */
function exchangeResponse(code: string): HandoffExchangeResponse {
  return {
    sessionToken: `token-for-${code}`,
    phoneLastDigits: '5678',
    session: {
      sessionId: `session-for-${code}`,
      customerReference: `REF-${code}`,
      status: 'IN_PROGRESS',
      currentStep: null,
      currentStepIndex: 0,
      expiresAt: '2026-12-12T02:30:00.000Z',
      createdAt: '2026-12-11T02:30:00.000Z',
    },
  };
}

/**
 * Renders the handoff page inside StrictMode, with the given code in the query string.
 *
 * @param code the handoff code
 * @param onNavigate records the path the app navigates to
 */
function renderHandoff(code: string, onNavigate?: (path: string) => void) {
  return render(
    <StrictMode>
      <I18nProvider>
        <MemoryRouter initialEntries={[`/flow/session-1?code=${code}`]}>
          <Routes>
            <Route path="/flow/:sessionId" element={<HandoffPage />} />
            <Route
              path="/flow"
              element={
                <div>
                  <span>the journey</span>
                  <Location onNavigate={onNavigate} />
                </div>
              }
            />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </StrictMode>,
  );
}

/**
 * Records where the app navigated to.
 */
function Location({ onNavigate }: { onNavigate?: (path: string) => void }) {
  const location = useLocation();
  onNavigate?.(location.pathname);
  return null;
}

describe('the handoff page', () => {
  it('exchanges the handoff code ONCE, even under StrictMode', async () => {
    const exchange = vi
      .spyOn(verifyApi, 'exchangeHandoff')
      .mockResolvedValue(exchangeResponse('CODE-ONCE'));

    renderHandoff('CODE-ONCE');

    await waitFor(() => {
      expect(exchange).toHaveBeenCalledTimes(1);
    });
  });

  it('takes the customer to the journey', async () => {
    vi.spyOn(verifyApi, 'exchangeHandoff').mockResolvedValue(exchangeResponse('CODE-GO'));

    renderHandoff('CODE-GO');

    // THE JOURNEY IS REACHED. This is what the customer was NOT shown before the fix:
    // the second exchange failed and the page showed a generic error instead.
    await waitFor(() => {
      expect(screen.getByText('the journey')).toBeInTheDocument();
    });
  });

  it('sends the code from the URL', async () => {
    const exchange = vi
      .spyOn(verifyApi, 'exchangeHandoff')
      .mockResolvedValue(exchangeResponse('CODE-SENT'));

    renderHandoff('CODE-SENT');

    await waitFor(() => {
      expect(exchange).toHaveBeenCalledWith({ handoffCode: 'CODE-SENT' });
    });
  });

  it('does not ask for a code that is not in the URL', async () => {
    const exchange = vi
      .spyOn(verifyApi, 'exchangeHandoff')
      .mockResolvedValue(exchangeResponse('CODE-ABSENT'));

    render(
      <StrictMode>
        <I18nProvider>
          <MemoryRouter initialEntries={['/flow/session-1']}>
            <Routes>
              <Route path="/flow/:sessionId" element={<HandoffPage />} />
            </Routes>
          </MemoryRouter>
        </I18nProvider>
      </StrictMode>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    expect(exchange).not.toHaveBeenCalled();
  });

  it('shows the error when the exchange fails, and does not retry', async () => {
    const exchange = vi
      .spyOn(verifyApi, 'exchangeHandoff')
      .mockRejectedValue(new Error('refused'));

    renderHandoff('CODE-FAILS');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    // THE FAILED ATTEMPT IS NOT RETRIED. The code is either invalid or already spent,
    // so a retry would fail again — and the customer would be shown a second, different
    // failure instead of the first one.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(exchange).toHaveBeenCalledTimes(1);
  });

  it('puts the session in the store so the journey can use it', async () => {
    vi.spyOn(verifyApi, 'exchangeHandoff').mockResolvedValue(exchangeResponse('CODE-STORE'));

    renderHandoff('CODE-STORE');

    await waitFor(() => {
      expect(useSessionStore.getState().sessionId).toBe('session-for-CODE-STORE');
    });
    expect(useSessionStore.getState().status).toBe('IN_PROGRESS');
    expect(useSessionStore.getState().phoneLastDigits).toBe('5678');
  });
});
