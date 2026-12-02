/**
 * The OTP channels.
 *
 * <p><strong>WHY THE CHANNELS LIVE IN THEIR OWN FILE.</strong> A file that exports a
 * component and plain values cannot be fast-refreshed — React's fast refresh replaces the
 * module wholesale, and the plain values would be re-created with it. The rule that
 * catches this is not a style preference: it is what keeps the boundary real.
 *
 * <p>So the descriptions of the two channels are here, and the component that uses them
 * is in {@code OtpStep.tsx}.
 */

/**
 * The channel.
 */
export type OtpChannel = 'phone' | 'email';

/**
 * How one channel differs from another.
 */
export interface OtpChannelSpec {
  /** The channel. */
  readonly channel: OtpChannel;
  /** The step's type on the server, e.g. {@code PHONE_OTP}. */
  readonly stepType: string;
  /**
   * The field the contact detail travels in.
   *
   * <p>The server's step schemas name the field, so this has to match the contract
   * exactly. It is not a display concern.
   */
  readonly payloadField: string;
  /** The HTML input type. */
  readonly inputType: 'tel' | 'email';
  /** The input's mode hint for a phone keypad. */
  readonly inputMode: 'tel' | 'email';
  /** The input's autocomplete hint. */
  readonly autoComplete: 'tel' | 'email';
  /** The id of the contact-detail input. */
  readonly inputId: string;
  /** The id of the code input. */
  readonly codeInputId: string;
  /** The label for the contact-detail input. */
  readonly labelKey: string;
  /** The description, shown once the code has been sent. */
  readonly descriptionKey: string;
}

/**
 * The phone channel.
 */
export const PHONE_CHANNEL: OtpChannelSpec = {
  channel: 'phone',
  stepType: 'PHONE_OTP',
  payloadField: 'phone',
  inputType: 'tel',
  inputMode: 'tel',
  autoComplete: 'tel',
  inputId: 'phone',
  codeInputId: 'otp',
  labelKey: 'common.phone',
  descriptionKey: 'flow.otp.phoneDescription',
};

/**
 * The email channel.
 */
export const EMAIL_CHANNEL: OtpChannelSpec = {
  channel: 'email',
  stepType: 'EMAIL_OTP',
  payloadField: 'email',
  inputType: 'email',
  inputMode: 'email',
  autoComplete: 'email',
  inputId: 'email',
  codeInputId: 'emailOtp',
  labelKey: 'common.email',
  descriptionKey: 'flow.otp.emailDescription',
};
