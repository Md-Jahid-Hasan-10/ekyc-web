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
 * <p><strong>AND WHY THE MESSAGE DEPENDS ON WHAT WAS PHOTOGRAPHED.</strong> A customer taking a
 * selfie must never be told that "one edge of the document is outside the photo" — they are
 * not photographing a document, and the advice does not apply to what they are holding. The
 * same reason code therefore has a different message for a face than it has for a document,
 * and the two vocabularies are kept apart.
 *
 * <p>The mapping is EXHAUSTIVE over {@link QualityFailureReason} — TypeScript checks
 * that every reason is handled, so a new reason added to the capture module cannot
 * reach a customer as a generic message. The fallback exists only for the case where
 * there is no reason at all, which is a passing capture.
 *
 * <p><strong>AND WHY THE DOCUMENT-ONLY REASONS MAP TO A FACE MESSAGE TOO.</strong> A face
 * capture can never produce {@code DOCUMENT_CUT_OFF} or {@code DOCUMENT_NOT_DETECTED} — the
 * framing check does not run for a face at all. But the mapping is total anyway, and it maps
 * them to a face-safe key rather than to null. That keeps the switch exhaustive AND makes
 * "no document wording on a face screen" an absolute: if a future change ever did produce one
 * of these reasons for a face, the customer would still be told something about their face.
 *
 * @param reason the reason the capture failed
 * @param t the translation function
 * @param subject what the capture is a photograph of
 * @returns the message, or null when there is no reason
 */
export function qualityReasonMessage(
  reason: QualityFailureReason | undefined,
  t: (key: string) => string,
  subject: QualityMessageSubject = 'DOCUMENT',
): string | null {
  if (reason === undefined) {
    return null;
  }

  if (subject === 'FACE') {
    return t(faceKey(reason));
  }

  if (subject === 'CARD') {
    return t(cardKey(reason));
  }

  return t(documentKey(reason));
}

/**
 * The vocabulary a quality message is written in.
 *
 * <p><strong>WHY THIS IS NOT THE CAPTURE MODULE'S {@code CaptureSubject}.</strong> The capture
 * subject answers "HOW is this photograph judged and rectified?" — a measurement question.
 * This answers "what do we CALL the thing in the customer's hands?" — a copy question.
 *
 * <p><strong>AND WHY THE TWO HAVE TO BE SEPARATE.</strong> A national identity card is
 * judged EXACTLY like a document: the detector finds it, the framing check verifies it, and
 * the auto-crop rectifies it to the card's own 1024 x 640, which is what the OCR reads. But
 * it is not CALLED a document — the customer's screen says "Keep the whole card inside the
 * frame", and then told them "one edge of the document is outside the photo". The screen
 * contradicted itself, and named a thing the customer was not holding.
 *
 * <p>So the card needs its own vocabulary and NOT its own capture subject. Adding a
 * {@code 'CARD'} to the capture subject would force a third branch into every place the
 * capture module decides how to measure and rectify, where the card's arm would be a
 * byte-for-byte copy of the document's arm — dead code that exists only to satisfy a type.
 */
export type QualityMessageSubject = 'DOCUMENT' | 'CARD' | 'FACE';

/**
 * The DOCUMENT vocabulary's key for each reason.
 *
 * <p>Exhaustive, with no default: a new {@link QualityFailureReason} becomes a COMPILE
 * error here rather than a silent fall-through to some other reason's wording.
 */
function documentKey(reason: QualityFailureReason): string {
  switch (reason) {
    case 'BLURRY':
      return 'flow.document.blurry';
    case 'GLARE':
      return 'flow.document.glare';
    case 'TOO_DARK':
      return 'flow.document.tooDark';
    case 'TOO_BRIGHT':
      return 'flow.document.tooBright';
    case 'LOW_CONTRAST':
      return 'flow.document.lowContrast';
    case 'DOCUMENT_CUT_OFF':
      return 'flow.document.documentCutOff';
    case 'DOCUMENT_NOT_DETECTED':
      return 'flow.document.documentNotDetected';
  }
}

/**
 * The CARD vocabulary's key for each reason.
 *
 * <p><strong>WHY THE PHOTOGRAPH-LEVEL REASONS ARE THE SAME WORDS AS THE DOCUMENT'S.</strong>
 * "The photo is blurry" and "the photo is too dark" describe the PHOTOGRAPH, not the thing
 * photographed — and a customer's photograph of their card really is blurry. Forcing a
 * difference there would be a translation improvement nobody asked for.
 *
 * <p><strong>WHY THE TWO THAT NAME THE OBJECT ARE DIFFERENT.</strong> "One edge of the CARD
 * is outside the photo" and "the CARD could not be found" name the thing the customer is
 * holding, and those are the two that must say card. They are also the two that let a test
 * tell the vocabularies apart — the photograph-level strings are word-for-word identical.
 */
function cardKey(reason: QualityFailureReason): string {
  switch (reason) {
    case 'BLURRY':
      return 'flow.nid.blurry';
    case 'GLARE':
      return 'flow.nid.glare';
    case 'TOO_DARK':
      return 'flow.nid.tooDark';
    case 'TOO_BRIGHT':
      return 'flow.nid.tooBright';
    case 'LOW_CONTRAST':
      return 'flow.nid.lowContrast';
    case 'DOCUMENT_CUT_OFF':
      return 'flow.nid.cardCutOff';
    case 'DOCUMENT_NOT_DETECTED':
      return 'flow.nid.cardNotDetected';
  }
}

/**
 * The FACE vocabulary's key for each reason.
 *
 * <p><strong>WHY THE TWO DOCUMENT-ONLY REASONS SHARE ONE KEY HERE.</strong> Both of them
 * mean "the face could not be seen in the frame", and a customer holding a phone does not
 * care which of the two technical reasons it was. The mapping stays total — so the two
 * reasons still land on a message about the frame rather than about a document's edge.
 */
function faceKey(reason: QualityFailureReason): string {
  switch (reason) {
    case 'BLURRY':
      return 'flow.face.blurry';
    case 'GLARE':
      return 'flow.face.glare';
    case 'TOO_DARK':
      return 'flow.face.tooDark';
    case 'TOO_BRIGHT':
      return 'flow.face.tooBright';
    case 'LOW_CONTRAST':
      return 'flow.face.lowContrast';
    case 'DOCUMENT_CUT_OFF':
    case 'DOCUMENT_NOT_DETECTED':
      return 'flow.face.faceNotFramed';
  }
}
