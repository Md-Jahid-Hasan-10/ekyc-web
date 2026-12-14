import { autoCrop } from './autoCrop';
import { toGray, type RgbaImage } from './image';
import { assessQuality, isPlausibleDocument, type QualityAssessment } from './quality';
import {
  QUALITY_THRESHOLDS,
  type CaptureQualityThresholds,
} from './qualityThresholds';
import type { CaptureSubject } from './subject';
import type { CaptureQuality } from '@/stores/captureStore';

/**
 * The capture outcome — the pure half of the capture.
 *
 * <p><strong>WHY THE PURE HALF IS ITS OWN MODULE.</strong> The camera cannot be tested in
 * jsdom: there is no {@code getUserMedia}, no {@code <video>}, and no canvas that draws
 * anything. If the logic that decides what a capture IS lives inside the hook, it can only
 * be tested by standing up a real browser — a Playwright run, on a phone, for every change
 * to a threshold.
 *
 * <p>So the decision is a pure function over an image, and the camera is the wrapper around
 * it. The same discipline the auto-crop uses: the part with the logic in it takes pixels
 * and returns a decision, and the part that touches the DOM does the touching and nothing
 * else.
 *
 * <p><strong>WHY THE OUTCOME CARRIES BOTH THE ASSESSMENT AND THE CROPPED IMAGE.</strong>
 * They are two views of the same capture, and the caller needs both: the assessment is
 * what the customer is told, and the cropped image is what the OCR reads. Computing the
 * assessment on the UNCROPPED frame and the crop on the detected quadrilateral means the
 * two never disagree — they are computed from the same frame, in one place.
 */

/**
 * What a capture produced.
 */
export interface CaptureOutcome {
  /**
   * The quality assessment of the frame.
   *
   * <p>Computed on the frame as it was captured, NOT on the cropped image. The thresholds
   * were calibrated on a full frame, and the cropped image has different dimensions and
   * a different region of the picture in it — measuring the cropped image against the
   * frame's thresholds would compare two different things.
   */
  readonly assessment: QualityAssessment;
  /** The image to store and to upload — the rectified one, or the original. */
  readonly image: RgbaImage;
  /** Whether the image was rectified by the auto-crop. */
  readonly cropped: boolean;
}

/**
 * Turns a captured frame into a capture outcome.
 *
 * <p><strong>WHY A CAPTURE THAT FAILS IS STILL AN OUTCOME.</strong> The quality gate is a
 * decision the caller makes, not a precondition for one. A blurry photo still has to be
 * turned into something the customer can be shown and retake, and the failing assessment
 * is what tells them what to fix. Throwing on a failed capture would leave the customer
 * with a black screen and no explanation.
 *
 * @param frame the captured frame, in RGBA
 * @param thresholds the shared thresholds
 * @param subject what the capture is a photograph of
 * @returns the outcome
 */
export function evaluateCapture(
  frame: RgbaImage,
  thresholds: CaptureQualityThresholds = QUALITY_THRESHOLDS,
  subject: CaptureSubject = 'DOCUMENT',
): CaptureOutcome {
  const gray = toGray(frame);
  const assessment = assessQuality(gray, thresholds, subject);

  // A FACE IS NOT RECTIFIED.
  //
  // The auto-crop exists to flatten a document so the OCR reads it square-on, and its
  // output size (1024 x 640) is an identity card's landscape aspect ratio. Applied to a
  // selfie it does not flatten anything — there is no quadrilateral — but it DOES
  // resample the customer's face into a card-shaped rectangle, which is what turned the
  // selfie into a stretched, blurry landscape image.
  //
  // So the original frame IS the outcome for a face. This is the same answer the
  // document path gives when its detection fails, and the same answer the code has
  // always promised: "the capture falls back to the un-cropped frame, which is recorded
  // rather than hidden."
  if (subject === 'FACE') {
    return { assessment, image: frame, cropped: false };
  }

  // THE CROP IS GATED ON THE DETECTION BEING PLAUSIBLE.
  //
  // The auto-crop rectifies whatever quadrilateral the detector returned, and the
  // detector finds a quadrilateral in whatever it can — including the middle of a pale
  // curtain, where it latched onto a 130 x 60 patch and the crop blew it up to
  // 1024 x 640. An eightfold magnification of a fragment is not the customer's card; it
  // is a washed-out rectangle, and the customer was shown it as their photograph.
  //
  // So the crop asks one question first: is this quadrilateral a document at all? The
  // answer is the framing check's OWN area floor — the same ratio that already rejected
  // the spurious detection while the crop went ahead regardless — plus the requirement
  // that the corners are actually in the picture.
  //
  // <p><strong>AND WHY A CUT-OFF CARD IS STILL RECTIFIED.</strong> The plausibility check
  // deliberately does NOT include the border-run, so a card whose edge runs off the
  // picture — a real card, wrongly framed — still passes and is still flattened. Flattening
  // it is what makes it legible to the OCR. The gate here is about a detection being
  // REAL, not about it being well framed.
  const document = assessment.metrics.document;

  if (document === null || !isPlausibleDocument(document, gray, thresholds)) {
    // THE FALLBACK IS THE ORIGINAL FRAME. The assessment still says the capture failed
    // and why — the customer is told "one edge of the card is outside the photo" — and
    // the preview behind the message is now their actual photograph.
    return { assessment, image: frame, cropped: false };
  }

  // The auto-crop rectifies the document, so the OCR that follows reads a square-on
  // image. It falls back to the un-cropped image when the detection fails, which is
  // recorded rather than hidden.
  const cropped = autoCrop(frame, document, thresholds);

  return { assessment, image: cropped.image, cropped: cropped.cropped };
}

/**
 * The capture module's assessment, in the shape the capture store holds.
 *
 * <p><strong>WHY THE STORE'S SHAPE IS NOT THE ASSESSMENT'S SHAPE.</strong> The store holds
 * what the capture step reads later, and it holds flat numbers rather than a nested
 * metrics object. The two shapes are kept apart because the store's shape is part of the
 * persisted contract of the flow, and the metrics object is an implementation detail of
 * the capture module that is free to change.
 *
 * @param assessment the assessment
 * @param cropped whether the image was rectified
 * @returns the store's quality record
 */
export function toStoreQuality(
  assessment: QualityAssessment,
  cropped: boolean,
): CaptureQuality {
  return {
    passed: assessment.passed,
    reason: assessment.reason,
    sharpness: assessment.metrics.sharpness,
    glareRatio: assessment.metrics.glareRatio,
    exposure: assessment.metrics.meanExposure,
    exposureSpread: assessment.metrics.exposureSpread,
    contrastRatio: assessment.metrics.contrastRatio,
    documentDetected: assessment.metrics.document !== null,
    cropped,
  };
}
