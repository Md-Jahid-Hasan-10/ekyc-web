import raw from './qualityThresholds.json';

/**
 * The capture-quality thresholds, typed.
 *
 * <p><strong>Why these numbers are not written here.</strong> They are the same numbers the
 * server's quality gate uses (MASTER.md task 8.13), and the server reads them from
 * {@code ekyc-common-contracts/src/main/resources/capture-quality.json}. The copy in this
 * repo is a MIRROR of that file, and {@code npm run check:thresholds} fails the CI build if
 * the two ever drift apart.
 *
 * <p><strong>Why a mirror and not a shared jar.</strong> {@code ekyc-web} is independent of
 * the Java build — it never imports the contracts jar, so a frontend change can never break
 * the Java build (MASTER.md §5). A Java constant cannot reach the browser without a codegen
 * step (a second copy, plus a build-order dependency this repo does not have) or the browser
 * fetching the numbers from the API at runtime (which would make the client check only as
 * good as the network, and would silently degrade to "no check" if the fetch failed).
 *
 * <p><strong>Why the drift matters at all.</strong> The two checks have different
 * authority — the browser's is a UX affordance, the server's is the gate — but they must
 * AGREE on the numbers. If they disagree, a customer holds a photo up to the camera, the
 * browser approves it, they upload it, and the server rejects it with
 * {@code DOCUMENT_QUALITY_FAILED} and no explanation of what was wrong with a photo the
 * browser just approved. That is the failure this file and the check script exist to make
 * impossible.
 */

/** The blur metric's thresholds. */
export interface BlurThresholds {
  /**
   * The variance-of-Laplacian below which the capture is too blurry.
   *
   * <p>On the VARIANCE, not the raw Laplacian. The raw value scales with the size and the
   * content of the image, so a fixed cut-off on it means nothing across devices.
   */
  minVariance: number;
  /**
   * The width the image is downsampled to before the blur metric runs.
   *
   * <p><strong>This is part of the contract, not an implementation detail.</strong> The
   * full-resolution variance of a Laplacian is dominated by sensor noise, which is
   * high-frequency and therefore RAISES the variance of a noisy image — a noisy image looks
   * sharp to the metric. Downsampling averages the noise away and leaves the structure,
   * which is what the metric is supposed to measure. The browser and the server must
   * downsample the SAME way, or they measure different things on the same photo.
   */
  analysisWidth: number;
}

/** The glare metric's thresholds. */
export interface GlareThresholds {
  /**
   * The proportion of blown-out pixels above which the capture fails.
   *
   * <p>A ratio, not a count, so it does not depend on the size of the photo. A 12-megapixel
   * image and a 1-megapixel image of the same bad capture fail at the same ratio.
   */
  maxRatio: number;
  /**
   * The luminance above which a pixel counts as blown out.
   *
   * <p>High on purpose: it must be above the brightest legitimate paper, or a correctly
   * exposed white identity card reads as glare — a rejection rate of nearly 100%, presented
   * as a bug in the glare metric rather than in the number.
   */
  luminanceThreshold: number;
}

/** The exposure metric's thresholds. */
export interface ExposureThresholds {
  /** The mean luminance below which the capture is too dark. */
  minMean: number;
  /** The mean luminance above which the capture is too bright. */
  maxMean: number;
  /**
   * The contrast ratio below which the capture has too little detail.
   *
   * <p>The standard deviation divided by the mean. A RATIO rather than an absolute spread,
   * because the spread scales with the brightness: a uniformly darkened photo has both a
   * small mean and a small spread, so an absolute floor would report it as "no contrast"
   * and tell the customer to increase the contrast — when the actual problem is that the
   * room is dark. The ratio is the same for a dark photo and a bright photo of the same
   * scene.
   *
   * <p>It catches the case the mean cannot: a photograph of a blank card has a perfectly
   * good mean and no detail at all.
   */
  minContrastRatio: number;
}

/** The framing metric's thresholds. */
export interface FrameThresholds {
  /**
   * How far inside the frame a document corner must be, in pixels.
   *
   * <p>Zero would accept a document whose corner touches the very edge of the frame, which
   * in practice means the corner IS cut off — the photo has no margin there to tell.
   */
  minCornerInset: number;
  /** The fraction of the frame the detected document must cover. */
  minAreaRatio: number;
  /**
   * The number of corners the detector must find for the detection to count.
   *
   * <p>Below it there is no quadrilateral, and the capture falls back to the un-cropped
   * image — which is the right answer, because a slightly crooked document beats a failed
   * capture.
   */
  minDocumentVertices: number;
  /** The lower Canny edge threshold. */
  cannyLowThreshold: number;
  /** The upper Canny edge threshold. */
  cannyHighThreshold: number;
}

/** The auto-crop's settings. */
export interface AutoCropThresholds {
  /** The width of the rectified image. */
  outputWidth: number;
  /** The height of the rectified image. */
  outputHeight: number;
  /** Whether the auto-crop runs at all. */
  enable: boolean;
}

/** The whole threshold set. */
export interface CaptureQualityThresholds {
  /** The version of the threshold set. */
  version: number;
  /** When the thresholds were last changed. */
  updatedAt: string;
  /** The blur metric's thresholds. */
  blur: BlurThresholds;
  /** The glare metric's thresholds. */
  glare: GlareThresholds;
  /** The exposure metric's thresholds. */
  exposure: ExposureThresholds;
  /** The framing metric's thresholds. */
  frame: FrameThresholds;
  /** The auto-crop's settings. */
  autoCrop: AutoCropThresholds;
}

/**
 * The thresholds.
 *
 * <p><strong>Why the JSON is cast rather than validated at runtime.</strong> The file is
 * checked against the contracts original by {@code npm run check:thresholds} at CI time, and
 * a malformed mirror fails that check before the build is ever run. A runtime validator would
 * be a second place to change the shape, and it would only ever fire in production.
 */
export const QUALITY_THRESHOLDS = raw as unknown as CaptureQualityThresholds;

/**
 * The thresholds, as a fresh copy.
 *
 * <p>A caller that wants to tune a threshold for a test — the synthetic-fixture tests tune
 * them to isolate one metric at a time — gets its own object rather than mutating the shared
 * one. A test that mutated the exported constant would change it for every test that ran
 * after it, and the order of the tests would decide the outcome.
 */
export function thresholdsWith(overrides: {
  blur?: Partial<BlurThresholds>;
  glare?: Partial<GlareThresholds>;
  exposure?: Partial<ExposureThresholds>;
  frame?: Partial<FrameThresholds>;
  autoCrop?: Partial<AutoCropThresholds>;
}): CaptureQualityThresholds {
  return {
    ...QUALITY_THRESHOLDS,
    blur: { ...QUALITY_THRESHOLDS.blur, ...overrides.blur },
    glare: { ...QUALITY_THRESHOLDS.glare, ...overrides.glare },
    exposure: { ...QUALITY_THRESHOLDS.exposure, ...overrides.exposure },
    frame: { ...QUALITY_THRESHOLDS.frame, ...overrides.frame },
    autoCrop: { ...QUALITY_THRESHOLDS.autoCrop, ...overrides.autoCrop },
  };
}
