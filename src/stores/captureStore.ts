import { create } from 'zustand';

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
 * <p>This mirrors the server's quality result (task 8.13) and the in-browser metrics from
 * task 8.16's {@code useCaptureQuality}.
 */
export interface CaptureQuality {
  /** Whether the capture passed the quality gate. */
  passed: boolean;
  /** Why it failed, when it did. e.g. {@code BLURRY}, {@code GLARE}, {@code POOR_EXPOSURE}. */
  reason?: string;
  /** The variance-of-Laplacian, the blur metric. Higher is sharper. */
  sharpness?: number;
  /** The proportion of the frame that is blown out. */
  glareRatio?: number;
  /** The mean luminance, the exposure metric. */
  exposure?: number;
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
 * The capture state.
 */
interface CaptureStore {
  /** The current image, as a Blob. Never persisted. */
  image: Blob | null;
  /** The metadata about the current image. */
  metadata: CaptureMetadata | null;
  /** The quality assessment of the current image. */
  quality: CaptureQuality | null;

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
}

export const useCaptureStore = create<CaptureStore>((set) => ({
  image: null,
  metadata: null,
  quality: null,

  setCapture: (image, metadata, quality) =>
    set({ image, metadata, quality: quality ?? null }),

  setQuality: (quality) => set((state) => ({ ...state, quality })),

  clearCapture: () => set({ image: null, metadata: null, quality: null }),
}));
