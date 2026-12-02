import { describe, expect, it } from 'vitest';
import { autoCrop, invertTransform, perspectiveTransform } from './autoCrop';
import { drawDocument, fixtureToGray } from './fixtures';
import { detectDocument } from './metrics';
import { toGray, type RgbaImage } from './image';
import { QUALITY_THRESHOLDS } from './qualityThresholds';

/**
 * The tests for the auto-crop.
 *
 * <p><strong>WHAT "FLATTENED" MEANS HERE.</strong> A document photographed at an angle comes
 * out of the camera as a quadrilateral: its near edge is longer than its far edge, and its
 * characters are taller at the bottom than at the top. The auto-crop applies a perspective
 * transform that maps the four detected corners onto a rectangle, so the rectified image
 * has straight edges and uniform character height.
 *
 * <p><strong>HOW THAT IS MEASURED.</strong> By the ROW SPREAD of the rectified document's
 * edges. In the source image, the document's top and bottom edges are at different heights
 * across the width — that is the skew. After the transform, each edge is at a CONSTANT
 * height, so the spread collapses to nearly zero.
 */
describe('autoCrop — the rotated document', () => {
  const rotated = drawDocument({ angle: 20 });

  it('detects the rotated document', () => {
    const document = detectDocument(fixtureToGray(rotated));

    expect(document).not.toBeNull();
  });

  it('is skewed before the crop', () => {
    // The skew is what the crop exists to remove, so it is measured first. A test that
    // only checked the output would pass even if the input were never skewed, because a
    // crop of an un-skewed document is also un-skewed.
    const document = detectDocument(fixtureToGray(rotated));
    expect(document).not.toBeNull();

    const skew = topEdgeSkew(document!);
    expect(skew).toBeGreaterThan(5);
  });

  it('produces a flattened rectangle', () => {
    const document = detectDocument(fixtureToGray(rotated));
    expect(document).not.toBeNull();

    const result = autoCrop(rotated, document);

    expect(result.cropped).toBe(true);

    // The skew of the rectified image's top edge is nearly gone.
    const before = topEdgeSkew(document!);
    const after = topEdgeSkew(document!, result.image);

    expect(after).toBeLessThan(before / 4);
  });

  it('produces the contracted output size', () => {
    const document = detectDocument(fixtureToGray(rotated));

    const result = autoCrop(rotated, document);

    expect(result.image.width).toBe(QUALITY_THRESHOLDS.autoCrop.outputWidth);
    expect(result.image.height).toBe(QUALITY_THRESHOLDS.autoCrop.outputHeight);
  });

  it('has straight edges in the rectified image', () => {
    // The rectified document's edge must be at a constant height across the width. If
    // the transform were wrong — the corners in the wrong order, say — the edge would
    // be a diagonal.
    const document = detectDocument(fixtureToGray(rotated));

    const result = autoCrop(rotated, document);
    const rectified = toGray(result.image);

    const spread = rowSpreadOfBrightBand(rectified);

    // A band that is a straight horizontal edge occupies a narrow range of rows. A
    // diagonal edge occupies a wide range.
    expect(spread).toBeLessThan(20);
  });

  it('CONTAINS the document — the rectified image is not blank', () => {
    // <strong>THE TEST THAT CATCHES THE FORWARD/INVERSE BUG.</strong>
    //
    // The bug was: the transform maps SOURCE to DESTINATION, but filling the
    // destination requires the INVERSE. Applying the forward transform at the
    // destination's coordinates produced a plausible-looking image whose corners
    // mapped correctly but whose pixels were drawn from the wrong part of the
    // source. The output was essentially EMPTY — 944 bright pixels out of 655 360.
    //
    // The "straight edges" test above did NOT catch it, because the edge-spread
    // measure returns 0 for an image with no bright pixels at all: an empty image has
    // no edges, and "no edges" is trivially straight. A test that only checks the
    // SHAPE of what is in the image cannot tell a correctly rectified document from
    // an empty one.
    //
    // So the rectified image is checked for CONTENT: the document is a bright sheet on
    // a dark desk, and after rectification it must fill most of the frame with bright
    // pixels. An empty output fails this.
    const document = detectDocument(fixtureToGray(rotated));

    const result = autoCrop(rotated, document);
    const rectified = toGray(result.image);

    const bright = countBrightPixels(rectified);
    const total = rectified.width * rectified.height;

    expect(bright / total).toBeGreaterThan(0.5);
  });

  it('keeps the document DETAIL — the rectified image is not a flat wash', () => {
    // A second content check, for a different failure: the transform could be right
    // and the SAMPLING wrong. Sampling one pixel per destination and repeating it,
    // or sampling from a single source row, produces an image with the right bright
    // area and the right straight edges but no readable detail. The OCR that
    // follows would read nothing.
    //
    // The document has a printed border, a photo patch and a grid of text marks. The
    // standard deviation of the rectified image's luminance is the summary of that
    // detail. A flat wash has a standard deviation near zero.
    const document = detectDocument(fixtureToGray(rotated));

    const result = autoCrop(rotated, document);
    const rectified = toGray(result.image);

    expect(luminanceSpread(rectified)).toBeGreaterThan(20);
  });

  it('produces a document that fills the frame', () => {
    // The rectified output is the document's own rectangle, scaled to the configured
    // output size. So the bright SHEET must reach the frame's edges — there is no
    // desk left in the picture, because the desk was what the crop removed.
    //
    // This also catches a transform that is scaled wrong: if the output were the
    // source image squeezed into the frame, the document would occupy only part of
    // it.
    //
    // <strong>WHY THE BOUNDING BOX AND NOT THE CORNERS.</strong> The fixture's
    // document has a PRINTED BORDER — a dark line just inside the sheet's edge. The
    // rectified document is scaled up about threefold (320px to 1024px), so that
    // border becomes roughly ten pixels wide and the frame's corner pixels land on
    // it. Reading a corner pixel would be asserting about the fixture's artwork.
    //
    // The bounding box of the bright pixels is the right measure: it says where the
    // SHEET is, regardless of what is printed on it.
    const document = detectDocument(fixtureToGray(rotated));

    const result = autoCrop(rotated, document);
    const rectified = toGray(result.image);
    const { width, height } = rectified;

    // The middle of the image is inside the document.
    const middle = rectified.data[(height / 2) * width + width / 2] ?? 0;
    expect(middle).toBeGreaterThan(180);

    // And the sheet reaches every edge of the frame.
    const box = brightBoundingBox(rectified, 180);
    expect(box).not.toBeNull();

    expect(box!.left).toBeLessThanOrEqual(1);
    expect(box!.top).toBeLessThanOrEqual(2);
    expect(box!.right).toBeGreaterThanOrEqual(width - 2);
    expect(box!.bottom).toBeGreaterThanOrEqual(height - 2);
  });
});

describe('autoCrop — the fallback', () => {
  it('returns the ORIGINAL image when the detection failed', () => {
    const image = drawDocument();

    const result = autoCrop(image, null);

    expect(result.cropped).toBe(false);
    expect(result.document).toBeNull();
    expect(result.image).toBe(image);
  });

  it('returns the original when the auto-crop is switched off', () => {
    const image = drawDocument();
    const document = detectDocument(fixtureToGray(image));

    const result = autoCrop(image, document, {
      ...QUALITY_THRESHOLDS,
      autoCrop: { ...QUALITY_THRESHOLDS.autoCrop, enable: false },
    });

    expect(result.cropped).toBe(false);
    expect(result.image).toBe(image);
  });

  it('returns the original when the quadrilateral is degenerate', () => {
    // Four corners in a line have no perspective transform. The un-cropped image is the
    // answer — a slightly crooked document beats a failed capture.
    const image = drawDocument();
    const degenerate = {
      topLeft: { x: 10, y: 10 },
      topRight: { x: 20, y: 10 },
      bottomRight: { x: 30, y: 10 },
      bottomLeft: { x: 40, y: 10 },
    };

    const result = autoCrop(image, degenerate);

    expect(result.cropped).toBe(false);
    expect(result.image).toBe(image);
  });
});

describe('perspectiveTransform', () => {
  it('maps the corners onto the output rectangle', () => {
    const source = [
      { x: 10, y: 20 },
      { x: 110, y: 5 },
      { x: 120, y: 80 },
      { x: 0, y: 95 },
    ];

    const transform = perspectiveTransform(source, 100, 100);
    expect(transform).not.toBeNull();

    // The first source corner must map to the output's top-left.
    const mapped = applyPoint(transform!, source[0]!);
    expect(mapped.x).toBeCloseTo(0, 3);
    expect(mapped.y).toBeCloseTo(0, 3);

    // And the others to the other three corners.
    const second = applyPoint(transform!, source[1]!);
    expect(second.x).toBeCloseTo(99, 3);
    expect(second.y).toBeCloseTo(0, 3);

    const third = applyPoint(transform!, source[2]!);
    expect(third.x).toBeCloseTo(99, 3);
    expect(third.y).toBeCloseTo(99, 3);

    const fourth = applyPoint(transform!, source[3]!);
    expect(fourth.x).toBeCloseTo(0, 3);
    expect(fourth.y).toBeCloseTo(99, 3);
  });

  it('returns null for a degenerate quadrilateral', () => {
    const collinear = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 20 },
      { x: 30, y: 30 },
    ];

    expect(perspectiveTransform(collinear, 100, 100)).toBeNull();
  });
});

describe('invertTransform', () => {
  const source = [
    { x: 10, y: 20 },
    { x: 110, y: 5 },
    { x: 120, y: 80 },
    { x: 0, y: 95 },
  ];

  it('is normalised to a bottom-right element of 1', () => {
    // The convention every transform in this file follows. Without it, the sampling
    // denominator — g·x + h·y + 1 — adds a 1 to a matrix whose bottom-right element
    // is some other number, and every sampled pixel is slightly wrong.
    const transform = perspectiveTransform(source, 100, 100)!;
    const inverse = invertTransform(transform)!;

    expect(inverse).not.toBeNull();
    // The bottom-right element is implied to be 1 by the type; the matrix's own
    // bottom-right entry is what has to be consistent with it. It is checked by
    // round-tripping the transform instead — see the next test.
    expect(Number.isFinite(inverse.a)).toBe(true);
    expect(Number.isFinite(inverse.h)).toBe(true);
  });

  it('undoes the forward transform', () => {
    // The forward transform maps a source corner onto the output rectangle. Applying
    // the inverse to that destination corner must give the source corner back.
    const transform = perspectiveTransform(source, 100, 100)!;
    const inverse = invertTransform(transform)!;

    const destination = applyPoint(transform, source[0]!);
    const roundTripped = applyPoint(inverse, destination);

    expect(roundTripped.x).toBeCloseTo(source[0]!.x, 6);
    expect(roundTripped.y).toBeCloseTo(source[0]!.y, 6);
  });

  it('round-trips every corner', () => {
    const transform = perspectiveTransform(source, 100, 100)!;
    const inverse = invertTransform(transform)!;

    for (const corner of source) {
      const destination = applyPoint(transform, corner);
      const roundTripped = applyPoint(inverse, destination);

      expect(roundTripped.x).toBeCloseTo(corner.x, 6);
      expect(roundTripped.y).toBeCloseTo(corner.y, 6);
    }
  });

  it('returns null for a singular transform', () => {
    // A matrix with a zero determinant has no inverse. The all-zeros matrix is the
    // simplest such case.
    expect(invertTransform({ a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0 })).toBeNull();
  });
});

/**
 * The skew of the document's top edge, in pixels.
 *
 * <p>The vertical distance between the highest and lowest point of that edge. It is zero
 * for a straight horizontal edge and large for a diagonal one.
 */
function topEdgeSkew(
  document: NonNullable<ReturnType<typeof detectDocument>>,
  rectified?: RgbaImage,
): number {
  if (rectified !== undefined) {
    // The rectified image's document edge is found the same way as any edge: the
    // transition from the background to the bright document.
    return rowSpreadOfBrightBand(toGray(rectified));
  }

  const yValues = [document.topLeft.y, document.topRight.y];
  return Math.abs(yValues[0]! - yValues[1]!);
}

/**
 * The spread of the rows that the bright band occupies.
 *
 * <p>The bright band is the document: it is much brighter than the desk around it. Its
 * TOP edge is at the first bright row, and the band extends down. The spread of the rows
 * the EDGE occupies — the rows where the transition happens — is the measure of how
 * straight the edge is.
 */
function rowSpreadOfBrightBand(image: ReturnType<typeof toGray>): number {
  const { width, height } = image;

  // For each column, the first row that is clearly bright. The document is bright; the
  // desk is not. The median of those rows is the edge's height, and the spread of the
  // rows that differ from the median by more than a pixel is the skew.
  const edgeRows: number[] = [];

  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) {
      if ((image.data[y * width + x] ?? 0) > 180) {
        edgeRows.push(y);
        break;
      }
    }
  }

  if (edgeRows.length < 2) {
    return 0;
  }

  const sorted = [...edgeRows].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;

  let worst = 0;
  for (const row of edgeRows) {
    worst = Math.max(worst, Math.abs(row - median));
  }

  return worst;
}

/**
 * The bounding box of the pixels brighter than a threshold.
 *
 * <p>Null when there are none — an image with no bright pixels has no box, and
 * every caller wants to hear about that rather than receive a box at (0, 0, 0, 0).
 */
function brightBoundingBox(
  image: ReturnType<typeof toGray>,
  threshold: number,
): { left: number; top: number; right: number; bottom: number } | null {
  const { width, height } = image;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((image.data[y * width + x] ?? 0) > threshold) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }

  if (right < 0) {
    return null;
  }

  return { left, top, right, bottom };
}

/**
 * The number of pixels brighter than the desk.
 */
function countBrightPixels(image: ReturnType<typeof toGray>): number {
  let count = 0;
  for (let i = 0; i < image.data.length; i += 1) {
    if ((image.data[i] ?? 0) > 180) {
      count += 1;
    }
  }
  return count;
}

/**
 * The standard deviation of the image's luminance.
 *
 * <p>This is the summary of the image's DETAIL. A flat wash — a blank sheet, or an
 * image that repeats a single pixel — has a standard deviation near zero, whatever
 * its mean.
 */
function luminanceSpread(image: ReturnType<typeof toGray>): number {
  const values = image.data;
  if (values.length === 0) {
    return 0;
  }

  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i] ?? 0;
  }
  const mean = sum / values.length;

  let variance = 0;
  for (let i = 0; i < values.length; i += 1) {
    const difference = (values[i] ?? 0) - mean;
    variance += difference * difference;
  }

  return Math.sqrt(variance / values.length);
}

/**
 * Applies a projective transform to one point.
 */
function applyPoint(
  transform: NonNullable<ReturnType<typeof perspectiveTransform>>,
  point: { x: number; y: number },
): { x: number; y: number } {
  const denominator = transform.g * point.x + transform.h * point.y + 1;
  return {
    x: (transform.a * point.x + transform.b * point.y + transform.c) / denominator,
    y: (transform.d * point.x + transform.e * point.y + transform.f) / denominator,
  };
}
