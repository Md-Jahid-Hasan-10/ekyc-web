import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { ResumePanel } from './ResumePanel';
import * as verifyApi from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import { useFlowStore } from '@/stores/flowStore';

/**
 * The resume panel's test.
 *
 * <p><strong>THE PROPERTY THAT MATTERS HERE IS WHAT HAPPENS AFTER A SUBMISSION.</strong> A
 * customer who submitted their application and then came back — with the same phone
 * number and the same code — must NOT find their journey reopened. The application is
 * with the bank; the customer cannot change it; and the honest answer is the thank-you
 * again, carrying the application's status.
 *
 * <p><strong>AND WHY THE CONFIRMATION IS NOT AN ERROR.</strong> The server refuses the
 * continuation with a code, and a refusal shown in red would tell a customer their
 * application had failed. It has not failed — it is sitting with the bank. So the client
 * reads the code, takes the status out of the error's details, and shows the thank-you.
 */

/**
 * Renders the panel, on the "continue" tab.
 */
function renderPanel(): void {
  render(
    <I18nProvider initialLocale="en">
      <ResumePanel onResumed={vi.fn()} />
    </I18nProvider>,
  );
}

/**
 * Puts the panel on the "come back later" tab and types the phone number.
 *
 * <p><strong>WHY THE TAB IS NAMED EXACTLY.</strong> The panel has three tabs and two of
 * them read "Continue" — the first is "Continue your verification" and the third is
 * "Resume application". A loose match on "continue" lands on the first one, which is
 * the wrong form entirely.
 */
async function askForACode(phone = '01700000000'): Promise<void> {
  await userEvent.click(screen.getByRole('tab', { name: 'Resume application' }));
  await userEvent.type(screen.getByLabelText(/mobile number/i), phone);
  await userEvent.click(screen.getByRole('button', { name: /send/i }));
}

afterEach(() => {
  vi.restoreAllMocks();
  useFlowStore.setState({ steps: [], answers: {} });
});

describe('the resume panel', () => {
  it('shows the thank-you and NO STATUS when the application was already submitted', async () => {
    vi.spyOn(verifyApi, 'requestContinuationCode').mockResolvedValue({
      expiresAt: '2026-12-11T12:00:00Z',
      ttlSeconds: 300,
    });

    // THE SERVER REFUSES THE CONTINUATION AND NAMES THE STATUS.
    vi.spyOn(verifyApi, 'continueJourney').mockRejectedValue(
      new ApiError(
        'session.resume_already_submitted',
        'The application has already been submitted',
        { status: 'PENDING_MAKER' },
        'r-1',
        409,
      ),
    );

    renderPanel();
    await askForACode();

    await userEvent.type(screen.getByLabelText(/code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: 'Resume application' }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'Thank you. The bank will contact you.',
      );
    });

    // THE CONFIRMATION, NOT A FAILURE.
    expect(document.querySelector('.notice--success')).not.toBeNull();

    // AND IT IS THE SAME COPY AS THE POST-SUBMIT THANK-YOU, WITH NO STATUS ON IT.
    //
    // A customer who submits and then comes back must see the SAME screen, not a similar
    // one: the application is in the same state, so the message is the same message —
    // and two different confirmations for one application would tell the customer that
    // one of them is wrong.
    expect(document.body.textContent ?? '').toContain(
      'Thank you. The bank will contact you.',
    );

    // THE STATUS IS NOT SHOWN TO THE CUSTOMER. It is the bank's internal workflow —
    // which of its own staff hold the application — and the customer has no business
    // knowing it. This assertion is the one that fails if the status is put back.
    expect(document.body.textContent ?? '').not.toContain('PENDING_MAKER');
  });

  it('shows the thank-you and NO STATUS for an ACCEPTED application too', async () => {
    vi.spyOn(verifyApi, 'requestContinuationCode').mockResolvedValue({
      expiresAt: '2026-12-11T12:00:00Z',
      ttlSeconds: 300,
    });

    vi.spyOn(verifyApi, 'continueJourney').mockRejectedValue(
      new ApiError(
        'session.resume_already_submitted',
        'The application has already been submitted',
        { status: 'ACCEPTED' },
        'r-1',
        409,
      ),
    );

    renderPanel();
    await askForACode();

    await userEvent.type(screen.getByLabelText(/code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: 'Resume application' }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'Thank you. The bank will contact you.',
      );
    });

    // THE VERDICT IS ALSO NOT THE CUSTOMER'S TO SEE HERE.
    expect(document.body.textContent ?? '').not.toContain('ACCEPTED');
  });

  /**
   * THE CONTROL CASE: THE SERVER NAMES THE CODE BUT NOT THE STATUS.
   *
   * <p><strong>WHY THIS TEST EXISTS.</strong> The thank-you used to be gated on the
   * STATUS being present — the panel set the status to null when the server sent none,
   * and the render was `if (submittedStatus !== null)`. So a server that said
   * "already submitted" without naming a status fell through to the RESUME FORM, and the
   * customer was shown "Continue your verification" for an application the bank already
   * had. The form said the opposite of what the server had just said.
   *
   * <p>The status is the second fact. The first fact — the bank has their application —
   * is the one that must turn the screen on.
   */
  it('shows the thank-you even when the server names no status', async () => {
    vi.spyOn(verifyApi, 'requestContinuationCode').mockResolvedValue({
      expiresAt: '2026-12-11T12:00:00Z',
      ttlSeconds: 300,
    });

    vi.spyOn(verifyApi, 'continueJourney').mockRejectedValue(
      new ApiError(
        'session.resume_already_submitted',
        'The application has already been submitted',
        {},
        'r-1',
        409,
      ),
    );

    renderPanel();
    await askForACode();

    await userEvent.type(screen.getByLabelText(/code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: 'Resume application' }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'Thank you. The bank will contact you.',
      );
    });

    // THE FORM IS GONE. The customer must not be left looking at a phone field for an
    // application that cannot be opened.
    expect(document.querySelector('.notice--success')).not.toBeNull();
    expect(screen.queryByLabelText(/mobile number/i)).toBeNull();
  });

  it('does NOT reopen the journey when the application was already submitted', async () => {
    vi.spyOn(verifyApi, 'requestContinuationCode').mockResolvedValue({
      expiresAt: '2026-12-11T12:00:00Z',
      ttlSeconds: 300,
    });

    vi.spyOn(verifyApi, 'continueJourney').mockRejectedValue(
      new ApiError(
        'session.resume_already_submitted',
        'The application has already been submitted',
        { status: 'PENDING_MAKER' },
        'r-1',
        409,
      ),
    );

    const onResumed = vi.fn();
    render(
      <I18nProvider initialLocale="en">
        <ResumePanel onResumed={onResumed} />
      </I18nProvider>,
    );
    await askForACode();

    await userEvent.type(screen.getByLabelText(/code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: 'Resume application' }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'Thank you. The bank will contact you.',
      );
    });

    // THE JOURNEY IS NOT REOPENED — the customer is NOT taken back into the steps.
    expect(onResumed).not.toHaveBeenCalled();
    expect(useFlowStore.getState().steps).toHaveLength(0);
  });

  it('shows a WRONG CODE as an error the customer can retry', async () => {
    vi.spyOn(verifyApi, 'requestContinuationCode').mockResolvedValue({
      expiresAt: '2026-12-11T12:00:00Z',
      ttlSeconds: 300,
    });

    vi.spyOn(verifyApi, 'continueJourney').mockRejectedValue(
      new ApiError(
        'session.resume_otp_invalid',
        'That code is not right',
        {},
        'r-2',
        400,
      ),
    );

    renderPanel();
    await askForACode();

    await userEvent.type(screen.getByLabelText(/code/i), '999999');
    await userEvent.click(screen.getByRole('button', { name: 'Resume application' }));

    await waitFor(() => {
      expect(document.querySelector('[role="alert"]')).not.toBeNull();
    });

    // A WRONG CODE IS NOT THE THANK-YOU.
    expect(document.body.textContent ?? '').not.toContain('already with the bank');
  });
});
