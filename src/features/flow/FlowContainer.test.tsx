import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { FlowContainer } from './FlowContainer';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';
import * as verifyApi from '@/api/verifyApi';
import type { SessionStateResponse } from '@/api/verifyApi';

/**
 * The flow container's test.
 *
 * <p><strong>WHAT IS UNDER TEST HERE.</strong> The container's job is to decide WHICH
 * screen the customer sees, from what the server said. The server's session state names
 * the next step; when it names none, the customer has finished and the submit screen
 * must appear.
 *
 * <p><strong>WHY THIS TEST EXISTS.</strong> There was a real defect here, and it was a
 * defect of the {@code ??} operator rather than of any logic. The container computed the
 * active step as {@code session?.nextStep ?? steps[currentStepIndex] ?? null}. The
 * server's "no next step" is a null, and nullish-coalescing treats a null as "no value
 * here" — so the container fell through to the local step list, which still held the
 * last step. The customer finished every step and was shown the last step again, for
 * ever. They never reached the submit screen, so they could never submit.
 *
 * <p>Nothing else in the repo could have caught it. The step components' unit tests
 * render a step in isolation; the API integration tests talk to the server without a
 * browser; the Playwright suite was not written yet. The bug lived exactly in the gap —
 * in the decision about which screen to render — and that is what this test renders.
 */

/**
 * A session state, with the next step the server names.
 */
function sessionState(nextStep: SessionStateResponse['nextStep']): SessionStateResponse {
  return {
    sessionId: 'session-1',
    customerReference: 'REF-12345',
    status: 'IN_PROGRESS',
    enabledSteps: [
      { type: 'PHONE_OTP', index: 0, completed: true },
      {
        type: 'BRANCH_DETAILS',
        index: 1,
        completed: false,
        // The mode is the tenant's, and it comes from the server's step config. The
        // customer chooses under this one, so the branch step renders a picker.
        config: {
          mode: 'CUSTOMER_SELECT',
          branches: [{ id: 'b-001', name: 'ঢাকা বিভাগীয় কেন্দ্র', district: 'ঢাকা' }],
        },
      },
    ],
    completedSteps: ['PHONE_OTP'],
    nextStep,
    progress: { completed: 1, total: 2 },
    expiresAt: '2030-01-01T00:00:00Z',
    phoneLastDigits: '5678',
  };
}

beforeEach(() => {
  vi.restoreAllMocks();

  // The local flow store holds a step list — this is the STALE list the server's answer
  // has to override. It is the fallback the container falls back to when the server has
  // not loaded yet, and it is exactly what used to hijack a completed journey.
  //
  // The step's config here is deliberately absent, and so is the stale list's
  // BRANCH_DETAILS config: the server's list replaces this one wholesale, so what
  // arrives is what the server sent.
  useFlowStore.setState({
    steps: [
      { type: 'PHONE_OTP', index: 0, completed: true },
      { type: 'BRANCH_DETAILS', index: 1, completed: false },
    ],
    currentStepIndex: 1,
    sessionId: 'session-1',
  });

  useSessionStore.setState({
    sessionId: 'session-1',
    customerReference: 'REF-12345',
    status: 'IN_PROGRESS',
  });
});

describe('FlowContainer', () => {
  it('renders the step the server names', async () => {
    vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue(
      sessionState({ type: 'BRANCH_DETAILS', index: 1, completed: false }),
    );

    render(
      <MemoryRouter initialEntries={['/flow']}>
        <I18nProvider>
          <Routes>
            <Route path="/flow" element={<FlowContainer />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>,
    );

    // The server named the branch step, so the branch step is what the customer sees.
    // The step's heading is the marker — the branch step's internals have changed
    // shape more than once, and what this test is about is WHICH screen appears.
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'শাখা নির্বাচন' }),
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র')).toBeInTheDocument();
  });

  it('shows the submit screen when the server names no next step', async () => {
    // The server says every step is done. The customer may now submit.
    vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue(sessionState(null));

    render(
      <MemoryRouter initialEntries={['/flow']}>
        <I18nProvider>
          <Routes>
            <Route path="/flow" element={<FlowContainer />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>,
    );

    // THE REGRESSION TEST. Before the fix, the container read this null as "no value"
    // and fell back to the stale local list, so the customer was shown the last step
    // again and could never submit.
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'আপনার তথ্য জমা দিন' }),
      ).toBeInTheDocument();
    });

    // And the stale step is NOT on screen — the customer's journey is not over.
    expect(
      screen.queryByRole('heading', { name: 'শাখা নির্বাচন' }),
    ).not.toBeInTheDocument();
  });

  it('shows the confirmation when the session has already been submitted', async () => {
    vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue({
      ...sessionState(null),
      status: 'PENDING_MAKER',
    });

    render(
      <MemoryRouter initialEntries={['/flow']}>
        <I18nProvider>
          <Routes>
            <Route path="/flow" element={<FlowContainer />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('আপনার আবেদন জমা হয়েছে।')).toBeInTheDocument();
    });

    // No submit button — the application already exists and a second submission would
    // be refused by the server.
    expect(
      screen.queryByRole('button', { name: 'জমা দিন' }),
    ).not.toBeInTheDocument();
  });
});
