import type { StepComponentProps } from '../stepRegistry';
import { OtpStep } from './OtpStep';
import { PHONE_CHANNEL } from './otpChannels';

/**
 * The {@code PHONE_OTP} step.
 *
 * <p><strong>Why the phone is asked for and the code is entered separately.</strong> The
 * server's contract has two phases: a phone number that gets bound to the session, and
 * then a code that verifies it. Both go to the same step endpoint — the server decides
 * which phase it is in from the payload — so the client sends the number, waits for the
 * server's answer, and then sends the code.
 *
 * <p><strong>Why the number is never sent anywhere else.</strong> The number goes in the
 * request body to the API and nowhere else. It is not put in the store, not put in the
 * URL, and not logged. The store keeps the LAST FOUR DIGITS, which is what the customer
 * needs to recognise their own number.
 *
 * <p><strong>Why this is a wrapper and not a copy.</strong> The step is the shared
 * {@link OtpStep} with the phone channel's description. The behaviour lives in one place,
 * so a fix to the OTP flow reaches both channels.
 */
export function PhoneOtpStep(props: StepComponentProps) {
  return (
    <OtpStep
      spec={PHONE_CHANNEL}
      index={props.index}
      total={props.total}
      onPassed={props.onPassed}
      onBack={props.onBack}
      onCancel={props.onCancel}
    />
  );
}

export default PhoneOtpStep;
