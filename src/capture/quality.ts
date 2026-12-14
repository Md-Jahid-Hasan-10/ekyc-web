import { computeMetrics, type Point, type QualityMetrics } from './metrics';
import { toGray, type GrayImage, type RgbaImage } from './image';
import {
  QUALITY_THRESHOLDS,
  type CaptureQualityThresholds,
} from './qualityThresholds';
import type { CaptureSubject } from './subject';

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
 * @param subject what the capture is a photograph of
 */
export function assessQuality(
  image: GrayImage,
  thresholds: CaptureQualityThresholds = QUALITY_THRESHOLDS,
  subject: CaptureSubject = 'DOCUMENT',
): QualityAssessment {
  // THE TWO SUBJECTS ARE ASSESSED BY TWO SEPARATE FUNCTIONS.
  //
  // A document and a face are different photographs, and the checks that make sense for
  // one do not make sense for the other. The document path's body is written out in full
  // below, unchanged, rather than being threaded through with conditionals — a conditional
  // in the middle of the document path is exactly where a regression would hide.
  if (subject === 'FACE') {
    return assessFace(image, thresholds);
  }

  return assessDocument(image, thresholds);
}

/**
 * Assesses a capture of an identity DOCUMENT.
 *
 * <p><strong>THE ORDER MATTERS.</strong> The blur check comes FIRST, before the framing
 * check, and the order is not arbitrary.
 *
 * A blurry photo has no sharp edges, so the edge detector finds nothing, so the document is
 * never located and the framing check has nothing to check. If framing were checked first,
 * every blurry capture would be reported as "we could not find your document" — which is
 * true and completely useless. The customer moved the phone; the fix is to hold it still,
 * and "hold it still" is what a blur diagnosis says.
 *
 * So blur is checked first because it is the check that can explain the others.
 *
 * @param image the capture, in greyscale
 * @param thresholds the shared thresholds
 * @returns the assessment
 */
function assessDocument(
  image: GrayImage,
  thresholds: CaptureQualityThresholds,
): QualityAssessment {
  const metrics = computeMetrics(image, thresholds);

  // -- 1. BLUR --------------------------------------------------------------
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
 * Assesses a capture of a FACE — a selfie.
 *
 * <p><strong>WHY THE ORDER IS DIFFERENT FROM THE DOCUMENT'S.</strong> The blur metric is the
 * variance of the Laplacian, and a Laplacian's response to a second derivative means the
 * variance collapses as the image gets DARKER as well as when it gets blurry. A document does
 * not mind: its text edges survive dimming, so a dark document still measures sharp and is
 * correctly reported as TOO_DARK. A face is mostly smooth skin, and skin does not survive
 * dimming — a face at a mean luminance of 42 measures a sharpness of 28, which is below the
 * shared floor of 45.
 *
 * <p>So with the blur check first, a customer in a dim room is told "the photo is blurry —
 * hold the phone still", which is not what is wrong with it, and holding the phone still does
 * not make the room brighter. The exposure check comes FIRST for a face, so the diagnosis
 * names the thing the customer can actually fix.
 *
 * <p><strong>AND WHY THE FRAMING CHECK IS ABSENT.</strong> There is no document to be fully
 * inside the frame. The check looks for a rectangular outline and asks whether all four of its
 * corners are in the picture; run on a face it finds a spurious quadrilateral in the eye and
 * mouth region and reports the customer's face as a cut-off document. The check is about a
 * document, so a face does not get it.
 *
 * <p><strong>AND WHY THE THRESHOLDS ARE THE SHARED ONES.</strong> Measured over the whole
 * frame — which is the region a face occupies — the shared numbers behave correctly for a
 * selfie: a good face passes, a dim face is TOO_DARK, a blurry face is BLURRY, a flat frame is
 * LOW_CONTRAST. The numbers therefore do not need a second set, and the file that mirrors the
 * contracts repo's thresholds stays untouched.
 *
 * @param image the capture, in greyscale
 * @param thresholds the shared thresholds
 * @returns the assessment
 */
function assessFace(
  image: GrayImage,
  thresholds: CaptureQualityThresholds,
): QualityAssessment {
  const metrics = computeMetrics(image, thresholds, 'FACE');

  // -- 1. EXPOSURE ----------------------------------------------------------
  // The MEAN first, and the CONTRAST with it: a face that is too dark, or a frame with
  // nothing in it, is the common failure, and neither is fixed by holding the phone
  // still.
  if (metrics.meanExposure < thresholds.exposure.minMean) {
    return { passed: false, reason: 'TOO_DARK', metrics };
  }

  if (metrics.contrastRatio < thresholds.exposure.minContrastRatio) {
    return { passed: false, reason: 'LOW_CONTRAST', metrics };
  }

  // -- 2. BLUR --------------------------------------------------------------
  if (metrics.sharpness < thresholds.blur.minVariance) {
    return { passed: false, reason: 'BLURRY', metrics };
  }

  // -- 3. GLARE -------------------------------------------------------------
  if (metrics.glareRatio > thresholds.glare.maxRatio) {
    return { passed: false, reason: 'GLARE', metrics };
  }

  // -- 4. BRIGHTNESS --------------------------------------------------------
  // The bright bound is last, as in the document path: a frame that is both flat and
  // bright is a "nothing in it" problem first.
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
 * Whether the detected quadrilateral is PLAUSIBLY a document.
 *
 * <p><strong>WHY THIS IS NOT {@link isFullyInsideFrame}.</strong> The framing check asks
 * "is this card fully inside the picture?", and a card that is cut off fails it. The CROP
 * must still happen for a cut-off card — flattening it is exactly what makes a cut-off card
 * legible to the OCR. So gating the crop on the framing verdict would refuse to rectify
 * the very captures that most need rectifying.
 *
 * <p>So this is a NARROWER question, and it is the one the crop actually needs answered:
 * "is this quadrilateral a document at all, or is it a fragment of the scene that happened
 * to have four corners?"
 *
 * <p><strong>THE FAILURE THIS EXISTS FOR.</strong> The document detector finds a
 * quadrilateral in whatever it can. Pointed at a pale curtain, a table edge or a shadow, it
 * will happily find a rectangle in the middle of the picture. The auto-crop then rectifies
 * it — and a 130 x 60 region blown up to 1024 x 640 is an eightfold magnification of a
 * hundred and thirty pixels, which the customer is shown as "the photograph of your card".
 * It is a pale, washed-out rectangle, and it is not their card.
 *
 * <p><strong>WHY THE AREA IS THE RIGHT MEASURE.</strong> A card-sized document fills a
 * meaningful part of the frame; a fold in a curtain does not. The floor is
 * {@code frame.minAreaRatio} — the same ratio the framing check already uses, and the same
 * threshold that already rejected the spurious detection while the crop went ahead
 * regardless. So this check applies a rule that was already written down and already
 * decided; it just asks the crop to obey it.
 *
 * <p><strong>AND WHY THE CORNERS MUST BE IN THE PICTURE — WITHOUT THE INSET.</strong> A
 * quadrilateral that runs off the picture is not a quadrilateral — it is a shape with two
 * missing corners, and the perspective transform would be fitted to a guess.
 *
 * <p>But the margin the framing check uses ({@code frame.minCornerInset}, two pixels) is
 * NOT applied here, and the reason is specific and measured. A cut-off card's detected
 * corner lands **exactly on the frame's edge** — measured at x = 318 in a 320-wide frame —
 * because the visible boundary of a cut-off card IS the boundary of the picture. Applying
 * the two-pixel margin would reject every cut-off card and defeat the crop that makes it
 * legible. A corner at the very last column of the picture is still a corner the detector
 * saw; the framing check's margin is a rule about framing, not about whether a shape was
 * found.
 *
 * <p><strong>AND WHY THE BORDER-RUN IS DELIBERATELY ABSENT.</strong> A cut-off card's edge
 * DOES run along the frame's border — that is what makes it cut off. Including the
 * border-run here would reject every cut-off card and defeat the crop.
 *
 * @param document the detected quadrilateral
 * @param image the capture, in greyscale
 * @param thresholds the shared thresholds
 * @returns whether the quadrilateral is plausible as a document
 */
export function isPlausibleDocument(
  document: NonNullable<QualityMetrics['document']>,
  image: GrayImage,
  thresholds: CaptureQualityThresholds = QUALITY_THRESHOLDS,
): boolean {
  const corners = [document.topLeft, document.topRight, document.bottomRight, document.bottomLeft];

  // THE CORNERS MUST BE IN THE PICTURE. A corner outside the frame is a corner the
  // detector could not actually see.
  for (const corner of corners) {
    if (
      corner.x < 0 ||
      corner.y < 0 ||
      corner.x > image.width - 1 ||
      corner.y > image.height - 1
    ) {
      return false;
    }
  }

  // AND THE QUADRILATERAL MUST COVER ENOUGH OF THE FRAME. This is the check the
  // spurious detection fails: a fragment in the middle of the picture is a fraction of a
  // percent, and a card is not.
  const area = polygonArea(corners);
  const frameArea = image.width * image.height;

  if (frameArea === 0 || area / frameArea < thresholds.frame.minAreaRatio) {
    return false;
  }

  return true;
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
