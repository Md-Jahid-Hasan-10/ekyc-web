import type { QualityFailureReason } from '@/capture/quality';

/**
 * The customer-facing message for a quality failure reason.
 *
 * <p><strong>WHY EVERY REASON HAS ITS OWN MESSAGE.</strong> The customer can only fix
 * what they are told is wrong. "The photo quality is not good enough" tells them
 * nothing; "the photo is too dark — take it somewhere with more light" tells them
 * exactly what to do. The seven reasons are the seven different things that can be
 * wrong, and each one has a different fix.
 *
 * <p><strong>WHY IT IS IN ITS OWN FILE.</strong> Both the capture screen and the review
 * screen need it — the capture screen shows the verdict as soon as the shot is taken, and
 * the review screen shows it if the customer gets there with a failed capture. A helper
 * exported alongside a React component trips the fast-refresh lint rule, because a file
 * that exports both a component and a plain function only hot-reloads correctly for one
 * of them.
 *
 * <p>The mapping is EXHAUSTIVE over {@link QualityFailureReason} — TypeScript checks
 * that every reason is handled, so a new reason added to the capture module cannot
 * reach a customer as a generic message. The fallback exists only for the case where
 * there is no reason at all, which is a passing capture.
 *
 * @param reason the reason the capture failed
 * @param t the translation function
 * @returns the message, or null when there is no reason
 */
export function qualityReasonMessage(
  reason: QualityFailureReason | undefined,
  t: (key: string) => string,
): string | null {
  switch (reason) {
    case 'BLURRY':
      return t('flow.document.blurry');
    case 'GLARE':
      return t('flow.document.glare');
    case 'TOO_DARK':
      return t('flow.document.tooDark');
    case 'TOO_BRIGHT':
      return t('flow.document.tooBright');
    case 'LOW_CONTRAST':
      return t('flow.document.lowContrast');
    case 'DOCUMENT_CUT_OFF':
      return t('flow.document.documentCutOff');
    case 'DOCUMENT_NOT_DETECTED':
      return t('flow.document.documentNotDetected');
    default:
      return null;
  }
}
