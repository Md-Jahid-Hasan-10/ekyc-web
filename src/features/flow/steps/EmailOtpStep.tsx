import type { StepComponentProps } from '../stepRegistry';
import { OtpStep } from './OtpStep';
import { EMAIL_CHANNEL } from './otpChannels';

/**
 * The {@code EMAIL_OTP} step.
 *
 * <p><strong>Why this step exists at all.</strong> The customer's email is their second
 * contact detail, and only a VERIFIED contact is a deliverable address — see decision
 * D27. An email the bank passed at session creation is stored but not deliverable, so it
 * has to be proven the same way the phone is.
 *
 * <p><strong>Why this is a wrapper and not a copy.</strong> The step is the shared
 * {@link OtpStep} with the email channel's description. The behaviour lives in one place,
 * so a fix to the OTP flow reaches both channels.
 */
export function EmailOtpStep(props: StepComponentProps) {
  return (
    <OtpStep
      spec={EMAIL_CHANNEL}
      index={props.index}
      total={props.total}
      onPassed={props.onPassed}
      onBack={props.onBack}
      onCancel={props.onCancel}
    />
  );
}

export default EmailOtpStep;
