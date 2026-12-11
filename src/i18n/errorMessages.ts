import { translate, type Locale } from './index';

/**
 * The server's error codes, as customer-facing messages.
 *
 * <p><strong>Why this table exists.</strong> The server returns a stable machine-readable
 * code — {@code OTP_INVALID}, {@code FACE_MISMATCH} — and a message written for logs and
 * for the bank's developers. Neither should reach a customer: the log message may name
 * internals, and the code is not Bangla.
 *
 * <p>So every code is mapped to a message in the catalogue, and the customer sees the
 * catalogue entry. An unmapped code falls back to the server's own message, which is
 * better than showing a raw code — but it is a defect, and the i18n check script is what
 * makes it visible.
 */
export const ERROR_CODES = [
  'DOCUMENT_QUALITY_FAILED',
  'DOCUMENT_NOT_FOUND',
  'FACE_MISMATCH',
  'LIVENESS_FAILED',
  'OTP_INVALID',
  'OTP_EXPIRED',
  'OTP_ATTEMPTS_EXCEEDED',
  'STEP_ALREADY_COMPLETED',
  'SESSION_EXPIRED',
  'RATE_LIMITED',
  'VALIDATION_FAILED',
] as const;

/**
 * The error code type.
 */
export type ErrorCode = (typeof ERROR_CODES)[number];

/**
 * Translates a server error code into a customer-facing message.
 *
 * @param code the server's code, e.g. {@code OTP_INVALID}
 * @param locale the locale to translate into
 * @param fallback the server's own message, used when the code is not mapped
 * @param params the values to interpolate into the message
 * @returns the message to show the customer
 */
export function translateErrorCode(
  code: string | null | undefined,
  locale: Locale,
  fallback?: string,
  params?: Record<string, string | number>,
): string {
  if (code === null || code === undefined || code === '') {
    return fallback ?? '';
  }

  const key = `errors.${code}`;
  const translated = translate(locale, key, params);

  // The translate function falls back to the KEY itself when nothing is found. A key
  // coming back means the code is not in the catalogue, so the server's message is used
  // instead — a real sentence beats a raw identifier in front of a customer.
  if (translated === key) {
    return fallback ?? code;
  }

  return translated;
}
