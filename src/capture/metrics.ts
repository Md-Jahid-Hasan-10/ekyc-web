import {
  cropGray,
  downsampleToWidth,
  fullRegion,
  luminanceAt,
  type GrayImage,
  type Region,
} from './image';
import {
  QUALITY_THRESHOLDS,
  type CaptureQualityThresholds,
} from './qualityThresholds';
import type { CaptureSubject } from './subject';

/**
 * The capture-quality metrics.
 *
 * <p>Each metric is a PURE function over pixel data, and each is measured over the DOCUMENT
 * REGION rather than over the whole frame. The background around the document is the
 * customer's desk or the wall behind them, and it is neither lit like the document nor part
 * of it — a dark desk in a bright room would drag the mean exposure down and fail a
 * perfectly good capture.
 */

/**
 * The metrics of one capture.
 */
export interface QualityMetrics {
  /**
   * The variance of the Laplacian over the document region — the BLUR metric. Higher is
   * sharper.
   */
  sharpness: number;
  /** The proportion of blown-out pixels in the document region — the GLARE metric. */
  glareRatio: number;
  /** The mean luminance of the document region — the EXPOSURE metric. */
  meanExposure: number;
  /** The standard deviation of the luminance of the document region. */
  exposureSpread: number;
  /**
   * The standard deviation divided by the mean — the CONTRAST metric.
   *
   * <p>Brightness-independent, so a dark photo and a bright photo of the same scene score
   * the same. That is what lets the contrast check answer "is there anything in this
   * picture", independently of "is there enough light".
   */
  contrastRatio: number;
  /** The detected document quadrilateral, or null when none was found. */
  document: DocumentQuadrilateral | null;
}

/**
 * The four corners of a detected document, in the source image's coordinates.
 *
 * <p>They are in the order top-left, top-right, bottom-right, bottom-left, and they are
 * NOT guaranteed to be axis-aligned — that is the point of detecting a quadrilateral rather
 * than a rectangle.
 */
export interface DocumentQuadrilateral {
  readonly topLeft: Point;
  readonly topRight: Point;
  readonly bottomRight: Point;
  readonly bottomLeft: Point;
}

/** A point in pixel coordinates. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * The variance of the Laplacian, over the whole image.
 *
 * <p><strong>Why the Laplacian and not a gradient.</strong> The Laplacian responds to second
 * derivatives, so it responds to an EDGE — the place where the image changes quickly — and
 * not to a gentle ramp. A document has edges everywhere: text, the photo, the printed border,
 * the security features. A blurred document has almost none, and its Laplacian variance
 * collapses.
 *
 * <p><strong>Why the VARIANCE and not the mean.</strong> The mean absolute Laplacian of a
 * blurred image is near zero for the same reason the variance is — there is no structure.
 * But the variance additionally rewards CONTRAST between the edges and the flat areas, which
 * is what separates a sharp document from a flat grey one. The variance is also far more
 * stable across image sizes, which matters because the metric runs on a downsampled image.
 *
 * <p><strong>Why the border pixels are excluded.</strong> The Laplacian is computed with a
 * 3x3 neighbourhood, so the outermost pixel ring has no full neighbourhood. Treating those
 * as zero would drag the variance down by however much border there is — and a small
 * downsampled image has proportionally more border, so the metric would quietly depend on
 * the image size. They are skipped instead.
 */
export function varianceOfLaplacian(image: GrayImage): number {
  const { width, height } = image;
  if (width < 3 || height < 3) {
    return 0;
  }

  let sum = 0;
  let sumSquares = 0;
  let count = 0;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      // The 4-neighbour Laplacian: L = -4c + up + down + left + right. The diagonal
      // terms of the full 8-neighbour kernel are dropped because they double-count the
      // centre pixel's contribution and make the kernel more sensitive to the exact
      // downsample alignment.
      const centre = luminanceAt(image, x, y);
      const laplacian =
        -4 * centre +
        luminanceAt(image, x, y - 1) +
        luminanceAt(image, x, y + 1) +
        luminanceAt(image, x - 1, y) +
        luminanceAt(image, x + 1, y);

      sum += laplacian;
      sumSquares += laplacian * laplacian;
      count += 1;
    }
  }

  if (count === 0) {
    return 0;
  }

  const mean = sum / count;
  const variance = sumSquares / count - mean * mean;
  // Floating point can push a tiny negative variance to a small negative number.
  return variance > 0 ? variance : 0;
}

/**
 * The proportion of pixels above a luminance threshold — the GLARE metric.
 *
 * <p>Restricted to the document region: a blown-out ceiling light behind the customer is
 * not a problem with their document.
 */
export function glareRatio(image: GrayImage, region: Region, luminanceThreshold: number): number {
  const cropped = cropGray(image, region);
  if (cropped.width === 0 || cropped.height === 0) {
    return 0;
  }

  let blown = 0;
  for (let i = 0; i < cropped.data.length; i += 1) {
    if ((cropped.data[i] ?? 0) >= luminanceThreshold) {
      blown += 1;
    }
  }

  return blown / cropped.data.length;
}

/**
 * The mean and the standard deviation of the luminance — the EXPOSURE metric.
 */
export function exposure(
  image: GrayImage,
  region: Region,
): { mean: number; standardDeviation: number } {
  const cropped = cropGray(image, region);
  if (cropped.width === 0 || cropped.height === 0) {
    return { mean: 0, standardDeviation: 0 };
  }

  let sum = 0;
  for (let i = 0; i < cropped.data.length; i += 1) {
    sum += cropped.data[i] ?? 0;
  }
  const mean = sum / cropped.data.length;

  let sumSquares = 0;
  for (let i = 0; i < cropped.data.length; i += 1) {
    const difference = (cropped.data[i] ?? 0) - mean;
    sumSquares += difference * difference;
  }
  const variance = sumSquares / cropped.data.length;

  return { mean, standardDeviation: variance > 0 ? Math.sqrt(variance) : 0 };
}

/**
 * The edges of an image, by the Canny operator.
 *
 * <p><strong>Why Canny and not a plain gradient threshold.</strong> A plain threshold on the
 * gradient finds every bit of texture in the photo — the grain of the paper, the weave of a
 * shirt, the noise on the lens. The document's outline is a much stronger, much longer
 * contour, and what the detector needs is the OUTLINE, not every edge in the image.
 *
 * <p>Canny is used here in its two-stage form: a gradient threshold, followed by a
 * non-maximum suppression that keeps only the local maximum along the gradient direction,
 * followed by hysteresis that keeps a weak edge only when it is connected to a strong one.
 * Hysteresis is what removes the texture noise: a grain edge is weak and isolated, and it
 * is dropped; the document's border is strong, and it is kept.
 *
 * <p>The implementation is deliberately small and self-contained. A WebGL or WASM version
 * would be faster, and it would also be a dependency the web repo does not have, for a
 * metric that runs once per capture on a phone-sized image.
 */
export function detectEdges(image: GrayImage, lowThreshold: number, highThreshold: number): GrayImage {
  const { width, height } = image;
  const edges = new Uint8ClampedArray(width * height);

  if (width < 3 || height < 3) {
    return { width, height, data: edges };
  }

  // -- Step 1: the gradients ------------------------------------------------
  const magnitude = new Float32Array(width * height);
  const direction = new Float32Array(width * height);

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const gx =
        -luminanceAt(image, x - 1, y) +
        luminanceAt(image, x + 1, y) -
        2 * luminanceAt(image, x - 1, y - 1) +
        2 * luminanceAt(image, x + 1, y - 1) -
        luminanceAt(image, x - 1, y + 1) +
        luminanceAt(image, x + 1, y + 1);

      const gy =
        -luminanceAt(image, x - 1, y - 1) -
        2 * luminanceAt(image, x, y - 1) -
        luminanceAt(image, x + 1, y - 1) +
        luminanceAt(image, x - 1, y + 1) +
        2 * luminanceAt(image, x, y + 1) +
        luminanceAt(image, x + 1, y + 1);

      const index = y * width + x;
      magnitude[index] = Math.hypot(gx, gy);
      // The gradient DIRECTION, as an angle. It is kept because the non-maximum
      // suppression compares each pixel against its neighbours ALONG this direction.
      direction[index] = Math.atan2(gy, gx);
    }
  }

  // -- Step 2: non-maximum suppression --------------------------------------
  const suppressed = new Uint8ClampedArray(width * height);

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x;
      const angle = direction[index] ?? 0;

      // The two neighbours along the gradient direction. The angle is quantised into
      // four sectors, and each sector maps to a pair of neighbours — which is what
      // makes this the standard Canny approximation rather than an interpolation.
      let neighbourA: number;
      let neighbourB: number;

      const degrees = ((angle * 180) / Math.PI + 180) % 180;
      if (degrees < 22.5 || degrees >= 157.5) {
        neighbourA = magnitude[index - 1] ?? 0;
        neighbourB = magnitude[index + 1] ?? 0;
      } else if (degrees < 67.5) {
        neighbourA = magnitude[index - width + 1] ?? 0;
        neighbourB = magnitude[index + width - 1] ?? 0;
      } else if (degrees < 112.5) {
        neighbourA = magnitude[index - width] ?? 0;
        neighbourB = magnitude[index + width] ?? 0;
      } else {
        neighbourA = magnitude[index - width - 1] ?? 0;
        neighbourB = magnitude[index + width + 1] ?? 0;
      }

      const value = magnitude[index] ?? 0;
      suppressed[index] = value >= neighbourA && value >= neighbourB ? value : 0;
    }
  }

  // -- Step 3: hysteresis ----------------------------------------------------
  // A pixel above the high threshold is definitely an edge. A pixel above the low
  // threshold is an edge ONLY if it is connected to one that is. The traversal is an
  // explicit stack rather than a recursion, because a recursion over a large image can
  // overflow the call stack.
  const visited = new Uint8ClampedArray(width * height);
  const stack: number[] = [];

  const isStrong = (index: number): boolean => (suppressed[index] ?? 0) >= highThreshold;
  const isWeak = (index: number): boolean => {
    const value = suppressed[index] ?? 0;
    return value >= lowThreshold && value < highThreshold;
  };

  for (let index = 0; index < suppressed.length; index += 1) {
    if (!isStrong(index) || visited[index] === 1) {
      continue;
    }

    stack.push(index);
    visited[index] = 1;

    while (stack.length > 0) {
      const current = stack.pop();
      if (current === undefined) {
        break;
      }
      edges[current] = 255;

      const cx = current % width;
      const cy = Math.floor(current / width);

      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) {
            continue;
          }
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
            continue;
          }
          const neighbour = ny * width + nx;
          if (visited[neighbour] === 1) {
            continue;
          }
          if (isStrong(neighbour) || isWeak(neighbour)) {
            visited[neighbour] = 1;
            stack.push(neighbour);
          }
        }
      }
    }
  }

  return { width, height, data: edges };
}

/**
 * The convex hull of a set of points, by Andrew's monotone chain.
 *
 * <p>The hull of the document's edge pixels is the document's OUTLINE. The hull of a
 * rectangle's pixels is the rectangle — the corners come out exactly, because a corner is
 * an extreme point in both directions and the chain keeps it.
 */
export function convexHull(points: readonly Point[]): Point[] {
  if (points.length < 3) {
    return [...points];
  }

  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);

  const cross = (o: Point, a: Point, b: Point): number =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point[] = [];
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, point) <= 0) {
      lower.pop();
    }
    lower.push(point);
  }

  const upper: Point[] = [];
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const point = sorted[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, point) <= 0) {
      upper.pop();
    }
    upper.push(point);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Reduces a convex hull to its four corners.
 *
 * <p><strong>Why the corners are picked by ANGLE and not by extreme projection.</strong> A
 * convex hull of a document's edge pixels has one vertex at (or very near) each corner of
 * the document, and some number of extra vertices along the edges. The corner vertices are
 * the ones the hull "turns" at — the interior angle there is close to 90 degrees, while
 * along a straight edge the interior angle is close to 180.
 *
 * <p>So the corners are found by walking the hull and keeping the vertices where the turn
 * is sharpest. That is stable for a rotated document, which an extreme-projection method is
 * not: the "topmost" point of a tilted rectangle is a single corner, and the "top-right"
 * extreme is the SAME point, so the quadrilateral degenerates.
 *
 * <p><strong>Why the ordering is a CYCLIC sort around the centroid.</strong> Once the four
 * corners are known, they have to be put in the order top-left, top-right, bottom-right,
 * bottom-left — and that order is the order they go AROUND the shape. Sorting by angle
 * around the centroid gives that order directly. Any other method has to work out which
 * pairs are adjacent and which are opposite, which is exactly the part that goes wrong.
 *
 * <p><strong>Why the ROTATION is then chosen by the long edge.</strong> A cyclic sort gives
 * four rotations of the same cycle. An identity card is LONGER than it is tall, so the
 * edge that joins the two corners furthest apart in the long direction is the card's
 * TOP edge. That fixes the rotation, and the remaining ambiguity — which end of the top
 * edge is the left — is fixed by the image's own left-to-right direction.
 */
export function fourCornersOf(hull: readonly Point[]): DocumentQuadrilateral | null {
  if (hull.length < 4) {
    return null;
  }

  const corners = pickCorners(hull);
  if (corners === null) {
    return null;
  }

  // -- The cyclic order ------------------------------------------------------
  const centre = corners.reduce(
    (accumulator, point) => ({
      x: accumulator.x + point.x / corners.length,
      y: accumulator.y + point.y / corners.length,
    }),
    { x: 0, y: 0 },
  );

  const ordered = [...corners].sort((a, b) => {
    const angleA = Math.atan2(a.y - centre.y, a.x - centre.x);
    const angleB = Math.atan2(b.y - centre.y, b.x - centre.x);
    return angleA - angleB;
  });

  // -- The rotation ----------------------------------------------------------
  // The cyclic sort gives four rotations of the same cycle. The rotation is fixed by
  // which edge is the card's TOP edge, and the top edge is the one whose MIDPOINT is
  // highest in the image — the edge at the top of the card.
  //
  // The longest edge is NOT the right rule: for an identity card the long edges are the
  // two horizontal ones, and the longest of them could be either the top or the bottom.
  // A card photographed upside down would then be rectified upside down, and the OCR
  // would read a card that is the right way up in the picture but the wrong way up in
  // the output. The midpoint rule cannot be fooled that way.
  const edges: { from: Point; to: Point; midpointY: number }[] = [];
  for (let i = 0; i < ordered.length; i += 1) {
    const from = ordered[i]!;
    const to = ordered[(i + 1) % ordered.length]!;
    edges.push({ from, to, midpointY: (from.y + to.y) / 2 });
  }

  // The top edge is the one with the smallest midpoint y — the highest in the image.
  const topEdge = edges.reduce((best, edge) => (edge.midpointY < best.midpointY ? edge : best));

  // The bottom edge is the one OPPOSITE the top edge — the edge that shares no corner
  // with it.
  const bottomEdge = edges.find(
    (edge) =>
      edge.from !== topEdge.from &&
      edge.from !== topEdge.to &&
      edge.to !== topEdge.from &&
      edge.to !== topEdge.to,
  );

  if (bottomEdge === undefined) {
    return null;
  }

  // The top edge, walked LEFT TO RIGHT in the image's own coordinates. The cyclic
  // order runs counter-clockwise in image coordinates (y grows downwards), so the
  // edge may need reversing to put the left-hand end first.
  const goesLeftToRight = topEdge.from.x <= topEdge.to.x;
  const topLeft = goesLeftToRight ? topEdge.from : topEdge.to;
  const topRight = goesLeftToRight ? topEdge.to : topEdge.from;

  const bottomGoesLeftToRight = bottomEdge.from.x <= bottomEdge.to.x;
  const bottomLeft = bottomGoesLeftToRight ? bottomEdge.from : bottomEdge.to;
  const bottomRight = bottomGoesLeftToRight ? bottomEdge.to : bottomEdge.from;

  return { topLeft, topRight, bottomRight, bottomLeft };
}

/**
 * Picks the four corners out of a convex hull.
 *
 * <p><strong>The rule.</strong> The four corners of the document are the four hull vertices
 * that enclose the LARGEST area. The hull of a rectangle's edge pixels has one vertex at
 * (or very near) each corner of the rectangle, plus a few extra vertices along the edges
 * where the edge pixel run wobbles by a pixel. Those extra vertices are very close to the
 * straight edge between two real corners, so choosing them instead of the real corners
 * costs almost no area — and choosing a vertex on the WRONG side of the rectangle costs
 * a great deal.
 *
 * <p><strong>Why the largest area and not the sharpest turns.</strong> The turn angle at a
 * hull vertex is a poor discriminator on a real edge map. A one-pixel wobble in a
 * straight edge produces two vertices with a sharp turn between them, and those can be
 * sharper than a real corner that the edge detector rounded off. The area criterion has
 * no such failure mode: a wobble along an edge barely changes the enclosed area, and a
 * wrong corner changes it a lot.
 *
 * <p>The search is exhaustive over the combinations of four hull vertices. A hull of a
 * document has a handful of vertices — the four corners plus a few wobbles — so the
 * combinations are a few dozen, and the search is instant. When the hull is large (a
 * noisy photo can produce a hull with dozens of vertices), the search is capped at the
 * vertices with the widest spread, because a corner is always an extreme point in at
 * least one direction.
 */
function pickCorners(hull: readonly Point[]): Point[] | null {
  if (hull.length === 4) {
    return [...hull];
  }

  if (hull.length < 4) {
    return null;
  }

  // The candidates. A hull vertex that is not extreme in ANY direction cannot be a
  // corner of the document, so the extremes are kept and the rest are dropped.
  const candidates = extremeVertices(hull);
  if (candidates.length < 4) {
    return null;
  }

  let best: Point[] | null = null;
  let bestArea = -1;

  const combinations = combinationsOfFour(candidates);
  for (const combination of combinations) {
    const area = polygonAreaOf(combination);
    if (area > bestArea) {
      bestArea = area;
      best = combination;
    }
  }

  return best;
}

/**
 * The hull vertices that are extreme in at least one direction.
 *
 * <p>A corner of the document is the topmost, bottommost, leftmost or rightmost point of
 * the hull — always, because it is the meeting of two straight edges. A vertex in the
 * middle of an edge is none of those. So the four extremes are a superset of the
 * corners, and they are few enough to search exhaustively.
 */
function extremeVertices(hull: readonly Point[]): Point[] {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const point of hull) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }

  const extremes = new Map<string, Point>();
  for (const point of hull) {
    if (
      point.x === minX ||
      point.x === maxX ||
      point.y === minY ||
      point.y === maxY
    ) {
      extremes.set(`${point.x},${point.y}`, point);
    }
  }

  return [...extremes.values()];
}

/**
 * Every combination of four points, as a list.
 *
 * <p>Capped, so a hull with many vertices cannot make this quadratic-and-then-some. The
 * cap is generous for the hulls a document's edge map produces.
 */
function combinationsOfFour(points: readonly Point[]): Point[][] {
  const result: Point[][] = [];
  const limit = 5000;

  for (let a = 0; a < points.length - 3; a += 1) {
    for (let b = a + 1; b < points.length - 2; b += 1) {
      for (let c = b + 1; c < points.length - 1; c += 1) {
        for (let d = c + 1; d < points.length; d += 1) {
          result.push([
            points[a]!,
            points[b]!,
            points[c]!,
            points[d]!,
          ]);
          if (result.length >= limit) {
            return result;
          }
        }
      }
    }
  }

  return result;
}

/**
 * The area of a quadrilateral, by the shoelace formula.
 *
 * <p>The four points do not have to be in order — the shoelace formula gives the
 * (possibly self-intersecting) polygon area, and for the purpose of choosing the best
 * four corners, the maximum over all orders is what is wanted. In practice the points
 * come from a convex hull and are already in cyclic order among themselves.
 */
function polygonAreaOf(points: readonly Point[]): number {
  if (points.length < 3) {
    return 0;
  }

  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const current = points[i]!;
    const next = points[(i + 1) % points.length]!;
    sum += current.x * next.y - next.x * current.y;
  }

  return Math.abs(sum) / 2;
}

/**
 * Finds the document's quadrilateral in an image.
 *
 * <p><strong>Why a real edge detection and not a fixed margin.</strong> The phone is held at
 * an angle, and the document is not centred in the frame. A fixed margin would fail a
 * perfectly good capture taken at an angle, and would pass a document that is cut off on
 * one side. The two errors are opposite, and both are common, so neither margin is safer
 * than the other — only a real detection handles both.
 *
 * <p><strong>What it does.</strong> It finds the edges, takes the largest connected
 * component of the edge pixels — which is the document's outline, because the outline is
 * the longest contour in the picture — takes the convex hull of that component, and reduces
 * the hull to its four corners.
 *
 * <p><strong>Why the largest component.</strong> A photograph of a document contains other
 * edges: the shadow of the hand, a logo on the desk, a picture on the wall. The document's
 * outline is the largest closed contour, and the largest connected edge component is
 * almost always it.
 *
 * <p>Returns {@code null} when there is no document — and {@code null} is a legitimate
 * answer, not a failure. The caller falls back to the un-cropped image, because a slightly
 * crooked document beats a failed capture.
 */
export function detectDocument(
  image: GrayImage,
  thresholds: CaptureQualityThresholds = QUALITY_THRESHOLDS,
): DocumentQuadrilateral | null {
  const edges = detectEdges(
    image,
    thresholds.frame.cannyLowThreshold,
    thresholds.frame.cannyHighThreshold,
  );

  const component = largestConnectedComponent(edges);
  if (component.length < thresholds.frame.minDocumentVertices) {
    return null;
  }

  const hull = convexHull(component);
  if (hull.length < 4) {
    return null;
  }

  return fourCornersOf(hull);
}

/**
 * The largest connected component of the non-zero pixels of an edge image.
 *
 * <p>Eight-connectivity, because a diagonal edge — which is exactly what a tilted
 * document's border is — is not connected under four-connectivity. A document held at 20
 * degrees would be four separate edges under four-connectivity, and the largest component
 * would be a quarter of the border.
 */
function largestConnectedComponent(edges: GrayImage): Point[] {
  const { width, height } = edges;
  const visited = new Uint8ClampedArray(width * height);
  let largest: Point[] = [];

  for (let start = 0; start < edges.data.length; start += 1) {
    if ((edges.data[start] ?? 0) === 0 || visited[start] === 1) {
      continue;
    }

    const component: Point[] = [];
    const stack: number[] = [start];
    visited[start] = 1;

    while (stack.length > 0) {
      const current = stack.pop();
      if (current === undefined) {
        break;
      }

      const cx = current % width;
      const cy = Math.floor(current / width);
      component.push({ x: cx, y: cy });

      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) {
            continue;
          }
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
            continue;
          }
          const neighbour = ny * width + nx;
          if (visited[neighbour] === 1 || (edges.data[neighbour] ?? 0) === 0) {
            continue;
          }
          visited[neighbour] = 1;
          stack.push(neighbour);
        }
      }
    }

    if (component.length > largest.length) {
      largest = component;
    }
  }

  return largest;
}

/**
 * The region the document occupies, or the whole image when no document was detected.
 */
export function documentRegion(
  image: GrayImage,
  document: DocumentQuadrilateral | null,
): Region {
  if (document === null) {
    return fullRegion(image);
  }

  return {
    left: Math.floor(Math.min(document.topLeft.x, document.bottomLeft.x)),
    top: Math.floor(Math.min(document.topLeft.y, document.topRight.y)),
    right: Math.ceil(Math.max(document.topRight.x, document.bottomRight.x)),
    bottom: Math.ceil(Math.max(document.bottomLeft.y, document.bottomRight.y)),
  };
}

/**
 * Computes every metric of a capture.
 *
 * <p><strong>THE ORDER MATTERS.</strong> The blur metric runs on the DOWNSAMPLED image, and
 * the glare and exposure metrics run on the DOCUMENT REGION of the original. The detection
 * therefore runs first — the region is needed before the glare and exposure metrics can be
 * computed — and the blur metric uses the downsampled original rather than the cropped
 * region, because the blur threshold was calibrated on a full downsampled frame.
 *
 * <p><strong>AND WHY A FACE SKIPS THE DETECTION.</strong> The detector looks for the outline
 * of a rectangular document. Run on a face it does not fail cleanly — it finds a spurious
 * quadrilateral in the eye and mouth region, and the framing check then reports the face as a
 * cut-off document. So for a face the detector is not run at all: there is no document region,
 * and the metrics are measured over the WHOLE FRAME, which is the region a face actually
 * occupies.
 */
export function computeMetrics(
  image: GrayImage,
  thresholds: CaptureQualityThresholds = QUALITY_THRESHOLDS,
  subject: CaptureSubject = 'DOCUMENT',
): QualityMetrics {
  // A FACE HAS NO DOCUMENT REGION, so the detector is not run and the metrics are measured
  // over the whole frame. The detection is also the most expensive part of the metrics, so
  // skipping it is not only more correct — it is cheaper.
  const document = subject === 'FACE' ? null : detectDocument(image, thresholds);
  const region = subject === 'FACE' ? fullRegion(image) : documentRegion(image, document);

  const analysis = downsampleToWidth(image, thresholds.blur.analysisWidth);
  const sharpness = varianceOfLaplacian(analysis);

  const { mean, standardDeviation } = exposure(image, region);
  const glare = glareRatio(image, region, thresholds.glare.luminanceThreshold);

  return {
    sharpness,
    glareRatio: glare,
    meanExposure: mean,
    exposureSpread: standardDeviation,
    // A mean of zero means the picture is entirely black. There is no contrast to
    // measure against a zero mean, so the ratio is zero — and the mean check catches
    // it as TOO_DARK.
    contrastRatio: mean > 0 ? standardDeviation / mean : 0,
    document,
  };
}
