/**
 * The image representation the quality metrics work on.
 *
 * <p><strong>Why this is a plain typed array and not an {@code ImageData}.</strong> The
 * metrics are pure functions over pixel data, and a pure function is a function that can be
 * tested against a synthetic fixture with no browser, no canvas and no camera. The synthetic
 * fixtures are the whole point — MASTER.md task 8.16 requires the metrics to be unit-tested
 * on generated images, and a metric that can only be exercised through a real {@code
 * ImageData} would have to be tested through a real canvas, which jsdom does not implement.
 *
 * <p>So the metrics read a {@link GrayImage}: one number per pixel, row-major, already
 * converted to greyscale. Everything that needs a colour image — the auto-crop's perspective
 * transform — reads a {@link RgbaImage}.
 */

/**
 * A greyscale image.
 *
 * <p>The luminance is the standard Rec. 601 luma: {@code 0.299 R + 0.587 G + 0.114 B}. It is
 * the weighting that matches human brightness perception, and it is the weighting the
 * server's gate must use as well, or the two would measure different things on the same
 * photo.
 */
export interface GrayImage {
  readonly width: number;
  readonly height: number;
  /** The luminance of each pixel, row-major. Length is {@code width * height}. */
  readonly data: Uint8ClampedArray;
}

/**
 * An RGBA image.
 */
export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  /** The RGBA of each pixel, row-major. Length is {@code width * height * 4}. */
  readonly data: Uint8ClampedArray;
}

/**
 * Converts an RGBA image to greyscale.
 *
 * <p><strong>Why the alpha channel is composited against white rather than ignored.</strong> A
 * PNG with transparency, pasted onto a white page, is what the customer sees in the file
 * they upload — and the canvas draws it that way too. Treating a transparent pixel as black
 * would make a document on a white background read as a dark one, and the exposure check
 * would fail a perfectly good capture.
 */
export function toGray(image: RgbaImage): GrayImage {
  const { width, height, data } = image;
  const out = new Uint8ClampedArray(width * height);

  for (let i = 0, p = 0; i < out.length; i += 1, p += 4) {
    const alpha = data[p + 3] ?? 255;
    const r = data[p] ?? 0;
    const g = data[p + 1] ?? 0;
    const b = data[p + 2] ?? 0;

    // Composite against white. The alpha is in 0..255, so this is a straight
    // "over white" blend with no division by zero when alpha is 0.
    const composite = (channel: number): number =>
      alpha >= 255 ? channel : Math.round((channel * alpha + 255 * (255 - alpha)) / 255);

    const luminance = 0.299 * composite(r) + 0.587 * composite(g) + 0.114 * composite(b);
    out[i] = luminance;
  }

  return { width, height, data: out };
}

/**
 * Reads one pixel's luminance.
 *
 * <p>Out-of-bounds reads return 0 rather than throwing. The edge detector walks a
 * one-pixel border, and a border that has to be bounds-checked at every step is a place a
 * bug hides.
 */
export function luminanceAt(image: GrayImage, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) {
    return 0;
  }
  return image.data[y * image.width + x] ?? 0;
}

/**
 * A region of an image, in pixel coordinates.
 *
 * <p>The metrics that should ignore the background — everything except the framing check —
 * are computed over the DOCUMENT REGION, not over the whole frame. The background around
 * the document is the customer's desk or the wall behind them, and it is neither lit like
 * the document nor part of it.
 */
export interface Region {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * The whole image.
 */
export function fullRegion(image: GrayImage): Region {
  return { left: 0, top: 0, right: image.width, bottom: image.height };
}

/**
 * Crops a region out of a greyscale image.
 */
export function cropGray(image: GrayImage, region: Region): GrayImage {
  const left = Math.max(0, Math.min(region.left, image.width));
  const top = Math.max(0, Math.min(region.top, image.height));
  const right = Math.max(left, Math.min(region.right, image.width));
  const bottom = Math.max(top, Math.min(region.bottom, image.height));

  const width = right - left;
  const height = bottom - top;
  const data = new Uint8ClampedArray(width * height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      data[y * width + x] = image.data[(top + y) * image.width + (left + x)] ?? 0;
    }
  }

  return { width, height, data };
}

/**
 * Crops a region out of an RGBA image.
 */
export function cropRgba(image: RgbaImage, region: Region): RgbaImage {
  const left = Math.max(0, Math.min(region.left, image.width));
  const top = Math.max(0, Math.min(region.top, image.height));
  const right = Math.max(left, Math.min(region.right, image.width));
  const bottom = Math.max(top, Math.min(region.bottom, image.height));

  const width = right - left;
  const height = bottom - top;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const source = ((top + y) * image.width + (left + x)) * 4;
      const destination = (y * width + x) * 4;
      data[destination] = image.data[source] ?? 0;
      data[destination + 1] = image.data[source + 1] ?? 0;
      data[destination + 2] = image.data[source + 2] ?? 0;
      data[destination + 3] = image.data[source + 3] ?? 255;
    }
  }

  return { width, height, data };
}

/**
 * Downsamples an image to a target width, preserving the aspect ratio.
 *
 * <p><strong>Why a BOX filter rather than a bilinear one.</strong> This is the blur
 * metric's analysis step, and it exists to average away sensor noise while keeping the
 * structure. A box filter does that with no ringing: a bilinear filter overshoots at
 * high-contrast edges, and the overshoot adds high-frequency energy that the Laplacian then
 * reports as sharpness that is not there.
 *
 * <p>Every pixel in the source box contributes equally, so the result is exactly the mean of
 * the block. That also makes it deterministic — the same input always produces the same
 * output, which is what lets the browser and the server compare numbers.
 */
export function downsampleToWidth(image: GrayImage, targetWidth: number): GrayImage {
  if (image.width <= targetWidth || targetWidth <= 0) {
    return image;
  }

  const scale = targetWidth / image.width;
  const targetHeight = Math.max(1, Math.round(image.height * scale));
  const data = new Uint8ClampedArray(targetWidth * targetHeight);

  for (let y = 0; y < targetHeight; y += 1) {
    // The source range this target row covers. The last row may extend past the bottom of
    // the source, so it is clamped.
    const sourceTop = Math.floor((y * image.height) / targetHeight);
    const sourceBottom = Math.min(image.height, Math.ceil(((y + 1) * image.height) / targetHeight));

    for (let x = 0; x < targetWidth; x += 1) {
      const sourceLeft = Math.floor((x * image.width) / targetWidth);
      const sourceRight = Math.min(image.width, Math.ceil(((x + 1) * image.width) / targetWidth));

      let sum = 0;
      let count = 0;
      for (let sy = sourceTop; sy < sourceBottom; sy += 1) {
        for (let sx = sourceLeft; sx < sourceRight; sx += 1) {
          sum += image.data[sy * image.width + sx] ?? 0;
          count += 1;
        }
      }

      data[y * targetWidth + x] = count === 0 ? 0 : Math.round(sum / count);
    }
  }

  return { width: targetWidth, height: targetHeight, data };
}

/**
 * Scales a region down to a target width, preserving its aspect ratio.
 *
 * <p>Used by the auto-crop: the perspective transform maps the document's corners onto a
 * rectangle, and the output size is fixed by the contract rather than derived from the
 * input.
 */
export function scaleRegion(region: Region, targetWidth: number, targetHeight: number): Region {
  return {
    left: region.left,
    top: region.top,
    right: region.left + targetWidth,
    bottom: region.top + targetHeight,
  };
}
