import { cropRgba, type RgbaImage } from './image';
import type { DocumentQuadrilateral, Point } from './metrics';
import {
  QUALITY_THRESHOLDS,
  type CaptureQualityThresholds,
} from './qualityThresholds';

/**
 * The auto-crop.
 *
 * <p><strong>Why the crop flattens the document.</strong> A document photographed at an
 * angle comes out of the camera as a quadrilateral, not a rectangle: its near edge is
 * longer than its far edge, and its characters are taller at the bottom than at the top.
 * The OCR that follows reads far more reliably on a rectified document, where every
 * character is the same height and every line is horizontal. So the crop applies a
 * PERSPECTIVE TRANSFORM that maps the four detected corners onto a rectangle.
 *
 * <p><strong>Why the fallback is the un-cropped image.</strong> A slightly crooked document
 * beats a failed capture. The customer has already pointed a camera at their identity card;
 * refusing the shot over a few degrees of rotation is the fastest way to lose them, and the
 * server's quality gate — which is the authoritative check — can decide whether the
 * un-cropped image is good enough. The fallback is RECORDED, so the caller knows the image
 * was not rectified.
 */

/**
 * The result of the auto-crop.
 */
export interface AutoCropResult {
  /** The rectified image, or the original when the detection failed. */
  readonly image: RgbaImage;
  /** Whether the image was actually rectified. */
  readonly cropped: boolean;
  /** The corners the transform was computed from, or null when there was no detection. */
  readonly document: DocumentQuadrilateral | null;
}

/**
 * Crops and rectifies an image to the detected document.
 *
 * <p><strong>Returns the ORIGINAL image, unchanged, when the detection failed.</strong> That
 * is not an error path — it is the designed behaviour, and the caller is told which of the
 * two happened through {@link AutoCropResult.cropped}.
 */
export function autoCrop(
  image: RgbaImage,
  document: DocumentQuadrilateral | null,
  thresholds: CaptureQualityThresholds = QUALITY_THRESHOLDS,
): AutoCropResult {
  if (!thresholds.autoCrop.enable || document === null) {
    return { image, cropped: false, document: null };
  }

  const width = thresholds.autoCrop.outputWidth;
  const height = thresholds.autoCrop.outputHeight;

  const transform = perspectiveTransform(
    [document.topLeft, document.topRight, document.bottomRight, document.bottomLeft],
    width,
    height,
  );

  if (transform === null) {
    // The quadrilateral is degenerate — the four corners are collinear or coincident, so
    // the transform has no solution. The un-cropped image is the answer.
    return { image, cropped: false, document: null };
  }

  return { image: applyTransform(image, transform, width, height), cropped: true, document };
}

/**
 * The 3x3 projective transform that maps four source corners onto four destination corners.
 *
 * <p>Returns the 8 free parameters of the transform, plus the normalisation that keeps the
 * matrix well-conditioned. Returns null when the quadrilateral is degenerate.
 */
export interface ProjectiveTransform {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
  readonly g: number;
  readonly h: number;
}

/**
 * Solves for the projective transform that maps the source corners onto the destination.
 *
 * <p><strong>The maths.</strong> A projective transform maps a point {@code (x, y)} to
 *
 * <pre>
 *   x' = (a·x + b·y + c) / (g·x + h·y + 1)
 *   y' = (d·x + e·y + f) / (g·x + h·y + 1)
 * </pre>
 *
 * <p>Eight unknowns, and each of the four corner correspondences gives two equations — one
 * for x' and one for y'. Four correspondences is therefore exactly eight equations, which is
 * a square linear system.
 *
 * <p><strong>How it is solved.</strong> Each correspondence is turned into a linear
 * equation by clearing the denominator:
 *
 * <pre>
 *   x'·g·x + x'·h·y + x' = a·x + b·y + c
 *   y'·g·x + y'·h·y + y' = d·x + e·y + f
 * </pre>
 *
 * <p>which is then solved by Gaussian elimination with partial pivoting. The matrix is
 * 8x8, so the elimination is a fixed amount of work.
 *
 * <p>Returns null when the system is singular — which happens when the four source points
 * are collinear or when three of them coincide. A degenerate quadrilateral has no
 * perspective transform, and the caller falls back to the un-cropped image.
 */
export function perspectiveTransform(
  source: readonly Point[],
  outputWidth: number,
  outputHeight: number,
): ProjectiveTransform | null {
  if (source.length !== 4) {
    return null;
  }

  // The destination corners: the corners of the output rectangle, in the same order.
  const destination: Point[] = [
    { x: 0, y: 0 },
    { x: outputWidth - 1, y: 0 },
    { x: outputWidth - 1, y: outputHeight - 1 },
    { x: 0, y: outputHeight - 1 },
  ];

  // The 8x8 system. Each row is one equation: a·x + b·y + c + g·x'·x + h·x'·y = -x'
  // for the x' equations, and d·x + e·y + f + g·y'·x + h·y'·y = -y' for the y' ones.
  const matrix: number[][] = [];
  const vector: number[] = [];

  for (let i = 0; i < 4; i += 1) {
    const s = source[i];
    const d = destination[i];
    if (s === undefined || d === undefined) {
      return null;
    }

    matrix.push([s.x, s.y, 1, 0, 0, 0, -d.x * s.x, -d.x * s.y]);
    vector.push(d.x);

    matrix.push([0, 0, 0, s.x, s.y, 1, -d.y * s.x, -d.y * s.y]);
    vector.push(d.y);
  }

  const solution = solveLinearSystem(matrix, vector);
  if (solution === null) {
    return null;
  }

  return {
    a: solution[0] ?? 0,
    b: solution[1] ?? 0,
    c: solution[2] ?? 0,
    d: solution[3] ?? 0,
    e: solution[4] ?? 0,
    f: solution[5] ?? 0,
    g: solution[6] ?? 0,
    h: solution[7] ?? 0,
  };
}

/**
 * Solves a square linear system by Gaussian elimination with partial pivoting.
 *
 * <p>Returns null when the matrix is singular.
 */
function solveLinearSystem(matrix: number[][], vector: number[]): number[] | null {
  const n = vector.length;
  const augmented = matrix.map((row, index) => [...row, vector[index] ?? 0]);

  for (let column = 0; column < n; column += 1) {
    // Partial pivoting: the row with the largest value in this column is swapped to the
    // top. Without it, a row that happens to start with a small number divides by that
    // small number and the arithmetic loses precision.
    let pivotRow = column;
    let pivotValue = Math.abs(augmented[column]?.[column] ?? 0);
    for (let row = column + 1; row < n; row += 1) {
      const value = Math.abs(augmented[row]?.[column] ?? 0);
      if (value > pivotValue) {
        pivotValue = value;
        pivotRow = row;
      }
    }

    if (pivotValue < 1e-12) {
      // The matrix is singular — the quadrilateral is degenerate.
      return null;
    }

    if (pivotRow !== column) {
      const swap = augmented[column];
      augmented[column] = augmented[pivotRow] ?? [];
      augmented[pivotRow] = swap ?? [];
    }

    const pivot = augmented[column]?.[column] ?? 1;
    for (let row = column + 1; row < n; row += 1) {
      const factor = (augmented[row]?.[column] ?? 0) / pivot;
      if (factor === 0) {
        continue;
      }
      for (let k = column; k <= n; k += 1) {
        const current = augmented[row]?.[k] ?? 0;
        const pivotValueAt = augmented[column]?.[k] ?? 0;
        augmented[row]![k] = current - factor * pivotValueAt;
      }
    }
  }

  // Back substitution.
  const solution = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row -= 1) {
    let sum = augmented[row]?.[n] ?? 0;
    for (let k = row + 1; k < n; k += 1) {
      sum -= (augmented[row]?.[k] ?? 0) * (solution[k] ?? 0);
    }
    const diagonal = augmented[row]?.[row] ?? 0;
    solution[row] = Math.abs(diagonal) < 1e-12 ? 0 : sum / diagonal;
  }

  return solution;
}

/**
 * The INVERSE of a projective transform.
 *
 * <p><strong>Why this is needed at all.</strong> The transform that maps the document's
 * corners onto the output rectangle maps SOURCE to DESTINATION. To fill the destination
 * image, each destination pixel has to ask "which source pixel belongs here?" — and that
 * is the transform's INVERSE.
 *
 * <p>Applying the forward transform at the destination's coordinates is a real bug that
 * produces a plausible-looking image: the maths runs, the corners map correctly, and the
 * output is a scrambled picture of the wrong part of the source. It was caught by the
 * auto-crop test asserting that the rectified image actually CONTAINS the document.
 *
 * <p><strong>How the inverse is computed.</strong> The projective transform is
 * represented by the 3x3 matrix
 *
 * <pre>
 *   | a  b  c |
 *   | d  e  f |
 *   | g  h  1 |
 * </pre>
 *
 * <p>and the inverse is its matrix inverse, computed from the adjugate.
 *
 * <p><strong>Why the inverse is normalised.</strong> A projective transform is only defined
 * UP TO A SCALE: multiplying all nine elements by the same non-zero number leaves the
 * mapping it performs unchanged. {@link ProjectiveTransform} fixes the convention that the
 * bottom-right element is 1, and the inverse has to obey the same convention — otherwise
 * {@link applyTransform}'s denominator {@code g·x + h·y + 1} is adding a 1 to a matrix whose
 * bottom-right element is some other number, and every sampled pixel is slightly wrong.
 *
 * <p>The normalisation divides by the adjugate's OWN bottom-right entry, not by the
 * determinant. The two are different quantities, and the difference is the bug: the
 * determinant is {@code a(e-fh) - b(d-fg) + c(dh-eg)}, while the adjugate's bottom-right
 * entry is the cofactor {@code ae - bd}. Dividing by the determinant leaves the
 * bottom-right entry at {@code (ae-bd)/det} — not 1 — and every sampled pixel is off by
 * that factor.
 */
export function invertTransform(transform: ProjectiveTransform): ProjectiveTransform | null {
  const { a, b, c, d, e, f, g, h } = transform;

  // The determinant of
  //   | a  b  c |
  //   | d  e  f |
  //   | g  h  1 |
  const determinant = a * (e - f * h) - b * (d - f * g) + c * (d * h - e * g);

  if (Math.abs(determinant) < 1e-12) {
    return null;
  }

  // The ADJUGATE — the TRANSPOSE of the cofactor matrix — written out entry by entry.
  //
  // The transpose is the part that is easy to get wrong. The cofactor C(i,j) sits at
  // position (i,j) of the cofactor matrix, but the adjugate puts it at (j,i). Writing
  // the adjugate out position by position, rather than deriving it in a loop, keeps
  // the transposition visible.
  //
  //   | e-fh    ch-b   bf-ce |
  //   | fg-d    a-cg   cd-af |
  //   | dh-eg   bg-ah  ae-bd |
  //
  // This matrix satisfies M·adj(M) = det·I.
  const adjugate = {
    a: e - f * h,
    b: c * h - b,
    c: b * f - c * e,
    d: f * g - d,
    e: a - c * g,
    f: c * d - a * f,
    g: d * h - e * g,
    h: b * g - a * h,
    // The bottom-right entry is the cofactor of (3,3): ae - bd.
    bottomRight: a * e - b * d,
  };

  // <strong>WHY THE DIVISOR IS adj(3,3) AND NOT THE DETERMINANT.</strong>
  //
  // The inverse is adj(M)/det, and that matrix's bottom-right entry is
  // (ae - bd)/det — which is NOT 1. The convention {@link ProjectiveTransform} uses is
  // a bottom-right entry of exactly 1, and {@link applyTransform}'s denominator
  // {@code g·x + h·y + 1} assumes it: the implicit "1" has to BE the matrix's own
  // bottom-right entry.
  //
  // So the adjugate is divided by its OWN bottom-right entry instead. That yields
  // (ae - bd)/det · M⁻¹ — a pure SCALE of the true inverse. A projective transform is
  // only defined up to a scale, so this is the same mapping; and the normalised matrix
  // has a bottom-right entry of exactly 1, which is what the denominator needs.
  //
  // Dividing by the determinant instead looks right and is not: it leaves the
  // bottom-right entry at (ae - bd)/det, and every sampled pixel is then off by that
  // factor. The visible symptom was a round-trip that missed its source corner by
  // 0.6 pixels.
  const scale = adjugate.bottomRight;
  if (Math.abs(scale) < 1e-12) {
    return null;
  }

  return {
    a: adjugate.a / scale,
    b: adjugate.b / scale,
    c: adjugate.c / scale,
    d: adjugate.d / scale,
    e: adjugate.e / scale,
    f: adjugate.f / scale,
    g: adjugate.g / scale,
    h: adjugate.h / scale,
  };
}

/**
 * Applies a projective transform to an image.
 *
 * <p><strong>Why it samples BACKWARD from the destination.</strong> A forward map takes
 * each source pixel and scatters it into the destination, which leaves holes wherever the
 * source is sparse. A backward map takes each destination pixel and asks which source
 * pixel belongs there, which fills every pixel exactly once. The destination is sampled
 * at a fixed step, so the output has no holes and no aliasing along the edges of the
 * document.
 *
 * <p><strong>Why the transform is inverted first.</strong> The transform maps the
 * document's corners onto the output rectangle — source to destination. Filling the
 * destination requires the reverse mapping, so the inverse is computed and applied. See
 * {@link invertTransform}.
 */
export function applyTransform(
  image: RgbaImage,
  transform: ProjectiveTransform,
  outputWidth: number,
  outputHeight: number,
): RgbaImage {
  const out = new Uint8ClampedArray(outputWidth * outputHeight * 4);
  const { data: source } = image;

  const inverse = invertTransform(transform);
  if (inverse === null) {
    return { width: outputWidth, height: outputHeight, data: out };
  }

  for (let y = 0; y < outputHeight; y += 1) {
    for (let x = 0; x < outputWidth; x += 1) {
      const denominator = inverse.g * x + inverse.h * y + 1;
      if (Math.abs(denominator) < 1e-12) {
        continue;
      }

      const sourceX = (inverse.a * x + inverse.b * y + inverse.c) / denominator;
      const sourceY = (inverse.d * x + inverse.e * y + inverse.f) / denominator;

      // Bilinear sampling, with the edges clamped rather than wrapped. Wrapping would
      // put the far side of the photo on the near edge, which on a photo of a document
      // means the customer's ID number appears twice.
      const clampedX = Math.min(Math.max(sourceX, 0), image.width - 1);
      const clampedY = Math.min(Math.max(sourceY, 0), image.height - 1);

      const x0 = Math.floor(clampedX);
      const y0 = Math.floor(clampedY);
      const x1 = Math.min(x0 + 1, image.width - 1);
      const y1 = Math.min(y0 + 1, image.height - 1);
      const fractionX = clampedX - x0;
      const fractionY = clampedY - y0;

      const destination = (y * outputWidth + x) * 4;

      for (let channel = 0; channel < 4; channel += 1) {
        const topLeft = source[(y0 * image.width + x0) * 4 + channel] ?? 0;
        const topRight = source[(y0 * image.width + x1) * 4 + channel] ?? 0;
        const bottomLeft = source[(y1 * image.width + x0) * 4 + channel] ?? 0;
        const bottomRight = source[(y1 * image.width + x1) * 4 + channel] ?? 0;

        const top = topLeft + (topRight - topLeft) * fractionX;
        const bottom = bottomLeft + (bottomRight - bottomLeft) * fractionX;
        out[destination + channel] = Math.round(top + (bottom - top) * fractionY);
      }
    }
  }

  return { width: outputWidth, height: outputHeight, data: out };
}

/**
 * Crops a rectangular region out of an image, without transforming it.
 *
 * <p>Used when the document was detected but the caller wants the crop WITHOUT the
 * rectification — which is the case when the document is already nearly axis-aligned and
 * the transform would only resample it.
 */
export function cropRectangular(image: RgbaImage, document: DocumentQuadrilateral): RgbaImage {
  const left = Math.floor(Math.min(document.topLeft.x, document.bottomLeft.x));
  const top = Math.floor(Math.min(document.topLeft.y, document.topRight.y));
  const right = Math.ceil(Math.max(document.topRight.x, document.bottomRight.x));
  const bottom = Math.ceil(Math.max(document.bottomLeft.y, document.bottomRight.y));

  return cropRgba(image, { left, top, right, bottom });
}
