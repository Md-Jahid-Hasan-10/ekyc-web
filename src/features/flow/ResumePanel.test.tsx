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
 *
 * <p><strong>AND WHY THERE IS ONE FORM.</strong> The panel used to offer three ways in —
 * a resume link, a bare OTP, and the phone number plus the code. Measured against the
 * running API, the first two never worked: the client sent {@code {phone}} and
 * {@code {otp}} where the server wanted {@code {phoneNumber}}, and every call answered
 * 400. So they were removed, and the tests below hold the panel to the one form that
 * works.
 */

/**
 * Renders the panel.
 */
function renderPanel(): void {
  render(
    <I18nProvider initialLocale="en">
      <ResumePanel onResumed={vi.fn()} />
    </I18nProvider>,
  );
}

/**
 * Types the phone number and asks for the code.
 */
async function askForACode(phone = '01700000000'): Promise<void> {
  await userEvent.type(screen.getByLabelText(/mobile number/i), phone);
  await userEvent.click(screen.getByRole('button', { name: /^send code$/i }));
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

  /**
   * THE ONE WAY IN.
   *
   * <p><strong>WHY THIS TEST EXISTS.</strong> The panel used to offer three ways in — a
   * resume link ("Continue your verification"), a bare OTP ("Verification code"), and the
   * phone number plus the code ("Resume application"). Measured against the running API
   * on 13 Dec 2026, the first two NEVER WORKED: the client sent {@code {phone}} and
   * {@code {otp}} to {@code POST /verify/v1/resume}, and the server wants
   * {@code {phoneNumber}}, so every call answered 400 with "phoneNumber is required".
   *
   * <p>So they were removed rather than repaired, and this test holds the panel to the
   * one form that works.
   */
  it('offers ONLY the "Resume application" way in', () => {
    renderPanel();

    // THE ONE WAY IN IS THERE.
    expect(screen.getByRole('button', { name: 'Resume application' })).toBeInTheDocument();

    // AND THE TWO THAT NEVER WORKED ARE GONE. There are no tabs to switch between.
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continue your verification' })).toBeNull();
    expect(document.body.textContent ?? '').not.toContain('Continue your verification');
    expect(document.body.textContent ?? '').not.toContain('We have sent a link');
  });

  it('shows the mobile number, the code and the Resume button together', () => {
    renderPanel();

    // THE THREE THINGS THE CUSTOMER NEEDS, ON ONE SCREEN.
    expect(screen.getByLabelText(/mobile number/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/code/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume application' })).toBeInTheDocument();
  });

  it('will not resume without a code, and will not ask for a code without a number', async () => {
    renderPanel();

    // THE NUMBER IS REQUIRED BEFORE A CODE CAN BE SENT.
    expect(screen.getByRole('button', { name: /^send code$/i })).toBeDisabled();

    // AND THE CODE IS REQUIRED BEFORE THE JOURNEY CAN BE PICKED UP.
    expect(screen.getByRole('button', { name: 'Resume application' })).toBeDisabled();
  });

  it('asks for the code through the route the server actually has', async () => {
    const request = vi
      .spyOn(verifyApi, 'requestContinuationCode')
      .mockResolvedValue({ expiresAt: '2026-12-11T12:00:00Z', ttlSeconds: 300 });

    renderPanel();
    await askForACode();

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith({ phone: '01700000000' });
    });
  });
});
