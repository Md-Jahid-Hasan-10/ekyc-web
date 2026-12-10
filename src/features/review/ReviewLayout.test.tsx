import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { useStaffStore } from '@/stores/staffStore';
import { ReviewLayout } from './ReviewLayout';

/**
 * The reviewer layout's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The reviewer queue holds the bank's case
 * list, so the question is who may be admitted to it.
 *
 * <ul>
 *   <li><strong>A SIGNED-OUT VISITOR IS SENT TO THE LOGIN PAGE.</strong> Not shown an
 *       empty queue with no explanation — which is what a person opening a bookmark on a
 *       machine left unlocked at the branch would otherwise see.</li>
 *   <li><strong>IT REDIRECTS RATHER THAN REFUSING.</strong> A refusal page would tell an
 *       anonymous visitor that the console exists and that they are forbidden from it.</li>
 * </ul>
 */

/**
 * Renders the layout with a child route inside it.
 */
function renderLayout() {
  return render(
    <I18nProvider initialLocale="en">
      <MemoryRouter initialEntries={['/review']}>
        <Routes>
          <Route path="/review" element={<ReviewLayout />}>
            <Route index element={<p>the queue</p>} />
          </Route>
          <Route path="/auth/login" element={<p>the login page</p>} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe('the reviewer layout', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: () => Promise.resolve({ data: {}, error: null, requestId: 'r' }),
      }) as unknown as Response,
    ) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    // THE RESET IS INSIDE act(). The mounted layout is subscribed to the store, so
    // resetting it re-renders that layout — and an update outside act() is a warning
    // about work the test did not wait for.
    act(() => {
      useStaffStore.getState().signOut();
    });
  });

  it('sends a signed-out visitor to the login page instead of the queue', async () => {
    renderLayout();

    // THE REDIRECT IS WAITED FOR, NOT ASSUMED. React Router's Navigate resolves on an
    // effect, so the login page appears a tick after the first render — asserting
    // synchronously would read the tree mid-redirect and pass or fail by luck.
    await waitFor(() => {
      expect(screen.getByText('the login page')).toBeTruthy();
    });
    expect(screen.queryByText('the queue')).toBeNull();
  });

  it('admits a signed-in staff user to the queue', () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@demobank.bd', roles: ['MAKER'] });
    });

    renderLayout();

    expect(screen.getByText('the queue')).toBeTruthy();
    expect(screen.queryByText('the login page')).toBeNull();
  });
});
