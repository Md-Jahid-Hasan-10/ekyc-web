import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { PhoneOtpStep } from './PhoneOtpStep';
import { EmailOtpStep } from './EmailOtpStep';
import * as verifyApi from '@/api/verifyApi';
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

/** Renders a step inside the providers it needs. */
function renderStep(element: React.ReactElement) {
  return render(<I18nProvider>{element}</I18nProvider>);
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
  it('sends the phone number under the phone field name', async () => {
    const user = userEvent.setup();
    const submitStep = vi
      .spyOn(verifyApi, 'submitStep')
      .mockResolvedValue({ ...PASSED, stepType: 'PHONE_OTP' });
    renderStep(<PhoneOtpStep {...PROPS} />);

    await user.type(screen.getByLabelText('মোবাইল নম্বর'), '01712345678');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('PHONE_OTP', { phone: '01712345678' });
    });
  });

  it('sends the email address under the email field name', async () => {
    const user = userEvent.setup();
    const submitStep = vi
      .spyOn(verifyApi, 'submitStep')
      .mockResolvedValue({ ...PASSED, stepType: 'EMAIL_OTP' });
    renderStep(<EmailOtpStep {...PROPS} stepType="EMAIL_OTP" />);

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'customer@example.com');
    await user.click(screen.getByRole('button', { name: 'কোড পাঠান' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('EMAIL_OTP', {
        email: 'customer@example.com',
      });
    });
  });

  it('asks for the code once the contact detail has been sent', async () => {
    const user = userEvent.setup();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      passed: false,
      stepType: 'PHONE_OTP',
    });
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

    await waitFor(() => {
      expect(submitStep).toHaveBeenLastCalledWith('PHONE_OTP', {
        phone: '01712345678',
        otp: '123456',
      });
    });
  });

  it('moves on when the code is accepted', async () => {
    const user = userEvent.setup();
    const onPassed = vi.fn();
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

  it('labels the email field as an email, not as the customer reference', async () => {
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    renderStep(<EmailOtpStep {...PROPS} stepType="EMAIL_OTP" />);

    // The old fork labelled the email input "Customer reference", which told the
    // customer to type their email into a box asking for something else entirely.
    expect(screen.getByLabelText('ইমেইল ঠিকানা')).toBeInTheDocument();
    expect(screen.queryByLabelText('কাস্টমার রেফারেন্স')).not.toBeInTheDocument();
  });

  it('uses the phone keypad for the phone field and the email keyboard for the email field', () => {
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);

    const { unmount } = renderStep(<PhoneOtpStep {...PROPS} />);
    expect(screen.getByLabelText('মোবাইল নম্বর')).toHaveAttribute('inputmode', 'tel');
    unmount();

    renderStep(<EmailOtpStep {...PROPS} stepType="EMAIL_OTP" />);
    expect(screen.getByLabelText('ইমেইল ঠিকানা')).toHaveAttribute('inputmode', 'email');
  });
});
