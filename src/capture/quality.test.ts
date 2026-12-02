import { describe, expect, it } from 'vitest';
import { assessQuality, runsAlongFrameBorder } from './quality';
import { drawDocument, fixtureToGray } from './fixtures';
import { detectDocument } from './metrics';
import { QUALITY_THRESHOLDS } from './qualityThresholds';

/**
 * The tests for the capture-quality metrics.
 *
 * <p><strong>WHY SYNTHETIC FIXTURES.</strong> MASTER.md task 8.16: "Unit tests on SYNTHETIC
 * fixtures — generate them in the test, do not commit binary images." A committed image is a
 * file nobody can diff, so a change to it is invisible; a generated fixture is code, and the
 * code says exactly what the picture is.
 *
 * <p><strong>WHY THE ORDER OF THE CHECKS MATTERS FOR THESE TESTS.</strong> The framing check
 * runs FIRST, because a document whose corner is outside the frame cannot be fixed by
 * better lighting. That means the blurred, glared and dark fixtures must still have their
 * document fully inside the frame — otherwise they would fail on FRAMING and the test would
 * be asserting the wrong reason. The tests below assert the SPECIFIC reason, so a metric
 * that starts failing for the wrong reason is caught.
 */
describe('capture quality — the good capture passes', () => {
  const good = drawDocument();

  it('passes', () => {
    const assessment = assessQuality(fixtureToGray(good));

    expect(assessment.passed).toBe(true);
    expect(assessment.reason).toBeUndefined();
  });

  it('measures a sharpness above the threshold', () => {
    const assessment = assessQuality(fixtureToGray(good));

    expect(assessment.metrics.sharpness).toBeGreaterThan(QUALITY_THRESHOLDS.blur.minVariance);
  });

  it('measures a glare ratio below the threshold', () => {
    const assessment = assessQuality(fixtureToGray(good));

    expect(assessment.metrics.glareRatio).toBeLessThan(QUALITY_THRESHOLDS.glare.maxRatio);
  });

  it('measures an exposure inside the bounds', () => {
    const assessment = assessQuality(fixtureToGray(good));

    expect(assessment.metrics.meanExposure).toBeGreaterThan(
      QUALITY_THRESHOLDS.exposure.minMean,
    );
    expect(assessment.metrics.meanExposure).toBeLessThan(
      QUALITY_THRESHOLDS.exposure.maxMean,
    );
    expect(assessment.metrics.contrastRatio).toBeGreaterThan(
      QUALITY_THRESHOLDS.exposure.minContrastRatio,
    );
  });

  it('detects the document', () => {
    const document = detectDocument(fixtureToGray(good));

    expect(document).not.toBeNull();
  });
});

describe('capture quality — the blurred document', () => {
  // The blur radius is small enough that the document is still DETECTABLE. A heavier
  // blur destroys the edges, and the capture would then fail on framing — telling the
  // customer their document was cut off when what is actually wrong is that the photo
  // is out of focus. That is a different bug with a different fix, and the reason the
  // test asserts the specific reason.
  const blurred = drawDocument({ blur: 2 });

  it('fails, and says WHY', () => {
    const assessment = assessQuality(fixtureToGray(blurred));

    expect(assessment.passed).toBe(false);
    // The specific reason, not a generic "bad image". A customer who is told "the photo
    // is blurry" can fix it; a customer who is told "the photo is not good enough" cannot.
    expect(assessment.reason).toBe('BLURRY');
  });

  it('has a lower sharpness than the good capture', () => {
    const good = assessQuality(fixtureToGray(drawDocument()));
    const bad = assessQuality(fixtureToGray(blurred));

    expect(bad.metrics.sharpness).toBeLessThan(good.metrics.sharpness);
    expect(bad.metrics.sharpness).toBeLessThan(QUALITY_THRESHOLDS.blur.minVariance);
  });
});

describe('capture quality — the glared document', () => {
  const glared = drawDocument({ glare: true });

  it('fails, and says WHY', () => {
    const assessment = assessQuality(fixtureToGray(glared));

    expect(assessment.passed).toBe(false);
    expect(assessment.reason).toBe('GLARE');
  });

  it('has a higher glare ratio than the good capture', () => {
    const good = assessQuality(fixtureToGray(drawDocument()));
    const bad = assessQuality(fixtureToGray(glared));

    expect(bad.metrics.glareRatio).toBeGreaterThan(good.metrics.glareRatio);
    expect(bad.metrics.glareRatio).toBeGreaterThan(QUALITY_THRESHOLDS.glare.maxRatio);
  });
});

describe('capture quality — the too-dark document', () => {
  const dark = drawDocument({ brightness: 0.16 });

  it('fails, and says WHY', () => {
    const assessment = assessQuality(fixtureToGray(dark));

    expect(assessment.passed).toBe(false);
    expect(assessment.reason).toBe('TOO_DARK');
  });

  it('has a lower mean exposure than the good capture', () => {
    const good = assessQuality(fixtureToGray(drawDocument()));
    const bad = assessQuality(fixtureToGray(dark));

    expect(bad.metrics.meanExposure).toBeLessThan(good.metrics.meanExposure);
    expect(bad.metrics.meanExposure).toBeLessThan(QUALITY_THRESHOLDS.exposure.minMean);
  });
});

describe('capture quality — the document cut off by the frame', () => {
  const cutOff = drawDocument({ cutOff: true });

  it('fails, and says WHY', () => {
    const assessment = assessQuality(fixtureToGray(cutOff));

    expect(assessment.passed).toBe(false);
    expect(assessment.reason).toBe('DOCUMENT_CUT_OFF');
  });

  it('has an edge that runs along the frame border', () => {
    // The signal that catches a cut-off document is NOT a corner outside the frame —
    // there is no such corner to find, because the picture stops before the document
    // does. The signal is the document's cut edge, which lies flat against the frame.
    const image = fixtureToGray(cutOff);
    const document = detectDocument(image);

    expect(document).not.toBeNull();
    const corners = [
      document?.topLeft,
      document?.topRight,
      document?.bottomRight,
      document?.bottomLeft,
    ].filter((corner): corner is NonNullable<typeof corner> => corner !== undefined);

    expect(runsAlongFrameBorder(corners, image)).toBe(true);
  });

  it('is NOT caught by the corner check — that is why the border check exists', () => {
    // This test documents the trap that the border check exists to close. Every
    // corner of a cut-off document IS inside the picture, so a check that looked only
    // at the corners would pass it.
    const image = fixtureToGray(cutOff);
    const document = detectDocument(image);

    expect(document).not.toBeNull();
    const corners = [
      document?.topLeft,
      document?.topRight,
      document?.bottomRight,
      document?.bottomLeft,
    ].filter((corner): corner is NonNullable<typeof corner> => corner !== undefined);

    const anyOutside = corners.some(
      (corner) =>
        corner.x < 0 || corner.y < 0 || corner.x > 320 - 1 || corner.y > 240 - 1,
    );
    expect(anyOutside).toBe(false);
  });
});

describe('capture quality — the blank card', () => {
  // A photograph of a blank card has a perfectly good MEAN exposure and no spread at
  // all. A mean-only check would pass it, and the OCR would then read nothing.
  const blank = drawDocument({ blank: true });

  it('fails, and says WHY', () => {
    const assessment = assessQuality(fixtureToGray(blank));

    expect(assessment.passed).toBe(false);
    expect(assessment.reason).toBe('LOW_CONTRAST');
  });
});
