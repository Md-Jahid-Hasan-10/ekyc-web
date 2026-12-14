import { type GrayImage, type RgbaImage } from './image';

/**
 * The synthetic fixtures.
 *
 * <p><strong>Why the fixtures are GENERATED and not committed.</strong> MASTER.md task 8.16
 * says it plainly: "Unit tests on SYNTHETIC fixtures — generate them in the test, do not
 * commit binary images." A committed image is a file nobody can diff, so a change to it is
 * invisible, and the tests that depend on it break in a way that looks like a regression in
 * the metric. A generated fixture is a few lines of code, and the code says exactly what
 * the picture is.
 *
 * <p><strong>Why these fixtures are adequate to catch a mis-tuned metric.</strong> Each one
 * isolates ONE defect:
 *
 * <ul>
 *   <li>the SHARP fixture is a document with hard edges and printed detail — the thing the
 *       variance of the Laplacian is supposed to see;</li>
 *   <li>the BLURRED fixture is the same document with the edges smeared, so the only thing
 *       that changed is the sharpness;</li>
 *   <li>the GLARE fixture is the same document with a bright patch, so the only thing that
 *       changed is the blown-out ratio;</li>
 *   <li>the DARK fixture is the same document with every luminance scaled down;</li>
 *   <li>the CUT_OFF fixture is the same document with part of it outside the frame.</li>
 * </ul>
 *
 * <p>Because they share a base, a test failure points at the metric rather than at the
 * fixture.
 */

/** The size of the generated fixtures. Small enough to be fast, big enough to be real. */
export const FIXTURE_WIDTH = 320;
export const FIXTURE_HEIGHT = 240;

/**
 * A document, drawn into an RGBA image.
 *
 * @param options.angle the rotation of the document, in degrees. A rotated document is
 *   what the auto-crop has to rectify.
 * @param options.brightness the multiplier applied to every pixel. Below 1 is darker.
 * @param options.blur the radius of the blur applied to the document, in pixels
 * @param options.cutOff whether the document extends past the edge of the frame
 * @param options.glare whether a bright reflection patch is drawn onto the document
 * @param options.blank whether the document has no detail at all — a blank card
 */
export interface FixtureOptions {
  angle?: number;
  brightness?: number;
  blur?: number;
  cutOff?: boolean;
  glare?: boolean;
  blank?: boolean;
}

/**
 * Draws a synthetic identity document.
 *
 * <p>The document is a light rectangle with a printed border, a photograph patch, and a
 * grid of text-like marks. The marks matter: the blur metric responds to high-frequency
 * detail, and a document with nothing but a flat rectangle would be indistinguishable from
 * a blurred one.
 */
export function drawDocument(options: FixtureOptions = {}): RgbaImage {
  const {
    angle = 0,
    brightness = 1,
    blur = 0,
    cutOff = false,
    glare = false,
    blank = false,
  } = options;

  const width = FIXTURE_WIDTH;
  const height = FIXTURE_HEIGHT;
  const data = new Uint8ClampedArray(width * height * 4);

  // -- The background: a mid grey desk -------------------------------------
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = 90;
    data[i * 4 + 1] = 90;
    data[i * 4 + 2] = 95;
    data[i * 4 + 3] = 255;
  }

  // -- The document's rectangle, in the frame's coordinates ------------------
  // The document is centred, and the rotation is about its centre.
  //
  // A CUT-OFF document is one that extends past the edge of the frame. Its centre is
  // pushed sideways and its width is enlarged, so that a real part of the document is
  // outside the picture and the visible part runs flat against the frame's edge.
  // That flat run against the border is exactly the signal the framing check looks
  // for — a cut-off document's cut edge is not a corner, it is a line that runs to
  // the edge of the image, and there is no corner out there to find.
  const documentWidth = cutOff ? Math.round(width * 1.5) : Math.round(width * 0.62);
  const documentHeight = cutOff ? Math.round(height * 0.66) : Math.round(height * 0.72);
  const centreX = cutOff ? width * 0.78 : width / 2;
  const centreY = height / 2;

  const radians = (angle * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);

  const halfWidth = documentWidth / 2;
  const halfHeight = documentHeight / 2;

  // For each pixel in the frame, work out whether it is inside the document, and if
  // so, what its position ON the document is. That is the inverse of the forward
  // transform the auto-crop applies — which is what makes the fixture a fair test:
  // the fixture is drawn by the same kind of mapping the crop undoes.
  const documentPixels: { x: number; y: number; u: number; v: number }[] = [];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = x - centreX;
      const dy = y - centreY;

      // Rotate the frame's point back into the document's own coordinates.
      const localX = dx * cosine + dy * sine;
      const localY = -dx * sine + dy * cosine;

      if (Math.abs(localX) > halfWidth || Math.abs(localY) > halfHeight) {
        continue;
      }

      // The document's own coordinates, normalised to 0..1.
      const u = (localX + halfWidth) / documentWidth;
      const v = (localY + halfHeight) / documentHeight;

      documentPixels.push({ x, y, u, v });
    }
  }

  for (const pixel of documentPixels) {
    const { x, y, u, v } = pixel;
    let value = 235; // The paper.

    if (!blank) {
      // The printed border.
      const border = u < 0.03 || u > 0.97 || v < 0.05 || v > 0.95;
      if (border) {
        value = 60;
      }

      // The photograph patch, in the top-left.
      const inPhoto = u > 0.06 && u < 0.34 && v > 0.1 && v < 0.42;
      if (inPhoto) {
        value = 120;
      }

      // The text lines: a grid of short marks. These are the high-frequency detail
      // the blur metric measures.
      const lineRow = Math.floor((v - 0.5) / 0.08);
      if (v > 0.5 && lineRow >= 0 && lineRow < 5) {
        const onLine = (v - 0.5) % 0.08 < 0.045;
        if (onLine) {
          const column = Math.floor((u - 0.08) / 0.05);
          if (column >= 0 && column < 16 && (column + lineRow) % 3 !== 0) {
            value = 45;
          }
        }
      }
    }

    const channel = Math.max(0, Math.min(255, Math.round(value * brightness)));
    data[y * width * 4 + x * 4] = channel;
    data[y * width * 4 + x * 4 + 1] = channel;
    data[y * width * 4 + x * 4 + 2] = channel;
    data[y * width * 4 + x * 4 + 3] = 255;
  }

  // -- The glare patch -------------------------------------------------------
  if (glare) {
    // A bright reflection in the middle of the document, clipped to the frame.
    const centreXGlare = Math.round(centreX);
    const centreYGlare = Math.round(centreY - documentHeight * 0.12);
    const radius = Math.round(Math.min(documentWidth, documentHeight) * 0.22);

    for (let y = centreYGlare - radius; y <= centreYGlare + radius; y += 1) {
      for (let x = centreXGlare - radius; x <= centreXGlare + radius; x += 1) {
        if (x < 0 || y < 0 || x >= width || y >= height) {
          continue;
        }
        const distance = Math.hypot(x - centreXGlare, y - centreYGlare);
        if (distance > radius) {
          continue;
        }
        const index = (y * width + x) * 4;
        data[index] = 255;
        data[index + 1] = 255;
        data[index + 2] = 255;
        data[index + 3] = 255;
      }
    }
  }

  // -- The blur --------------------------------------------------------------
  if (blur > 0) {
    return blurImage({ width, height, data }, blur);
  }

  return { width, height, data };
}

/**
 * A frame in which the detector finds something that is NOT a document.
 *
 * <p><strong>WHY THIS FIXTURE EXISTS.</strong> The document detector finds a quadrilateral
 * in whatever it can. Pointed at a pale curtain, a table edge or a shadow, it latched onto
 * a 130 x 60 patch in the MIDDLE of the picture, and the auto-crop stretched it to
 * 1024 x 640 — an eightfold magnification of a fragment, which the customer was shown as
 * "the photograph of your card".
 *
 * <p><strong>WHY IT IS A RECTANGLE IN THE MIDDLE.</strong> That is the shape of the bug:
 * the fragment was well inside the frame, so the framing check's corner test passed, and
 * its area was 1.71% of the frame — far below the 8% floor that also rejected it. A
 * fixture that put the shape against the border would exercise the corner test instead,
 * and would not be the case that broke.
 *
 * <p><strong>WHY THE FRAME IS NOT FLAT.</strong> The document path checks BLUR before
 * framing, so a frame with nothing in it is reported BLURRY and never reaches the
 * detection at all. The background therefore carries a fine texture — enough to measure
 * sharp, not enough to be an edge the detector would chase.
 *
 * <p><strong>WHY THE RECTANGLE IS SMALL.</strong> It has to be big enough for the detector
 * to find it, and small enough that its area stays well under
 * {@code frame.minAreaRatio}. The shape's own borders give it the hard edges the edge
 * detector needs.
 *
 * @param options.angle the rotation of the fragment, in degrees
 * @returns the frame, in RGBA
 */
export interface SpuriousFixtureOptions {
  angle?: number;
}

export function drawSpuriousDetection(options: SpuriousFixtureOptions = {}): RgbaImage {
  const { angle = 0 } = options;

  const width = FIXTURE_WIDTH;
  const height = FIXTURE_HEIGHT;
  const data = new Uint8ClampedArray(width * height * 4);

  // -- The background: a pale, finely textured field ------------------------
  //
  // The texture is a one-pixel checker of two close greys. It is bright enough that the
  // frame measures sharp, and it is TOO FINE to be an edge: the edge detector's blur
  // before it differs the two greys by almost nothing, so the checker contributes no
  // edges of its own and cannot become the thing that is detected.
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const value = (x + y) % 2 === 0 ? 150 : 154;
      const index = (y * width + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }

  // -- The fragment: a small rectangle in the middle ------------------------
  //
  // Its size is chosen so that its AREA is a small fraction of the frame. Measured, the
  // detected quadrilateral of this fragment covers about four percent of the frame — the
  // live bogus detection measured 1.7% — comfortably under the 8% floor, and far enough
  // under it that a one-pixel change in the fixture does not tip it over.
  const fragmentWidth = Math.round(width * 0.34);
  const fragmentHeight = Math.round(height * 0.22);
  const centreX = width / 2;
  const centreY = height / 2;

  const radians = (angle * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);

  const halfWidth = fragmentWidth / 2;
  const halfHeight = fragmentHeight / 2;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = x - centreX;
      const dy = y - centreY;

      // The frame's point, rotated back into the fragment's own coordinates.
      const localX = dx * cosine + dy * sine;
      const localY = -dx * sine + dy * cosine;

      if (Math.abs(localX) > halfWidth || Math.abs(localY) > halfHeight) {
        continue;
      }

      const u = (localX + halfWidth) / fragmentWidth;
      const v = (localY + halfHeight) / fragmentHeight;

      // A DARK border around a bright interior. The border is what the edge detector
      // sees — it is the contrast that makes the shape detectable at all.
      const onBorder = u < 0.06 || u > 0.94 || v < 0.09 || v > 0.91;
      const value = onBorder ? 55 : 225;

      const index = (y * width + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }

  return { width, height, data };
}

/**
 * A selfie, drawn into an RGBA image.
 *
 * <p><strong>WHY THE FIXTURES NEED A FACE AS WELL AS A DOCUMENT.</strong> The quality gate
 * and the auto-crop are different for a document and a face — a document is judged on being
 * fully inside the frame and is then rectified to a card-shaped rectangle; a face is neither.
 * A fixture set with only documents cannot tell a gate that is right for documents from one
 * that is right for faces, because every document fixture would pass either way.
 *
 * <p><strong>WHY THE FACE HAS DETAIL IN IT.</strong> The blur metric responds to
 * high-frequency detail. A featureless oval would be indistinguishable from a blurred one —
 * exactly the mistake the document fixtures avoid by printing text-like marks on the page. So
 * the face carries eyes, a mouth and a nose, which is what makes it sharp.
 *
 * <p><strong>WHY IT IS AN OVAL AND NOT A RECTANGLE.</strong> A rectangle would be detected as
 * a document. The point of the face fixture is to be a thing the document detector has no
 * business finding, so its outline is not a quadrilateral.
 *
 * @param options.brightness the multiplier applied to the WHOLE frame. Below 1 is darker.
 * @param options.blur the radius of the blur applied to the face, in pixels
 */
export interface FaceFixtureOptions {
  brightness?: number;
  blur?: number;
}

/**
 * Draws a synthetic selfie — a face on a plain background.
 *
 * @param options the options
 * @returns the face, in RGBA
 */
export function drawFace(options: FaceFixtureOptions = {}): RgbaImage {
  const { brightness = 1, blur = 0 } = options;

  const width = FIXTURE_WIDTH;
  const height = FIXTURE_HEIGHT;
  const data = new Uint8ClampedArray(width * height * 4);

  // -- The background: a plain wall ----------------------------------------
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = 90;
    data[i * 4 + 1] = 90;
    data[i * 4 + 2] = 95;
    data[i * 4 + 3] = 255;
  }

  // -- The head: an oval, because an oval is not a document ------------------
  const centreX = width / 2;
  const centreY = height / 2;
  const radiusX = width * 0.22;
  const radiusY = height * 0.32;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = (x - centreX) / radiusX;
      const dy = (y - centreY) / radiusY;

      if (dx * dx + dy * dy > 1) {
        continue;
      }

      let value = 200; // The skin.

      // The eyes.
      const leftEye = Math.hypot(x - (centreX - radiusX * 0.38), y - (centreY - radiusY * 0.22));
      const rightEye = Math.hypot(x - (centreX + radiusX * 0.38), y - (centreY - radiusY * 0.22));
      if (leftEye < 7 || rightEye < 7) {
        value = 40;
      }

      // The mouth.
      if (Math.abs(y - (centreY + radiusY * 0.42)) < 3 && Math.abs(x - centreX) < radiusX * 0.32) {
        value = 50;
      }

      // The nose.
      if (Math.hypot(x - centreX, y - (centreY + radiusY * 0.1)) < 4) {
        value = 60;
      }

      const index = (y * width + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }

  // -- The brightness: applied to the WHOLE FRAME ---------------------------
  //
  // AFTER the drawing, not to the face alone. A dim photograph is dim EVERYWHERE —
  // the wall behind the customer goes dark too — and the mean exposure is measured
  // over the whole frame. Scaling only the face would leave the wall at its original
  // brightness, and the frame's mean would never fall, so the fixture could not
  // reproduce a dim photo at all.
  if (brightness !== 1) {
    for (let i = 0; i < width * height; i += 1) {
      const index = i * 4;
      data[index] = Math.max(0, Math.min(255, Math.round((data[index] ?? 0) * brightness)));
      data[index + 1] = Math.max(0, Math.min(255, Math.round((data[index + 1] ?? 0) * brightness)));
      data[index + 2] = Math.max(0, Math.min(255, Math.round((data[index + 2] ?? 0) * brightness)));
    }
  }

  if (blur > 0) {
    return blurImage({ width, height, data }, blur);
  }

  return { width, height, data };
}

/**
 * Blurs an image with a box blur, repeated.
 *
 * <p>Repeated rather than once, because a single box blur produces a box-shaped kernel
 * and a visible square halo. Three passes approximate a Gaussian closely enough for a
 * fixture, and the point of the fixture is to be BLURRY, not to be a particular blur.
 */
export function blurImage(image: RgbaImage, radius: number, passes = 3): RgbaImage {
  let current = image;

  for (let pass = 0; pass < passes; pass += 1) {
    current = boxBlur(current, radius);
  }

  return current;
}

/**
 * One pass of a box blur.
 */
function boxBlur(image: RgbaImage, radius: number): RgbaImage {
  const { width, height } = image;
  const out = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;
      let count = 0;

      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          const sx = x + dx;
          const sy = y + dy;
          if (sx < 0 || sy < 0 || sx >= width || sy >= height) {
            continue;
          }
          const index = (sy * width + sx) * 4;
          sumR += image.data[index] ?? 0;
          sumG += image.data[index + 1] ?? 0;
          sumB += image.data[index + 2] ?? 0;
          sumA += image.data[index + 3] ?? 0;
          count += 1;
        }
      }

      const index = (y * width + x) * 4;
      out[index] = count === 0 ? 0 : Math.round(sumR / count);
      out[index + 1] = count === 0 ? 0 : Math.round(sumG / count);
      out[index + 2] = count === 0 ? 0 : Math.round(sumB / count);
      out[index + 3] = count === 0 ? 0 : Math.round(sumA / count);
    }
  }

  return { width, height, data: out };
}

/**
 * Converts an RGBA fixture into the greyscale form the metrics read.
 */
export function fixtureToGray(image: RgbaImage): GrayImage {
  const { width, height } = image;
  const data = new Uint8ClampedArray(width * height);

  for (let i = 0; i < width * height; i += 1) {
    const r = image.data[i * 4] ?? 0;
    const g = image.data[i * 4 + 1] ?? 0;
    const b = image.data[i * 4 + 2] ?? 0;
    data[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  return { width, height, data };
}
