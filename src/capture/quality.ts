import { computeMetrics, type Point, type QualityMetrics } from './metrics';
import { toGray, type GrayImage, type RgbaImage } from './image';
import {
  QUALITY_THRESHOLDS,
  type CaptureQualityThresholds,
} from './qualityThresholds';

/**
 * The quality assessment — the pass/fail decision.
 *
 * <p><strong>What this is NOT.</strong> This is not the control. MASTER.md task 8.13's
 * server-side gate is the authoritative check, because a client can bypass anything that
 * runs in a browser — the customer can turn the camera off and upload a file chosen from
 * their camera roll, and nothing in this module can stop them. This module exists so the
 * customer finds out at the point of capture that their photo is too dark, instead of after
 * an upload, a server round trip and a rejection.
 *
 * <p><strong>Why the thresholds are the server's.</strong> Because the two checks must
 * agree. A customer who passes this check and fails the server's has been told their photo
 * is fine and then had it rejected with no explanation of what was wrong with it. The
 * numbers come from {@code qualityThresholds.json}, which mirrors the contracts repo's copy
 * and is checked against it by {@code npm run check:thresholds}.
 */

/**
 * The reason a capture failed.
 *
 * <p><strong>These are the SPECIFIC reasons, not one generic "bad image".</strong> The
 * customer-facing message tells them what to fix — "the photo is too dark", "the edge of the
 * document is cut off" — and a reviewer can see which check failed. The umbrella reason code
 * is the server's {@code DOCUMENT_QUALITY_FAILED}; these are its sub-reasons.
 */
export type QualityFailureReason =
  | 'BLURRY'
  | 'GLARE'
  | 'TOO_DARK'
  | 'TOO_BRIGHT'
  | 'LOW_CONTRAST'
  | 'DOCUMENT_CUT_OFF'
  | 'DOCUMENT_NOT_DETECTED';

/**
 * The assessment of one capture.
 */
export interface QualityAssessment {
  /** Whether the capture passed the quality gate. */
  readonly passed: boolean;
  /**
   * Why it failed, when it did.
   *
   * <p>Only the FIRST failure is reported, and the order the checks run in is fixed. The
   * order is the order a customer can act on: framing first, because a document that is
   * cut off cannot be fixed by better lighting; then blur; then glare; then exposure. A
   * customer who is told "too dark" and then moves to a brighter room, only to be told
   * "blurry", has been sent round in a circle.
   */
  readonly reason?: QualityFailureReason;
  /** The metrics the decision was made from. */
  readonly metrics: QualityMetrics;
}

/**
 * Assesses a capture.
 *
 * @param image the capture, in greyscale
 * @param thresholds the shared thresholds
 */
export function assessQuality(
  image: GrayImage,
  thresholds: CaptureQualityThresholds = QUALITY_THRESHOLDS,
): QualityAssessment {
  const metrics = computeMetrics(image, thresholds);

  // -- 1. BLUR --------------------------------------------------------------
  // The blur check comes FIRST, before the framing check, and the order is not
  // arbitrary.
  //
  // A blurry photo has no sharp edges, so the edge detector finds nothing, so the
  // document is never located and the framing check has nothing to check. If framing
  // were checked first, every blurry capture would be reported as "we could not find
  // your document" — which is true and completely useless. The customer moved the
  // phone; the fix is to hold it still, and "hold it still" is what a blur diagnosis
  // says.
  //
  // So blur is checked first because it is the check that can explain the others.
  if (metrics.sharpness < thresholds.blur.minVariance) {
    return { passed: false, reason: 'BLURRY', metrics };
  }

  // -- 2. FRAMING -----------------------------------------------------------
  // A document that is cut off cannot be fixed by better lighting, so it is checked
  // before the lighting. The customer is told to move the phone back, not to find a
  // lamp.
  if (metrics.document === null) {
    return { passed: false, reason: 'DOCUMENT_NOT_DETECTED', metrics };
  }

  if (!isFullyInsideFrame(metrics.document, image, thresholds)) {
    return { passed: false, reason: 'DOCUMENT_CUT_OFF', metrics };
  }

  // -- 3. GLARE -------------------------------------------------------------
  if (metrics.glareRatio > thresholds.glare.maxRatio) {
    return { passed: false, reason: 'GLARE', metrics };
  }

  // -- 4. EXPOSURE ----------------------------------------------------------
  // The MEAN is checked before the CONTRAST, and the order matters.
  //
  // A photograph of a blank card is flat — every pixel the same — and the mean of a
  // flat white card is very high, so a mean-only check would report it as OVEREXPOSED
  // and tell the customer to turn the brightness down. Turning the brightness down on
  // a blank card does not help, because the card is blank.
  //
  // But the opposite order breaks too, and more subtly. A uniformly DARKENED photo
  // has a small spread for the same reason it has a small mean: the whole image is
  // scaled down, so the contrast scales with it. Checking the spread first would
  // report a dark photo as "no contrast" and tell the customer to increase the
  // contrast — when the actual problem is that the room is dark.
  //
  // The mean is checked first because it is the more SPECIFIC diagnosis, and because a
  // customer in a dark room who is told "the photo is too dark" will turn the lights
  // on — which fixes the contrast too.
  if (metrics.meanExposure < thresholds.exposure.minMean) {
    return { passed: false, reason: 'TOO_DARK', metrics };
  }

  // The contrast ratio catches what the mean cannot: a photo that is neither dark nor
  // bright but has nothing in it.
  //
  // It is checked BEFORE the "too bright" bound, because a flat white card is above
  // the bright bound AND flat, and "we cannot see any detail on the card" is the
  // diagnosis that helps. "The photo is too bright" would send the customer off to
  // adjust the brightness of a card that has nothing on it.
  if (metrics.contrastRatio < thresholds.exposure.minContrastRatio) {
    return { passed: false, reason: 'LOW_CONTRAST', metrics };
  }

  if (metrics.meanExposure > thresholds.exposure.maxMean) {
    return { passed: false, reason: 'TOO_BRIGHT', metrics };
  }

  return { passed: true, metrics };
}

/**
 * Whether the detected document is fully inside the frame.
 *
 * <p><strong>Why the CORNER check alone is not enough.</strong> A corner outside the frame is
 * by definition a cut-off edge, but a cut-off corner is exactly what the detector CANNOT
 * see: the edge of a document that runs off the picture is not a corner, it is a line
 * running to the border of the image. So the corner check only catches a document whose
 * corner is detected near the edge, and a document that has been cut in half is detected
 * as a shape whose visible boundary lies flat against the frame.
 *
 * <p><strong>So the framing check has two parts.</strong> The corners must be inside the
 * frame with a margin, AND the document's boundary must not RUN ALONG the frame's border.
 * The second part is what catches the cut-off document: its edge follows the image edge,
 * because that is where the picture stops.
 *
 * <p>The margin is applied because a corner that touches the very edge of the frame has no
 * margin to tell whether it is cut off, and in practice it is.
 */
export function isFullyInsideFrame(
  document: NonNullable<QualityMetrics['document']>,
  image: GrayImage,
  thresholds: CaptureQualityThresholds = QUALITY_THRESHOLDS,
): boolean {
  const inset = thresholds.frame.minCornerInset;

  const corners = [document.topLeft, document.topRight, document.bottomRight, document.bottomLeft];

  for (const corner of corners) {
    if (
      corner.x < inset ||
      corner.y < inset ||
      corner.x > image.width - 1 - inset ||
      corner.y > image.height - 1 - inset
    ) {
      return false;
    }
  }

  // The document must also cover enough of the frame. A detection that found a small
  // rectangle somewhere in a photograph of a document is not a detection of the document,
  // and accepting it would pass a capture of a document held far away.
  const area = polygonArea(corners);
  const frameArea = image.width * image.height;
  if (frameArea === 0 || area / frameArea < thresholds.frame.minAreaRatio) {
    return false;
  }

  return !runsAlongFrameBorder(corners, image, thresholds);
}

/**
 * Whether the document's boundary runs along the frame's border.
 *
 * <p><strong>What it measures.</strong> For each of the four sides of the detected
 * quadrilateral, it asks whether the side lies against the edge of the picture — that is,
 * whether the side's line is within the inset of the frame's edge for a long enough stretch
 * of its length.
 *
 * <p><strong>Why the side, and not the corner.</strong> A cut-off document's cut edge is a
 * line, and it lies flat against the frame. Its corners are the two points where that line
 * meets the frame, and those corners ARE inside the picture. So the corner check passes and
 * the framing is wrong — which is exactly the failure this catches.
 *
 * <p><strong>Why a fraction of the side and not the whole side.</strong> A document that
 * fills the frame but is entirely inside it would have sides near the border at both ends
 * without any of them actually touching. Requiring a substantial fraction of the side to
 * lie against the border means only a genuinely cut edge counts.
 */
export function runsAlongFrameBorder(
  corners: readonly Point[],
  image: GrayImage,
  thresholds: CaptureQualityThresholds = QUALITY_THRESHOLDS,
): boolean {
  const inset = thresholds.frame.minCornerInset;

  // The fraction of a side that must lie against the border for the side to count as
  // cut off. A side that is merely CLOSE to the border is not cut off.
  const requiredFraction = 0.5;

  for (let i = 0; i < corners.length; i += 1) {
    const from = corners[i];
    const to = corners[(i + 1) % corners.length];
    if (from === undefined || to === undefined) {
      continue;
    }

    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length === 0) {
      continue;
    }

    // The number of sample points along the side that lie against the border.
    const samples = Math.max(2, Math.ceil(length));
    let against = 0;

    for (let s = 0; s <= samples; s += 1) {
      const t = s / samples;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;

      const touchesLeft = x <= inset;
      const touchesRight = x >= image.width - 1 - inset;
      const touchesTop = y <= inset;
      const touchesBottom = y >= image.height - 1 - inset;

      if (touchesLeft || touchesRight || touchesTop || touchesBottom) {
        against += 1;
      }
    }

    if (against / (samples + 1) >= requiredFraction) {
      return true;
    }
  }

  return false;
}

/**
 * The area of a polygon, by the shoelace formula.
 */
export function polygonArea(points: readonly { x: number; y: number }[]): number {
  if (points.length < 3) {
    return 0;
  }

  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const current = points[i];
    const next = points[(i + 1) % points.length];
    if (current === undefined || next === undefined) {
      continue;
    }
    sum += current.x * next.y - next.x * current.y;
  }

  return Math.abs(sum) / 2;
}

/**
 * Assesses an RGBA capture.
 *
 * <p>A convenience wrapper, so the caller does not have to remember to convert first.
 */
export function assessRgbaQuality(
  image: RgbaImage,
  thresholds: CaptureQualityThresholds = QUALITY_THRESHOLDS,
): QualityAssessment {
  return assessQuality(toGray(image), thresholds);
}
