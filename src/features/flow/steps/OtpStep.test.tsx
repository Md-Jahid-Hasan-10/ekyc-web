import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { PhoneOtpStep } from './PhoneOtpStep';
import { EmailOtpStep } from './EmailOtpStep';
import * as verifyApi from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import type { StepSubmissionResponse } from '@/api/verifyApi';

/**
 * The shared OTP step's test.
 *
 * <p><strong>WHY BOTH CHANNELS ARE TESTED AGAINST THE SAME STEP.</strong> The point of
 * the shared step is that the phone and the email are the SAME step. If the two ever
 * drifted apart again, the tests would have to be written twice — and the whole reason
 * for the shared component is that they must not drift. So the tests assert the things
 * that are true of the OTP flow, and they assert them for both channels.
 *
 * <p><strong>WHY THE API IS STUBBED AT THE MODULE BOUNDARY.</strong> The thing under test
 * is the STEP — that it sends the right field name, that it asks for a code after the
 * contact detail, and that it moves on when the code is right. The server decides what a
 * valid code is; the client just has to send what the server said.
 *
 * <p><strong>WHY THE SEND AND THE VERIFY ARE TWO DIFFERENT CALLS.</strong> They are two
 * different conversations with the server: one asks for a code to be SENT, the other
 * hands one back to be CHECKED. The tests below stub BOTH, and the "Send code" tests
 * assert that the send goes to the issue route and NOT to the step endpoint — because
 * the step endpoint verifies a code, and a send carries no code to verify.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

/** A passing step response. */
const PASSED: StepSubmissionResponse = {
  stepType: 'PHONE_OTP',
  passed: true,
  nextStep: null,
  completedSteps: ['PHONE_OTP'],
};

/** An issued-code response. */
const ISSUED = {
  channel: 'PHONE',
  expiresAt: '2026-12-11T02:29:44.952142163Z',
  ttlSeconds: 300,
};

/** Renders a step inside the providers it needs. */
function renderStep(element: React.ReactElement) {
  return render(<I18nProvider initialLocale="bn">{element}</I18nProvider>);
}

/** The props every step gets. */
const PROPS = {
  stepType: 'PHONE_OTP',
  index: 0,
  total: 3,
  onPassed: vi.fn(),
  onBack: vi.fn(),
  onCancel: vi.fn(),
};

describe('the shared OTP step', () => {
  it('sends the phone number to the OTP issue route', async () => {
    const user = userEvent.setup();
    const requestOtp = vi.spyOn(verifyApi, 'requestOtp').mockResolvedValue(ISSUED);
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    renderStep(<PhoneOtpStep {...PROPS} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(requestOtp).toHaveBeenCalledWith('phone', '01712345678');
    });

    // AND THE STEP ENDPOINT IS NOT CALLED FOR THE SEND. The step endpoint VERIFIES a
    // code; a send carries no code, so it would be refused with
    // session.otp_code_required — and the customer was told "The code you entered was
    // not sent."
    expect(submitStep).not.toHaveBeenCalled();
  });

  it('sends the email address to the OTP issue route', async () => {
    const user = userEvent.setup();
    const requestOtp = vi.spyOn(verifyApi, 'requestOtp').mockResolvedValue(ISSUED);
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    renderStep(<EmailOtpStep {...PROPS} stepType="EMAIL_OTP" />);

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'customer@example.com');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(requestOtp).toHaveBeenCalledWith('email', 'customer@example.com');
    });

    expect(submitStep).not.toHaveBeenCalled();
  });

  it('asks for the code once the contact detail has been sent', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'requestOtp').mockResolvedValue(ISSUED);
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    renderStep(<PhoneOtpStep {...PROPS} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    // The code field appears. This is the two-phase contract: the detail is bound
    // first, then the code is verified.
    await waitFor(() => {
      expect(screen.getByLabelText('যাচাইকরণ কোড')).toBeInTheDocument();
    });
  });

  it('sends the code with the contact detail on the second phase', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'requestOtp').mockResolvedValue(ISSUED);
    const submitStep = vi
      .spyOn(verifyApi, 'submitStep')
      .mockResolvedValue({ ...PASSED, passed: false, stepType: 'PHONE_OTP' });
    renderStep(<PhoneOtpStep {...PROPS} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(screen.getByLabelText('যাচাইকরণ কোড')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('যাচাইকরণ কোড'), '123456');
    await user.click(screen.getByRole('button', { name: 'যাচাই করুন' }));

    // THE VERIFY PHASE GOES TO THE STEP ENDPOINT, because that is where the code is
    // checked.
    await waitFor(() => {
      expect(submitStep).toHaveBeenLastCalledWith('PHONE_OTP', {
        result: {
          phone: '01712345678',
          otp: '123456',
        },
      });
    });
  });

  it('moves on when the code is accepted', async () => {
    const user = userEvent.setup();
    const onPassed = vi.fn();
    vi.spyOn(verifyApi, 'requestOtp').mockResolvedValue(ISSUED);
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      passed: false,
      stepType: 'PHONE_OTP',
    });
    renderStep(<PhoneOtpStep {...PROPS} onPassed={onPassed} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(screen.getByLabelText('যাচাইকরণ কোড')).toBeInTheDocument();
    });

    // The server accepts the second submission.
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      stepType: 'PHONE_OTP',
    });

    await user.type(screen.getByLabelText('যাচাইকরণ কোড'), '123456');
    await user.click(screen.getByRole('button', { name: 'যাচাই করুন' }));

    await waitFor(() => {
      expect(onPassed).toHaveBeenCalled();
    });
  });

  it('labels the email field as an email, not as the customer reference', () => {
    vi.spyOn(verifyApi, 'requestOtp').mockResolvedValue(ISSUED);
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    renderStep(<EmailOtpStep {...PROPS} stepType="EMAIL_OTP" />);

    // The old fork labelled the email input "Customer reference", which told the
    // customer to type their email into a box asking for something else entirely.
    expect(screen.getByLabelText('ইমেইল ঠিকানা')).toBeInTheDocument();
    expect(screen.queryByLabelText('কাস্টমার রেফারেন্স')).not.toBeInTheDocument();
  });

  it('uses the phone keypad for the phone field and the email keyboard for the email field', () => {
    vi.spyOn(verifyApi, 'requestOtp').mockResolvedValue(ISSUED);
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);

    const { unmount } = renderStep(<PhoneOtpStep {...PROPS} />);
    expect(screen.getByLabelText('মোবাইল নম্বর')).toHaveAttribute('inputmode', 'tel');
    unmount();

    renderStep(<EmailOtpStep {...PROPS} stepType="EMAIL_OTP" />);
    expect(screen.getByLabelText('ইমেইল ঠিকানা')).toHaveAttribute('inputmode', 'email');
  });
});

/**
 * THE SEND FAILED.
 *
 * <p><strong>THE CASE THE CUSTOMER REPORTED.</strong> They typed their mobile number,
 * clicked "Send code", and the app said "The code you entered was not sent. Check it
 * and try again." — a message about a code they had not typed, on a button that had
 * never asked for one.
 *
 * <p>The cause was that the send went through the step endpoint, which VERIFIES a code
 * and refuses a submission that carries none. The send now goes to the route that owns
 * it, and a failure of THAT call is reported as a failure to send.
 */
describe('the shared OTP step — a send that fails', () => {
  it('shows the server\'s own message when the number cannot be used', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'requestOtp').mockRejectedValue(
      new ApiError(
        'session.otp_invalid_contact',
        'That is not a mobile number we can use.',
        {},
        '',
        422,
      ),
    );
    renderStep(<PhoneOtpStep {...PROPS} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(
        screen.getAllByText('এটি এমন মোবাইল নম্বর নয় যা আমরা ব্যবহার করতে পারি। অনুগ্রহ করে যাচাই করুন।')
          .length,
      ).toBeGreaterThan(0);
    });

    // AND THE CUSTOMER IS NOT ASKED FOR A CODE. Nothing was sent, so there is no code
    // to type.
    expect(screen.queryByLabelText('যাচাইকরণ কোড')).not.toBeInTheDocument();
  });

  it('does NOT show the code-was-not-sent message when the send fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'requestOtp').mockRejectedValue(
      new ApiError(
        'session.otp_invalid_contact',
        'That is not a mobile number we can use.',
        {},
        '',
        422,
      ),
    );
    renderStep(<PhoneOtpStep {...PROPS} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(
        screen.getAllByText('এটি এমন মোবাইল নম্বর নয় যা আমরা ব্যবহার করতে পারি। অনুগ্রহ করে যাচাই করুন।')
          .length,
      ).toBeGreaterThan(0);
    });

    // THE MESSAGE THE CUSTOMER REPORTED IS NOT SHOWN. It talks about a code they
    // entered, and they entered none — they typed a number and pressed a button. The
    // failure is a failure to SEND, and the message says so.
    expect(
      screen.queryByText('কোডটি সঠিক নয়। আবার লিখুন, না হলে নতুন কোড চাইুন।'),
    ).not.toBeInTheDocument();
  });

  it('shows a plain message when the client does not recognise the failure', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'requestOtp').mockRejectedValue(
      new ApiError('session.some_code_from_the_future', 'An internal sentence.', {}, '', 500),
    );
    renderStep(<PhoneOtpStep {...PROPS} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    // The customer is told the truth — the code could not be sent — without the app
    // showing an internal sentence or a raw identifier.
    await waitFor(() => {
      expect(
        screen.getAllByText('কোড পাঠানো যায়নি। নম্বরটি যাচাই করে আবার চেষ্টা করুন।').length,
      ).toBeGreaterThan(0);
    });
  });

  it('lets the customer try again after a failed send', async () => {
    const user = userEvent.setup();
    const requestOtp = vi
      .spyOn(verifyApi, 'requestOtp')
      .mockRejectedValueOnce(
        new ApiError('session.otp_resend_limit', 'Too many codes.', {}, '', 422),
      )
      .mockResolvedValueOnce(ISSUED);
    renderStep(<PhoneOtpStep {...PROPS} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(
        screen.getAllByText('এই নম্বরে অনেকবার কোড পাঠানো হয়েছে। অনুগ্রহ করে অপেক্ষা করে আবার চেষ্টা করুন।')
          .length,
      ).toBeGreaterThan(0);
    });

    // The button is still there, and a second attempt reaches the server.
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(screen.getByLabelText('যাচাইকরণ কোড')).toBeInTheDocument();
    });
    expect(requestOtp).toHaveBeenCalledTimes(2);
  });
});

/**
 * THE REPEAT VERIFICATION.
 *
 * <p><strong>THE CASE THE CUSTOMER REPORTED.</strong> They verified their phone, closed
 * the page, came back and entered the same code — and the app said "The PHONE_OTP step
 * has already been completed", did not move on, and the Back button did nothing.
 *
 * <p>The server now answers a repeat with {@code alreadyCompleted: true} and a SUCCESS,
 * because the OTP module checked the code and the code was right. The client must
 * treat that as a SUCCESS and move on — and a WRONG code must still be refused, and
 * must NOT move on.
 */
describe('the shared OTP step — a repeat verification', () => {
  it('moves on when the server says the step was already completed', async () => {
    const user = userEvent.setup();
    const onPassed = vi.fn();

    vi.spyOn(verifyApi, 'requestOtp').mockResolvedValue(ISSUED);

    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      passed: false,
      alreadyCompleted: true,
      nextStep: { type: 'BRANCH_DETAILS', index: 1, completed: false },
      stepType: 'PHONE_OTP',
    });

    renderStep(<PhoneOtpStep {...PROPS} onPassed={onPassed} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(screen.getByLabelText('যাচাইকরণ কোড')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('যাচাইকরণ কোড'), '111111');
    await user.click(screen.getByRole('button', { name: 'যাচাই করুন' }));

    await waitFor(() => {
      expect(onPassed).toHaveBeenCalled();
    });

    // AND NO ERROR IS SHOWN. The customer's code was right; showing them an error
    // would be a lie.
    expect(
      screen.queryByText('কোডটি সঠিক নয়। আবার লিখুন, না হলে নতুন কোড চাইুন।'),
    ).not.toBeInTheDocument();

    expect(submitStep).toHaveBeenLastCalledWith('PHONE_OTP', {
      result: {
        phone: '01712345678',
        otp: '111111',
      },
    });
  });

  it('does NOT move on when the code is wrong', async () => {
    const user = userEvent.setup();
    const onPassed = vi.fn();

    // The SEND succeeds — the code goes out, and it does NOT go through the step
    // endpoint — and the VERIFY is refused. The two phases are separate requests, and
    // only the second one carries a code.
    vi.spyOn(verifyApi, 'requestOtp').mockResolvedValue(ISSUED);

    const submitStep = vi.spyOn(verifyApi, 'submitStep');

    submitStep.mockRejectedValueOnce(
      new ApiError('OTP_INVALID', 'That code is not correct.', {}, '', 422),
    );

    renderStep(<PhoneOtpStep {...PROPS} onPassed={onPassed} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(screen.getByLabelText('যাচাইকরণ কোড')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('যাচাইকরণ কোড'), '222222');
    await user.click(screen.getByRole('button', { name: 'যাচাই করুন' }));

    // THE WRONG CODE IS STILL REFUSED, and the customer is told. The message appears
    // twice on purpose — once in the shell's error area and once beside the field,
    // because "the code is wrong" and "the code has expired" need different actions.
    await waitFor(() => {
      expect(
        screen.getAllByText('কোডটি সঠিক নয়। আবার লিখুন, না হলে নতুন কোড চাইুন।').length,
      ).toBeGreaterThan(0);
    });

    expect(onPassed).not.toHaveBeenCalled();
  });
});
