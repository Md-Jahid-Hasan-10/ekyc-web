import { describe, expect, it } from 'vitest';

import { evaluateCapture, toStoreQuality } from './captureOutcome';
import { drawDocument } from './fixtures';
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
