import { create } from 'zustand';

import type { QualityFailureReason } from '@/capture/quality';

/**
 * The camera and capture state.
 *
 * <p><strong>THE CAPTURED IMAGE IS NEVER PERSISTED.</strong> A captured identity document
 * is the customer's PII. It lives in a module-level variable, in this store's memory, and
 * nowhere else — not {@code localStorage}, not {@code sessionStorage}, not IndexedDB, not
 * the URL.
 *
 * <p>The reason is sharper than "we should be careful with PII". The browser's persistent
 * storage is readable by any script that later runs on the same origin, and it survives
 * the tab closing. A document photo sitting in IndexedDB after the customer has finished is
 * a copy of their national ID that nobody asked them to keep, on a shared handset, where the
 * next person — or the next app with an XSS bug — can read it. The server holds the
 * encrypted, access-controlled, audited copy; the browser holds it for exactly as long as
 * the capture screen needs it.
 *
 * <p><strong>Why this is a SEPARATE store from the flow store.</strong> The flow store
 * holds the journey — the steps and the answers. The capture store holds a live image and
 * its quality assessment. Keeping them apart means clearing the capture (which must happen
 * the moment the image is uploaded) cannot accidentally wipe the customer's answers, and
 * clearing the flow cannot leave a document photo sitting in memory.
 */

/**
 * The quality assessment of a capture.
 *
 * <p><strong>WHY THE REASON IS A TYPE AND NOT A STRING.</strong> The reason is what the
 * customer is told to fix — "the photo is too dark", "the edge of the document is cut off"
 * — and a string field would let a typo through to a customer-facing message that says
 * nothing. The union is the seven reasons the capture module can report, and the i18n
 * mapping has to cover every one of them.
 *
 * <p>These are the SPECIFIC reasons, not one generic "bad image". The umbrella reason code
 * is the server's {@code DOCUMENT_QUALITY_FAILED}; these are its sub-reasons.
 */
export interface CaptureQuality {
  /** Whether the capture passed the quality gate. */
  passed: boolean;
  /** Why it failed, when it did. */
  reason?: QualityFailureReason;
  /** The variance-of-Laplacian, the blur metric. Higher is sharper. */
  sharpness?: number;
  /** The proportion of the document region that is blown out, the glare metric. */
  glareRatio?: number;
  /** The mean luminance of the document region, the exposure metric. */
  exposure?: number;
  /** The standard deviation of the luminance of the document region. */
  exposureSpread?: number;
  /** The standard deviation divided by the mean — the contrast metric. */
  contrastRatio?: number;
  /**
   * Whether the document's quadrilateral was found.
   *
   * <p><strong>AND WHY IT IS ALWAYS FALSE FOR A FACE.</strong> The field name is
   * document-shaped because it was written for a document, but its VALUE is correct for
   * every subject: a selfie has no document quadrilateral and never had one expected, so
   * the detector is not run for it and the honest answer is "no". The field is not renamed,
   * because the store's shape is the persisted contract of the flow.
   */
  documentDetected?: boolean;
  /**
   * Whether the image was rectified by the auto-crop.
   *
   * <p><strong>WHY THIS IS RECORDED.</strong> The crop falls back to the un-cropped image
   * when the detection fails, and a slightly crooked document beats a failed capture. But
   * the server should know the image was NOT rectified — a document that went through
   * un-flattened is a document the OCR will read less reliably, and that is worth knowing
   * when a verification comes back wrong.
   *
   * <p><strong>AND WHY IT IS ALWAYS FALSE FOR A FACE.</strong> A selfie is never rectified:
   * there is no quadrilateral to rectify, and the crop's output size is an identity card's
   * landscape aspect ratio, which would stretch the customer's face. So {@code false} is
   * the answer that says "this image was not flattened" — for a face, that is not a
   * fallback but the only correct outcome.
   */
  cropped?: boolean;
}

/**
 * The metadata about a capture.
 */
export interface CaptureMetadata {
  /** Which camera took it — {@code user} (front) or {@code environment} (back). */
  facingMode: string;
  /** When it was taken, as an ISO timestamp. */
  timestamp: string;
  /** The image's width in pixels. */
  width?: number;
  /** The image's height in pixels. */
  height?: number;
  /** The device the capture came from, for the audit trail. */
  device?: string;
}

/**
 * One side's capture.
 */
export interface SideCapture {
  /** The image, as a Blob. Never persisted. */
  image: Blob;
  /** The metadata about the image. */
  metadata: CaptureMetadata;
  /** The quality assessment of the image. */
  quality: CaptureQuality | null;
}

/**
 * The capture state.
 *
 * <p><strong>WHY THERE ARE TWO SETS OF SLOTS.</strong> A step that photographs ONE thing
 * — the document, the liveness frame — uses the single image at the top of this store,
 * and the single-image API is what every existing step was written against. A step that
 * photographs TWO things — the front and the back of the identity card — needs one slot
 * per side, and it needs them INDEPENDENTLY: a customer who accepts the front and then
 * rejects the back must not lose the front.
 *
 * <p>So the store has both: the single slots for the steps that photograph one thing, and
 * a map of side to capture for the steps that photograph more than one. The two never
 * overlap, and clearing one does not clear the other.
 */
interface CaptureStore {
  /** The current image, as a Blob. Never persisted. */
  image: Blob | null;
  /** The metadata about the current image. */
  metadata: CaptureMetadata | null;
  /** The quality assessment of the current image. */
  quality: CaptureQuality | null;

  /**
   * The captures of a multi-sided step, by side.
   *
   * <p>The key is the side — 'FRONT', 'BACK' — and the value is the image, its metadata
   * and its quality assessment.
   */
  sides: Record<string, SideCapture>;

  /** Records a new capture. Replaces any previous one. */
  setCapture: (image: Blob, metadata: CaptureMetadata, quality?: CaptureQuality) => void;
  /** Records the quality assessment for the current image. */
  setQuality: (quality: CaptureQuality) => void;
  /**
   * Clears the image.
   *
   * <p>This must be called once the image has been uploaded. The image is PII and the
   * upload is the moment the server takes responsibility for it.
   */
  clearCapture: () => void;

  /**
   * Records a capture for one side of a multi-sided step.
   *
   * <p>Replaces only THAT side's capture. The other side's photograph is untouched,
   * because the customer accepted it.
   */
  setSideCapture: (side: string, image: Blob, metadata: CaptureMetadata,
    quality?: CaptureQuality) => void;
  /**
   * Clears one side's capture.
   *
   * <p>Only that side. The other side's photograph survives a retake of this one — which
   * is the whole point of a retake.
   */
  clearSideCapture: (side: string) => void;
  /**
   * Clears every side's capture.
   */
  clearSideCaptures: () => void;
}

export const useCaptureStore = create<CaptureStore>((set) => ({
  image: null,
  metadata: null,
  quality: null,
  sides: {},

  setCapture: (image, metadata, quality) =>
    set({ image, metadata, quality: quality ?? null }),

  setQuality: (quality) => set((state) => ({ ...state, quality })),

  clearCapture: () => set({ image: null, metadata: null, quality: null }),

  setSideCapture: (side, image, metadata, quality) =>
    set((state) => ({
      sides: {
        ...state.sides,
        [side]: { image, metadata, quality: quality ?? null },
      },
    })),

  clearSideCapture: (side) =>
    set((state) => {
      const sides = { ...state.sides };
      delete sides[side];
      return { sides };
    }),

  clearSideCaptures: () => set({ sides: {} }),
}));
