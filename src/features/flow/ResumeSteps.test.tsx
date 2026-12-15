import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { ResumePhoneStep, ResumeOtpStep } from './ResumeSteps';
import * as verifyApi from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import { useFlowStore } from '@/stores/flowStore';
import { clearPendingResumePhone, getPendingResumePhone } from './resumePhone';

/**
 * The resume steps' test.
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
 *
 * <p><strong>AND WHY THE PATH IS TWO SCREENS.</strong> The code does not exist until the
 * platform has sent it, so the number is asked for on one screen and the code on the
 * next. A single screen with both fields would let a customer type a code nobody sent
 * them — and then refuse it, and tell them it was wrong, when the real problem was that
 * it had never been sent. The tests below hold each screen to its own field.
 *
 * <p><strong>AND WHY THE CHOICE IS ASKED FOR BEFORE THE JOURNEY IS PICKED UP.</strong>
 * The server's own continuation picks the NEWEST live journey when the customer names no
 * bank, so a customer with unfinished applications in two banks would land in one of them
 * — silently, and without being asked. The choice list is the one call that says "exactly
 * one" or "several", so it comes first, and the customer picks.
 */

/**
 * Renders the phone screen.
 */
function renderPhoneStep(onCodeSent?: (phone: string) => void): void {
  render(
    <I18nProvider initialLocale="en">
      <ResumePhoneStep onCodeSent={onCodeSent} />
    </I18nProvider>,
  );
}

/**
 * Renders the OTP screen.
 */
function renderOtpStep(phone: string, onResumed?: () => void): void {
  render(
    <I18nProvider initialLocale="en">
      <ResumeOtpStep phone={phone} onResumed={onResumed ?? vi.fn()} />
    </I18nProvider>,
  );
}

/**
 * Types the phone number and asks for the code.
 */
async function askForACode(phone = '01700000000'): Promise<void> {
  await userEvent.type(screen.getByLabelText(/mobile number/i), phone);
  await userEvent.click(screen.getByRole('button', { name: /^send otp$/i }));
}

/**
 * A continuation response, as the server sends it.
 */
function continuationResponse() {
  return {
    sessionToken: 'fresh-token-abc',
    session: {
      sessionId: 'session-1',
      customerReference: 'REF-12345',
      status: 'IN_PROGRESS',
    },
    progress: {
      sessionId: 'session-1',
      customerReference: 'REF-12345',
      status: 'IN_PROGRESS',
      enabledSteps: [],
      completedSteps: [],
      nextStep: null,
      progress: { completed: 0, total: 0 },
    },
    savedData: {},
  };
}

/**
 * Mocks the choice list the client asks for before it continues.
 *
 * <p><strong>WHY THE CLIENT ASKS FIRST.</strong> The server's own continuation picks the
 * newest live journey when the customer names no bank, so the client cannot tell whether
 * it continued the journey the customer meant. The choice list is the one call that says
 * "exactly one" or "several", so the client asks for it before it continues anything.
 *
 * <p><strong>AN EMPTY LIST IS THE "NOTHING TO PICK UP" ANSWER.</strong> A number with no
 * live journey gets an empty list, and the client then falls back to the plain
 * continuation — which is where the submitted and expired refusals come from.
 */
function mockChoices(banks: { clientId: string; displayName: string }[] = []): void {
  vi.spyOn(verifyApi, 'requestContinuationChoices').mockResolvedValue({ banks });
}

afterEach(() => {
  vi.restoreAllMocks();
  useFlowStore.setState({ steps: [], answers: {} });
  clearPendingResumePhone();
});

describe('the resume phone step', () => {
  it('asks for the NUMBER ALONE — there is no code field on this screen', () => {
    renderPhoneStep();

    // THE NUMBER IS THERE.
    expect(screen.getByLabelText(/mobile number/i)).toBeInTheDocument();

    // AND THE CODE IS NOT. The code has not been sent yet, so there is nothing for the
    // customer to type — and a field to type it in would be an invitation to guess.
    expect(screen.queryByLabelText(/verification code/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /verify otp/i })).toBeNull();
  });

  it('has a "Send OTP" button, and it is disabled without a number', () => {
    renderPhoneStep();

    const send = screen.getByRole('button', { name: /^send otp$/i });
    expect(send).toBeInTheDocument();

    // THE NUMBER IS REQUIRED BEFORE A CODE CAN BE SENT.
    expect(send).toBeDisabled();
  });

  it('enables "Send OTP" once a number has been typed', async () => {
    renderPhoneStep();

    await userEvent.type(screen.getByLabelText(/mobile number/i), '01700000000');

    expect(screen.getByRole('button', { name: /^send otp$/i })).toBeEnabled();
  });

  it('asks for the code through the route the server actually has', async () => {
    const request = vi
      .spyOn(verifyApi, 'requestContinuationCode')
      .mockResolvedValue({ expiresAt: '2026-12-11T12:00:00Z', ttlSeconds: 300 });

    renderPhoneStep();
    await askForACode();

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith({ phone: '01700000000' });
    });
  });

  /**
   * REMEMBERS the number, so the next screen can verify the code against it.
   *
   * <p><strong>WHY IT IS NOT IN THE URL AND NOT ON DISK.</strong> The number is a piece
   * of personal data, and the second screen only needs it to verify the code against. It
   * is held in memory, between the two screens, and nowhere else.
   */
  it('REMEMBERS the number, so the next screen can verify the code against it', async () => {
    vi.spyOn(verifyApi, 'requestContinuationCode').mockResolvedValue({
      expiresAt: '2026-12-11T12:00:00Z',
      ttlSeconds: 300,
    });

    renderPhoneStep();
    await askForACode();

    // THE NUMBER IS HELD IN MEMORY — not in the URL, not in localStorage. See
    // resumePhone for why.
    await waitFor(() => {
      expect(getPendingResumePhone()).toBe('01700000000');
    });

    expect(window.localStorage.getItem('ekyc.resumePhone')).toBeNull();
    expect(JSON.stringify(window.localStorage)).not.toContain('01700000000');
  });

  it('tells the caller the code has been sent, so the next screen can be opened', async () => {
    vi.spyOn(verifyApi, 'requestContinuationCode').mockResolvedValue({
      expiresAt: '2026-12-11T12:00:00Z',
      ttlSeconds: 300,
    });

    const onCodeSent = vi.fn();
    renderPhoneStep(onCodeSent);
    await askForACode();

    await waitFor(() => {
      expect(onCodeSent).toHaveBeenCalledWith('01700000000');
    });
  });

  it('shows an error, and does NOT move on, when the code could not be sent', async () => {
    vi.spyOn(verifyApi, 'requestContinuationCode').mockRejectedValue(
      new ApiError(
        'session.resume_invalid_contact',
        'That number cannot be used',
        {},
        'r-1',
        400,
      ),
    );

    const onCodeSent = vi.fn();
    renderPhoneStep(onCodeSent);
    await askForACode();

    await waitFor(() => {
      expect(document.querySelector('[role="alert"]')).not.toBeNull();
    });

    // AND THE CUSTOMER IS NOT MOVED ON. There is no code, so there is nothing to verify.
    expect(onCodeSent).not.toHaveBeenCalled();
  });

  /**
   * THE LINE THAT POINTS AT THE BANK'S LINK.
   *
   * <p><strong>WHY THIS IS HERE.</strong> The customer does not start an application on
   * this page — the bank's administrator sends them a link, and that link is the only
   * way in. A customer who arrives without a link needs to be told where the journey
   * begins.
   *
   * <p><strong>AND WHY IT IS NOT A BUTTON.</strong> A "Start KYC" button would have to
   * start something, and there is nothing here that can: the tenant is not known, and a
   * customer cannot pick their own bank. So the line says where to go and stops there.
   */
  it('tells the customer to use the link their bank sent them', () => {
    renderPhoneStep();

    expect(document.body.textContent ?? '').toContain(
      'To start a new KYC, use the link your bank sent you.',
    );
  });

  /**
   * NO BANK DROPDOWN, AND NO START BUTTON.
   *
   * <p><strong>THE CONTROL CASE FOR THE LINE ABOVE.</strong> The line says where a
   * customer starts — but a line that points at a bank is no reason to put the banks on
   * the page. A dropdown would let an unauthenticated visitor read the platform's banks,
   * and a start button would let them open a session in a bank they did not choose.
   */
  it('shows NO bank dropdown and NO start button', () => {
    renderPhoneStep();

    // NO CHOICE OF BANK, AND NO WAY TO START.
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /start/i })).toBeNull();

    // AND NO BANK'S NAME IS ON THE PAGE BEFORE THE CUSTOMER PROVES THE NUMBER.
    expect(document.body.textContent ?? '').not.toContain('Bank One');
  });
});

describe('the resume OTP step', () => {
  it('asks for the CODE ALONE — there is no phone field on this screen', () => {
    renderOtpStep('01700000000');

    // THE CODE IS THERE.
    expect(screen.getByLabelText(/verification code/i)).toBeInTheDocument();

    // AND THE NUMBER IS NOT. The customer has already given it, and asking again would
    // offer them a second chance to mistype it.
    expect(screen.queryByLabelText(/mobile number/i)).toBeNull();
  });

  it('has a "Verify OTP" button, and it is disabled without a code', () => {
    renderOtpStep('01700000000');

    const verify = screen.getByRole('button', { name: /verify otp/i });
    expect(verify).toBeInTheDocument();

    // THE CODE IS REQUIRED BEFORE THE JOURNEY CAN BE PICKED UP.
    expect(verify).toBeDisabled();
  });

  it('enables "Verify OTP" once a code has been typed', async () => {
    renderOtpStep('01700000000');

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');

    expect(screen.getByRole('button', { name: /verify otp/i })).toBeEnabled();
  });

  it('shows the thank-you and NO STATUS when the application was already submitted', async () => {
    // THE SERVER REFUSES THE CONTINUATION AND NAMES THE STATUS.
    mockChoices();

    vi.spyOn(verifyApi, 'continueJourney').mockRejectedValue(
      new ApiError(
        'session.resume_already_submitted',
        'The application has already been submitted',
        { status: 'PENDING_MAKER' },
        'r-1',
        409,
      ),
    );

    renderOtpStep('01700000000');

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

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
    mockChoices();

    vi.spyOn(verifyApi, 'continueJourney').mockRejectedValue(
      new ApiError(
        'session.resume_already_submitted',
        'The application has already been submitted',
        { status: 'ACCEPTED' },
        'r-1',
        409,
      ),
    );

    renderOtpStep('01700000000');

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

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
    mockChoices();

    vi.spyOn(verifyApi, 'continueJourney').mockRejectedValue(
      new ApiError(
        'session.resume_already_submitted',
        'The application has already been submitted',
        {},
        'r-1',
        409,
      ),
    );

    renderOtpStep('01700000000');

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'Thank you. The bank will contact you.',
      );
    });

    // THE FORM IS GONE. The customer must not be left looking at a code field for an
    // application that cannot be opened.
    expect(document.querySelector('.notice--success')).not.toBeNull();
    expect(screen.queryByLabelText(/verification code/i)).toBeNull();
  });

  it('does NOT reopen the journey when the application was already submitted', async () => {
    mockChoices();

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
    renderOtpStep('01700000000', onResumed);

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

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
    mockChoices();

    vi.spyOn(verifyApi, 'continueJourney').mockRejectedValue(
      new ApiError(
        'session.resume_otp_invalid',
        'That code is not right',
        {},
        'r-2',
        400,
      ),
    );

    renderOtpStep('01700000000');

    await userEvent.type(screen.getByLabelText(/verification code/i), '999999');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

    await waitFor(() => {
      expect(document.querySelector('[role="alert"]')).not.toBeNull();
    });

    // A WRONG CODE IS NOT THE THANK-YOU.
    expect(document.body.textContent ?? '').not.toContain('already with the bank');

    // AND THE CODE FIELD IS STILL THERE, so the customer can type a new code.
    expect(screen.getByLabelText(/verification code/i)).toBeInTheDocument();
  });

  it('calls back when the journey has been picked up', async () => {
    mockChoices();

    vi.spyOn(verifyApi, 'continueJourney').mockResolvedValue(continuationResponse());

    const onResumed = vi.fn();
    renderOtpStep('01700000000', onResumed);

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

    await waitFor(() => {
      expect(onResumed).toHaveBeenCalled();
    });
  });

  it('offers a way BACK to the number, for a customer who mistyped it', async () => {
    const onBack = vi.fn();
    render(
      <I18nProvider initialLocale="en">
        <ResumeOtpStep phone="01700000000" onResumed={vi.fn()} onBack={onBack} />
      </I18nProvider>,
    );

    // THE NUMBER MAY HAVE BEEN MISTYPED, and the code then never arrives. Without a way
    // back, that customer has no recovery short of clearing their browser.
    await userEvent.click(screen.getByRole('button', { name: /use a different number/i }));

    expect(onBack).toHaveBeenCalled();
  });

  /**
   * ONE APPLICATION, IN ONE BANK — NO CHOICE IS OFFERED.
   *
   * <p><strong>WHY THE LIST IS NOT SHOWN FOR ONE BANK.</strong> The customer has nothing
   * to decide, and a list of one would ask them to confirm something they did not need
   * to. So the journey continues directly.
   */
  it('continues directly when the number has an application in ONE bank', async () => {
    mockChoices([{ clientId: 'bank-one', displayName: 'Bank One' }]);

    const continueInBank = vi
      .spyOn(verifyApi, 'continueJourneyInBank')
      .mockResolvedValue(continuationResponse() as never);

    const onResumed = vi.fn();
    renderOtpStep('01700000000', onResumed);

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

    await waitFor(() => {
      expect(onResumed).toHaveBeenCalled();
    });

    // THE JOURNEY IS CONTINUED IN THE BANK THE LIST NAMED.
    expect(continueInBank).toHaveBeenCalledWith({
      phone: '01700000000',
      code: '111111',
      clientId: 'bank-one',
    });

    // AND NO CHOICE IS PUT IN FRONT OF THE CUSTOMER.
    expect(screen.queryByRole('radio')).toBeNull();
  });

  /**
   * SEVERAL BANKS — THE CUSTOMER IS OFFERED THE CHOICE.
   */
  it('offers the banks when the number has an application in MORE THAN ONE bank', async () => {
    mockChoices([
      { clientId: 'bank-one', displayName: 'Bank One' },
      { clientId: 'bank-two', displayName: 'Bank Two' },
    ]);

    const onResumed = vi.fn();
    renderOtpStep('01700000000', onResumed);

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Bank One' })).toBeInTheDocument();
    });

    // BOTH BANKS ARE NAMED, AND BY THEIR DISPLAY NAMES.
    expect(screen.getByRole('radio', { name: 'Bank One' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Bank Two' })).toBeInTheDocument();

    // AND NOTHING IS CONTINUED YET — the customer has not chosen.
    expect(onResumed).not.toHaveBeenCalled();
  });

  /**
   * THE LIST CARRIES THE BANKS' NAMES AND NOTHING ELSE.
   *
   * <p><strong>WHY THIS MATTERS.</strong> The choice list is shown to a customer who has
   * proved they own a phone number. The list must not become a window onto the
   * platform's other customers — so it carries no customer reference, no session id and
   * no phone number, only the banks' display names.
   */
  it('shows the bank NAMES only — no reference, no session id, no phone number', async () => {
    mockChoices([
      { clientId: 'bank-one', displayName: 'Bank One' },
      { clientId: 'bank-two', displayName: 'Bank Two' },
    ]);

    renderOtpStep('01700000000');

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Bank One' })).toBeInTheDocument();
    });

    const text = document.body.textContent ?? '';

    expect(text).not.toContain('bank-one');
    expect(text).not.toContain('bank-two');
    expect(text).not.toContain('01700000000');
  });

  /**
   * THE CUSTOMER PICKS, AND THE JOURNEY CONTINUES IN THAT BANK.
   */
  it('continues in the bank the customer picked', async () => {
    mockChoices([
      { clientId: 'bank-one', displayName: 'Bank One' },
      { clientId: 'bank-two', displayName: 'Bank Two' },
    ]);

    const continueInBank = vi
      .spyOn(verifyApi, 'continueJourneyInBank')
      .mockResolvedValue(continuationResponse() as never);

    const onResumed = vi.fn();
    renderOtpStep('01700000000', onResumed);

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Bank Two' })).toBeInTheDocument();
    });

    // THE CUSTOMER PICKS THE SECOND BANK.
    await userEvent.click(screen.getByRole('radio', { name: 'Bank Two' }));
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => {
      expect(onResumed).toHaveBeenCalled();
    });

    // AND THE CONTINUATION IS MADE IN THAT BANK.
    expect(continueInBank).toHaveBeenCalledWith({
      phone: '01700000000',
      code: '111111',
      clientId: 'bank-two',
    });
  });

  /**
   * THE CHOICE IS BEHIND THE CODE.
   *
   * <p><strong>WHY THIS IS THE CONTROL CASE FOR THE WHOLE LIST.</strong> The list names
   * the banks a phone number is known to, so without the code it would be an oracle:
   * anybody who knew a customer's number could learn which banks that customer had
   * applied to. The code is the proof, so the list is only asked for once the code has
   * been given — and the request carries it.
   */
  it('asks for the banks WITH the code', async () => {
    const choices = vi
      .spyOn(verifyApi, 'requestContinuationChoices')
      .mockResolvedValue({ banks: [] });

    renderOtpStep('01700000000');

    await userEvent.type(screen.getByLabelText(/verification code/i), '111111');
    await userEvent.click(screen.getByRole('button', { name: /verify otp/i }));

    await waitFor(() => {
      expect(choices).toHaveBeenCalledWith({
        phone: '01700000000',
        code: '111111',
      });
    });
  });
});
