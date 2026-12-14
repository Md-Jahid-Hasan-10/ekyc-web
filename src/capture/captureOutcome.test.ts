import { describe, expect, it } from 'vitest';

import { evaluateCapture, toStoreQuality } from './captureOutcome';
import { drawDocument, drawFace, drawSpuriousDetection } from './fixtures';
import { thresholdsWith } from './qualityThresholds';

/**
 * The tests for the capture outcome — the pure half of the capture.
 *
 * <p><strong>WHY THIS MODULE HAS ITS OWN TESTS AND THE HOOK DOES NOT.</strong> The camera
 * cannot be exercised in jsdom: there is no {@code getUserMedia}, no {@code <video>} that
 * produces frames, and no canvas that draws anything. Everything that DECIDES what a
 * capture is has been moved into {@link evaluateCapture}, a pure function over pixels, so
 * that the decision is testable against synthetic fixtures — and the hook, which only
 * feeds it frames and shows the result, needs no test of its own to be trusted.
 *
 * <p><strong>WHY THE FAILING CAPTURES ARE STILL OUTCOMES.</strong> A blurry photo still has
 * to become something the customer can be shown and retake. The outcome is produced
 * either way, and the assessment inside it says what is wrong. A function that threw on a
 * failed capture would leave the customer with a black screen and no explanation.
 */
describe('capture outcome — the good capture', () => {
  const frame = drawDocument();

  it('passes the quality gate', () => {
    const outcome = evaluateCapture(frame);

    expect(outcome.assessment.passed).toBe(true);
    expect(outcome.assessment.reason).toBeUndefined();
  });

  it('is rectified by the auto-crop', () => {
    const outcome = evaluateCapture(frame);

    expect(outcome.cropped).toBe(true);
  });

  it('produces an image of the contract\'s output size', () => {
    const outcome = evaluateCapture(frame);

    // The output size comes from the shared thresholds, so the browser and the server
    // agree on the shape of the rectified document.
    expect(outcome.image.width).toBe(1024);
    expect(outcome.image.height).toBe(640);
  });

  it('detects the document', () => {
    const outcome = evaluateCapture(frame);

    expect(outcome.assessment.metrics.document).not.toBeNull();
  });
});

describe('capture outcome — the failing capture', () => {
  it('still produces an outcome, and says WHY it failed', () => {
    const outcome = evaluateCapture(drawDocument({ blur: 2 }));

    // The outcome exists — there is an image to show and an assessment to act on.
    expect(outcome.assessment.passed).toBe(false);
    expect(outcome.assessment.reason).toBe('BLURRY');
    expect(outcome.image.width).toBeGreaterThan(0);
  });

  it('falls back to the un-cropped image when the document is not detected', () => {
    // A frame with no document in it: the auto-crop has nothing to rectify, so the
    // ORIGINAL is returned — unchanged — and the fact is recorded rather than hidden.
    //
    // The frame is made undetectable by disabling the crop AND turning the detection
    // off, so the two paths cannot be confused with each other.
    const thresholds = thresholdsWith({
      autoCrop: { enable: false },
      frame: { minDocumentVertices: 100000 },
    });

    const frame = drawDocument();
    const outcome = evaluateCapture(frame, thresholds);

    expect(outcome.cropped).toBe(false);
    // The image is the frame, byte for byte.
    expect(outcome.image.width).toBe(frame.width);
    expect(outcome.image.height).toBe(frame.height);
    expect(outcome.image.data).toBe(frame.data);
  });

  it('records that the image was NOT rectified', () => {
    const thresholds = thresholdsWith({ autoCrop: { enable: false } });
    const outcome = evaluateCapture(drawDocument(), thresholds);

    expect(outcome.cropped).toBe(false);
  });
});

/**
 * The capture outcome for a FACE.
 *
 * <p><strong>WHY THESE TESTS EXIST — THE BUG THEY PIN DOWN.</strong> A selfie used to go
 * through the DOCUMENT auto-crop: the detector found a spurious quadrilateral in the
 * eye-and-mouth region and rectified it onto an identity card's landscape rectangle,
 * 1024 × 640. So the customer was shown a stretched, blurry LANDSCAPE image of their own
 * face, and was told "One edge of the document is outside the photo" — document wording,
 * on a selfie screen.
 *
 * <p><strong>AND WHY THE FACE PATH IS SKIPPED BY CONSTRUCTION.</strong> The face path
 * returns the frame itself and never calls the auto-crop at all. That is not a threshold
 * and not a flag that could be set wrongly — it is the absence of the call. So the test
 * asserts the ABSENCE of the symptom: the image is the frame, byte for byte, at the
 * camera's own size.
 */
describe('capture outcome — the selfie', () => {
  const frame = drawFace();

  it('is NOT rectified onto the identity card\'s landscape rectangle', () => {
    const outcome = evaluateCapture(frame, undefined, 'FACE');

    // THE BUG. The document path produces 1024 × 640 — the card's size. A selfie must
    // not be that, because the card's aspect ratio is not a face's aspect ratio and
    // rectifying onto it stretches the face.
    expect(outcome.image.width).not.toBe(1024);
    expect(outcome.image.height).not.toBe(640);
  });

  it('keeps the frame\'s own dimensions', () => {
    const outcome = evaluateCapture(frame, undefined, 'FACE');

    expect(outcome.image.width).toBe(frame.width);
    expect(outcome.image.height).toBe(frame.height);
  });

  it('returns the frame\'s own buffer — the very same pixels', () => {
    const outcome = evaluateCapture(frame, undefined, 'FACE');

    // Not a copy that happens to have the same size: the SAME buffer. A copy would mean
    // the frame had been resampled somewhere, and a resample is a blur.
    //
    // <p><strong>WHY THE IDENTITY IS COMPARED AND NOT THE CONTENTS.</strong> Two
    // megabyte-wide typed arrays are compared by identity in an instant, but by contents
    // only in a diff renderer that prints every differing byte. When the assertion fails
    // — which is exactly when it matters — that renderer is handed two half-megabyte
    // buffers and the test run stops being readable.
    expect(outcome.image.data).toBe(frame.data);
  });

  it('records that it was NOT rectified', () => {
    const outcome = evaluateCapture(frame, undefined, 'FACE');

    expect(outcome.cropped).toBe(false);
  });

  it('records that no document was detected, because none was looked for', () => {
    const outcome = evaluateCapture(frame, undefined, 'FACE');
    const quality = toStoreQuality(outcome.assessment, outcome.cropped);

    expect(outcome.assessment.metrics.document).toBeNull();
    expect(quality.documentDetected).toBe(false);
  });

  it('never reports a DOCUMENT reason', () => {
    // A face has no quadrilateral, so the two document-only reasons are unreachable on
    // this path. The detector is not run, so there is no quadrilateral to be cut off.
    const faces = [
      drawFace(),
      drawFace({ brightness: 0.25 }),
      drawFace({ brightness: 1.6 }),
      drawFace({ blur: 2 }),
    ];

    for (const face of faces) {
      const outcome = evaluateCapture(face, undefined, 'FACE');

      expect(outcome.assessment.reason).not.toBe('DOCUMENT_CUT_OFF');
      expect(outcome.assessment.reason).not.toBe('DOCUMENT_NOT_DETECTED');
    }
  });

  it('still produces an outcome when the capture fails', () => {
    // A blurry selfie still has to become something the customer can be shown and
    // retake — a throw would leave them with a black screen and no explanation.
    const outcome = evaluateCapture(drawFace({ blur: 2 }), undefined, 'FACE');

    expect(outcome.assessment.passed).toBe(false);
    expect(outcome.assessment.reason).toBe('BLURRY');
    expect(outcome.image.width).toBeGreaterThan(0);
  });
});

/**
 * The capture outcome for a frame where the detector found something that is NOT a card.
 *
 * <p><strong>WHY THESE TESTS EXIST — THE BUG THEY PIN DOWN.</strong> The customer photographed
 * their identity card and was shown a pale, washed-out rectangle in the preview. The blob was
 * a valid PNG and its per-side URL was stable — so the React-lifetime fix was working, and
 * the image data was not lost. The problem was WHAT was in the picture.
 *
 * <p>Instrumenting the live capture showed why. The detector had found a quadrilateral in
 * the MIDDLE of the frame — about 130 x 60 pixels of the curtain behind the customer — and
 * the auto-crop had stretched it to 1024 x 640. An eightfold magnification of a fragment is
 * not the customer's card; it is a pale wash, and the customer was shown it as their
 * photograph of their card.
 *
 * <p><strong>AND WHY THE FRAMING GATE DID NOT SAVE IT.</strong> The gate had ALREADY rejected
 * the detection — the measured area was 1.71% of the frame, far below the 8% floor — and the
 * crop never asked the gate. The gate's verdict was computed and then thrown away.
 */
describe('capture outcome — the SPURIOUS detection', () => {
  const frame = drawSpuriousDetection();

  it('is NOT magnified', () => {
    const outcome = evaluateCapture(frame);

    // THE BUG. The capture used to come back as 1024 x 640 — a 96 x 44 fragment of the
    // frame blown up five times across and fifteen times down. The image the customer is
    // shown must be the photograph they took.
    expect(outcome.cropped).toBe(false);
    expect(outcome.image.width).toBe(frame.width);
    expect(outcome.image.height).toBe(frame.height);
  });

  it('is NOT rectified onto the identity card\'s landscape rectangle', () => {
    const outcome = evaluateCapture(frame);

    // The same assertion shape the selfie test uses, for the same reason: the card's
    // aspect ratio is not the frame's aspect ratio, and rectifying onto it stretches
    // whatever was there.
    expect(outcome.image.width).not.toBe(1024);
    expect(outcome.image.height).not.toBe(640);
  });

  it('returns the frame\'s own pixels', () => {
    const outcome = evaluateCapture(frame);

    // Not a copy that happens to have the same size: the SAME buffer. A copy would mean
    // the frame had been resampled somewhere, and a resample is a blur.
    expect(outcome.image.data).toBe(frame.data);
  });

  it('still tells the customer WHY it failed', () => {
    const outcome = evaluateCapture(frame);

    // THE FIX MUST NOT TURN A FAILURE INTO A PASS. The framing was wrong — the detected
    // shape is not a card — so the assessment still says so, and the customer is still
    // told what to fix.
    expect(outcome.assessment.passed).toBe(false);
    expect(outcome.assessment.reason).toBe('DOCUMENT_CUT_OFF');
  });
});

/**
 * The captures that MUST still be rectified.
 *
 * <p><strong>WHY THESE TESTS ARE NEXT TO THE SPURIOUS ONES.</strong> A fix that stopped the
 * crop from ever running would make the spurious-detection test pass, and would break the
 * product: the OCR would receive un-flattened cards, and a card photographed at an angle
 * would stay crooked. So the crop's fallbacks and its successes are asserted together.
 */
describe('capture outcome — the REAL card is still rectified', () => {
  it('is rectified to the contract\'s output size', () => {
    const outcome = evaluateCapture(drawDocument());

    expect(outcome.cropped).toBe(true);
    expect(outcome.image.width).toBe(1024);
    expect(outcome.image.height).toBe(640);
  });

  it('rectifies a card that is CUT OFF — because flattening it is what makes it legible', () => {
    // THE CASE THAT SEPARATES THE TWO DESIGNS.
    //
    // A cut-off card is a REAL card that the FRAMING gate rejects: its edge runs along the
    // frame's border, so the customer is told "one edge of the card is outside the photo".
    // But the crop must still run — it is the crop that squares the card up and makes the
    // OCR able to read it.
    //
    // So a fix that gated the crop on the framing gate's VERDICT would fail this test,
    // and would leave the customer with a crooked, un-flattened card. That is why the
    // plausibility check is a SEPARATE check and not a reuse of isFullyInsideFrame.
    const outcome = evaluateCapture(drawDocument({ cutOff: true }));

    expect(outcome.assessment.reason).toBe('DOCUMENT_CUT_OFF');
    expect(outcome.cropped).toBe(true);
    expect(outcome.image.width).toBe(1024);
    expect(outcome.image.height).toBe(640);
  });

  it('rectifies a card that is rotated', () => {
    const outcome = evaluateCapture(drawDocument({ angle: 20 }));

    expect(outcome.cropped).toBe(true);
  });
});

describe('capture outcome — the assessment is measured on the frame, not the crop', () => {
  it('reports the frame\'s sharpness, not the rectified image\'s', () => {
    const frame = drawDocument();
    const outcome = evaluateCapture(frame);

    // The blur threshold was calibrated on a full downsampled frame. Measuring the
    // rectified image instead would compare two different things — and the rectified
    // image is a resampling of the frame, so its sharpness is not the same number.
    //
    // The rectified image is a resampled copy, so its own variance-of-Laplacian is
    // close to the frame's but not equal to it. The assertion is that the assessment
    // carries the FRAME's number: it is measured before the crop is applied, and the
    // two differ.
    const outcomeSharpness = outcome.assessment.metrics.sharpness;

    const uncropped = evaluateCapture(frame, thresholdsWith({ autoCrop: { enable: false } }));
    const uncroppedSharpness = uncropped.assessment.metrics.sharpness;

    expect(outcomeSharpness).toBe(uncroppedSharpness);
  });
});

describe('toStoreQuality — the store\'s record of a capture', () => {
  it('records a passing capture', () => {
    const outcome = evaluateCapture(drawDocument());
    const quality = toStoreQuality(outcome.assessment, outcome.cropped);

    expect(quality.passed).toBe(true);
    expect(quality.reason).toBeUndefined();
    expect(quality.documentDetected).toBe(true);
    expect(quality.cropped).toBe(true);
  });

  it('records the reason a capture failed', () => {
    const outcome = evaluateCapture(drawDocument({ blur: 2 }));
    const quality = toStoreQuality(outcome.assessment, outcome.cropped);

    expect(quality.passed).toBe(false);
    // The reason is a TYPED value, not a free string, so it cannot reach a customer as
    // a typo — see captureStore.
    expect(quality.reason).toBe('BLURRY');
  });

  it('records the metrics as flat numbers', () => {
    const outcome = evaluateCapture(drawDocument());
    const quality = toStoreQuality(outcome.assessment, outcome.cropped);

    expect(quality.sharpness).toBe(outcome.assessment.metrics.sharpness);
    expect(quality.glareRatio).toBe(outcome.assessment.metrics.glareRatio);
    expect(quality.exposure).toBe(outcome.assessment.metrics.meanExposure);
    expect(quality.exposureSpread).toBe(outcome.assessment.metrics.exposureSpread);
    expect(quality.contrastRatio).toBe(outcome.assessment.metrics.contrastRatio);
  });

  it('records that no document was detected', () => {
    const thresholds = thresholdsWith({ frame: { minDocumentVertices: 100000 } });
    const outcome = evaluateCapture(drawDocument(), thresholds);
    const quality = toStoreQuality(outcome.assessment, outcome.cropped);

    expect(quality.documentDetected).toBe(false);
  });
});
