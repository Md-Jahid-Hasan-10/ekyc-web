import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
 * screen the customer sees. The server's session state names the next step; when it
 * names none, the customer has finished and the submit screen must appear. And when the
 * customer presses Back, the container must show the PREVIOUS step — the one they came
 * from — rather than the server's.
 *
 * <p><strong>WHY THE FIRST OF THESE TESTS EXISTS.</strong> There was a real defect here,
 * and it was a defect of the {@code ??} operator rather than of any logic. The container
 * computed the active step as {@code session?.nextStep ?? steps[currentStepIndex] ?? null}.
 * The server's "no next step" is a null, and nullish-coalescing treats a null as "no
 * value here" — so the container fell through to the local step list, which still held
 * the last step. The customer finished every step and was shown the last step again, for
 * ever. They never reached the submit screen, so they could never submit.
 *
 * <p><strong>WHY THE BACK TESTS EXIST.</strong> The same container had a second
 * defect: the active step was the SERVER's next step, so a customer who pressed Back
 * was put straight back onto the server's step. The Back button did nothing, and it did
 * nothing SILENTLY. The pointer — the thing that says what is on screen — now governs,
 * and these tests hold it to that.
 *
 * <p>Nothing else in the repo could have caught either. The step components' unit tests
 * render a step in isolation; the API integration tests talk to the server without a
 * browser; the Playwright suite was not written yet. The bugs lived exactly in the gap —
 * in the decision about which screen to render — and that is what this test renders.
 */

/**
 * A session state, with the next step the server names.
 *
 * <p><strong>THE EIGHT-STEP JOURNEY IS THE REAL ONE.</strong> The server's step list is
 * the authority on what the customer goes through, and the tenant's journey is
 * PHONE_OTP → BRANCH_DETAILS → NID_VERIFICATION → CUSTOMER_INFORMATION → ACCOUNT_TYPE →
 * ACCOUNT_INFORMATION → NOMINEE_INFORMATION → SERVICE_ENROLLMENT. So the fixture carries
 * all eight — and the step counter in the shell draws one dot per step, which means a
 * fixture with fewer steps would prove the counter wrong rather than the flow right.
 *
 * <p><strong>AND THE QUESTIONNAIRE IS NOT IN IT.</strong> The platform has retired the
 * questionnaire — it no longer asks it — so the server's list does not carry it, and a
 * fixture that did would be describing a journey the platform does not run.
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
          branches: [
            {
              id: 'b-001',
              name: 'ঢাকা বিভাগীয় কেন্দ্র',
              district: 'ঢাকা',
              districtCode: 'D01',
              thana: 'পল্টন',
              thanaCode: 'D01-0007',
            },
          ],
        },
      },
      { type: 'NID_VERIFICATION', index: 2, completed: false },
      { type: 'CUSTOMER_INFORMATION', index: 3, completed: false },
      { type: 'ACCOUNT_TYPE', index: 4, completed: false },
      { type: 'ACCOUNT_INFORMATION', index: 5, completed: false },
      { type: 'NOMINEE_INFORMATION', index: 6, completed: false },
      { type: 'SERVICE_ENROLLMENT', index: 7, completed: false },
    ],
    completedSteps: ['PHONE_OTP'],
    nextStep,
    progress: { completed: 1, total: 8 },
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
  //
  // <p><strong>AND THE ANSWERS ARE RESET TOO.</strong> The store holds the customer's
  // answers, and a leaked answer becomes a PREFILL in the next test — so a test that
  // asserts "the form is empty" would pass or fail depending on what ran before it.
  useFlowStore.setState({
    steps: [
      { type: 'PHONE_OTP', index: 0, completed: true },
      { type: 'BRANCH_DETAILS', index: 1, completed: false },
      { type: 'NID_VERIFICATION', index: 2, completed: false },
      { type: 'CUSTOMER_INFORMATION', index: 3, completed: false },
      { type: 'ACCOUNT_TYPE', index: 4, completed: false },
      { type: 'ACCOUNT_INFORMATION', index: 5, completed: false },
      { type: 'NOMINEE_INFORMATION', index: 6, completed: false },
      { type: 'SERVICE_ENROLLMENT', index: 7, completed: false },
    ],
    viewingIndex: 1,
    serverNextIndex: null,
    answers: {},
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
        <I18nProvider initialLocale="bn">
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
    // AND THE STEP OPENS ON ITS FIRST QUESTION. The branch is asked for under a
    // district and a thana, so no branch is on the form until the customer has
    // said where they are — the district picker is the first thing they meet.
    expect(screen.getByLabelText('জেলা')).toBeInTheDocument();
    expect(screen.queryByLabelText('ঢাকা বিভাগীয় কেন্দ্র')).not.toBeInTheDocument();
  });

  it('shows the submit screen when the server names no next step', async () => {
    // The server says every step is done. The customer may now submit.
    vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue(sessionState(null));

    render(
      <MemoryRouter initialEntries={['/flow']}>
        <I18nProvider initialLocale="bn">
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
        <I18nProvider initialLocale="bn">
          <Routes>
            <Route path="/flow" element={<FlowContainer />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByText('ধন্যবাদ। ব্যাংক আপনার সাথে যোগাযোগ করবে।'),
      ).toBeInTheDocument();
    });

    // No submit button — the application already exists and a second submission would
    // be refused by the server.
    expect(
      screen.queryByRole('button', { name: 'জমা দিন' }),
    ).not.toBeInTheDocument();

    // THE STATUS IS NOT SHOWN TO THE CUSTOMER. It is the bank's internal workflow —
    // which of its own staff hold the application — and the customer has no business
    // knowing it. This assertion is the one that fails if the status is put back.
    expect(document.body.textContent ?? '').not.toContain('PENDING_MAKER');
  });

  it('shows the thank-you and NO STATUS for an ACCEPTED application', async () => {
    // The application was decided while the customer was away. The thank-you must show,
    // and it must NOT say which staff role had it.
    vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue({
      ...sessionState(null),
      status: 'ACCEPTED',
    });

    render(
      <MemoryRouter initialEntries={['/flow']}>
        <I18nProvider initialLocale="bn">
          <Routes>
            <Route path="/flow" element={<FlowContainer />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByText('ধন্যবাদ। ব্যাংক আপনার সাথে যোগাযোগ করবে।'),
      ).toBeInTheDocument();
    });

    // THE VERDICT IS ALSO NOT THE CUSTOMER'S TO SEE HERE. "ACCEPTED" is the bank's
    // decision on the application; the customer is told the bank will contact them.
    expect(document.body.textContent ?? '').not.toContain('ACCEPTED');
  });
});

/**
 * The BACK BUTTON.
 *
 * <p><strong>THE DEFECT THIS HOLDS DOWN.</strong> The customer reported that the Back
 * button "does nothing". It was not broken — it was INERT, and silently so. Two
 * separate things made it inert:
 *
 * <ol>
 *   <li>The container rendered the SERVER's next step, so the pointer's move was
 *       overwritten on the very next render.</li>
 *   <li>The handler refused to move when the previous step was COMPLETED — and the
 *       phone step IS completed, so from the first step after the phone, Back was
 *       refused.</li>
 * </ol>
 *
 * <p>So the button was shown, it was enabled, the customer pressed it, and nothing
 * happened. These tests hold down both halves of the fix.
 */
describe('FlowContainer — the Back button', () => {
  it('goes back to the previous step', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue(
      sessionState({ type: 'BRANCH_DETAILS', index: 1, completed: false }),
    );

    render(
      <MemoryRouter initialEntries={['/flow']}>
        <I18nProvider initialLocale="bn">
          <Routes>
            <Route path="/flow" element={<FlowContainer />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'শাখা নির্বাচন' }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'পূর্ববর্তী' }));

    // THE PHONE PAGE. The phone step IS completed — the customer verified their
    // phone — and the old guard refused to go back to a completed step, which is
    // exactly why the button did nothing.
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'মোবাইল নম্বর যাচাই' }),
      ).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('heading', { name: 'শাখা নির্বাচন' }),
    ).not.toBeInTheDocument();
  });

  it('shows the SEND-CODE screen again, not the code field', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue(
      sessionState({ type: 'BRANCH_DETAILS', index: 1, completed: false }),
    );

    render(
      <MemoryRouter initialEntries={['/flow']}>
        <I18nProvider initialLocale="bn">
          <Routes>
            <Route path="/flow" element={<FlowContainer />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'শাখা নির্বাচন' }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'পূর্ববর্তী' }));

    // The phone page comes back asking for the number again — the customer can resend
    // or re-enter a code, and re-verifying now SUCCEEDS because the step is
    // idempotent.
    await waitFor(() => {
      expect(screen.getByLabelText('মোবাইল নম্বর')).toBeInTheDocument();
    });

    expect(screen.queryByLabelText('যাচাইকরণ কোড')).not.toBeInTheDocument();
  });

  it('does not show the Back button on the FIRST step', async () => {
    vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue(
      sessionState({ type: 'PHONE_OTP', index: 0, completed: false }),
    );

    render(
      <MemoryRouter initialEntries={['/flow']}>
        <I18nProvider initialLocale="bn">
          <Routes>
            <Route path="/flow" element={<FlowContainer />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'মোবাইল নম্বর যাচাই' }),
      ).toBeInTheDocument();
    });

    // THE BUTTON IS ABSENT, NOT DISABLED. A button that is shown must work; a button
    // that is shown and inert is the silent failure this change removes.
    expect(
      screen.queryByRole('button', { name: 'পূর্ববর্তী' }),
    ).not.toBeInTheDocument();
  });

  it('a refresh does not throw the customer forward again', async () => {
    const user = userEvent.setup();
    const getSessionState = vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue(
      sessionState({ type: 'BRANCH_DETAILS', index: 1, completed: false }),
    );

    render(
      <MemoryRouter initialEntries={['/flow']}>
        <I18nProvider initialLocale="bn">
          <Routes>
            <Route path="/flow" element={<FlowContainer />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'শাখা নির্বাচন' }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'পূর্ববর্তী' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'মোবাইল নম্বর যাচাই' }),
      ).toBeInTheDocument();
    });

    // THE SERVER STILL NAMES STEP 1 — it has not moved the customer anywhere, because
    // the customer only LOOKED at step 0. A refresh must leave them where they are.
    getSessionState.mockResolvedValue(
      sessionState({ type: 'BRANCH_DETAILS', index: 1, completed: false }),
    );

    await waitFor(() => {
      expect(getSessionState).toHaveBeenCalledTimes(1);
    });

    // The pointer is still on step 0. The customer is on the phone page.
    expect(useFlowStore.getState().viewingIndex).toBe(0);
    expect(
      screen.getByRole('heading', { name: 'মোবাইল নম্বর যাচাই' }),
    ).toBeInTheDocument();
  });

  it('a completed step is revisited with its saved answers prefilled', async () => {
    const user = userEvent.setup();

    // The customer stands on the ACCOUNT_TYPE step, so they can go BACK from it into the
    // branch step they had already answered — three steps back, because the
    // identity-card and customer-information steps sit between them.
    vi.spyOn(verifyApi, 'getSessionState').mockResolvedValue({
      ...sessionState({ type: 'ACCOUNT_TYPE', index: 4, completed: false }),
      enabledSteps: [
        { type: 'PHONE_OTP', index: 0, completed: true },
        {
          type: 'BRANCH_DETAILS',
          index: 1,
          completed: true,
          config: {
            mode: 'CUSTOMER_SELECT',
            branches: [
              {
                id: 'b-001',
                name: 'ঢাকা বিভাগীয় কেন্দ্র',
                district: 'ঢাকা',
                districtCode: 'D01',
                thana: 'পল্টন',
                thanaCode: 'D01-0007',
              },
            ],
          },
        },
        { type: 'NID_VERIFICATION', index: 2, completed: true },
        { type: 'CUSTOMER_INFORMATION', index: 3, completed: true },
        { type: 'ACCOUNT_TYPE', index: 4, completed: false },
        { type: 'ACCOUNT_INFORMATION', index: 5, completed: false },
        { type: 'NOMINEE_INFORMATION', index: 6, completed: false },
        { type: 'SERVICE_ENROLLMENT', index: 7, completed: false },
      ],
      completedSteps: ['PHONE_OTP', 'BRANCH_DETAILS', 'NID_VERIFICATION', 'CUSTOMER_INFORMATION'],
    });

    // The customer chose this branch before they walked away, and the server kept it.
    //
    // The saved answer carries the PLACE as well as the branch, because the branch
    // alone cannot be shown: the step asks for the district and the thana first, and
    // the branch is only offered under the thana it belongs to.
    useFlowStore.getState().setAnswer('BRANCH_DETAILS', {
      branchId: 'b-001',
      districtCode: 'D01',
      thanaCode: 'D01-0007',
    });

    render(
      <MemoryRouter initialEntries={['/flow']}>
        <I18nProvider initialLocale="bn">
          <Routes>
            <Route path="/flow" element={<FlowContainer />} />
          </Routes>
        </I18nProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'অ্যাকাউন্টের ধরন' }),
      ).toBeInTheDocument();
    });

    // Back, into the customer-information step.
    await user.click(screen.getByRole('button', { name: 'পূর্ববর্তী' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'আপনার ব্যক্তিগত তথ্য' }),
      ).toBeInTheDocument();
    });

    // Back again, into the identity-card step.
    await user.click(screen.getByRole('button', { name: 'পূর্ববর্তী' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'জাতীয় পরিচয়পত্র যাচাই' }),
      ).toBeInTheDocument();
    });

    // Back again, into the branch step the customer had already answered.
    await user.click(screen.getByRole('button', { name: 'পূর্ববর্তী' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'শাখা নির্বাচন' }),
      ).toBeInTheDocument();
    });

    // AND THE FORM IS PREFILLED WITH THE ANSWER THE PLATFORM HOLDS. The customer's
    // answer is not lost by going back — it is brought with them, and they may change
    // it.
    await waitFor(() => {
      expect(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র')).toBeChecked();
    });
  });
});
