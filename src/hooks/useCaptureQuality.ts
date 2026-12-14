import { useCallback, useEffect, useRef, useState } from 'react';

import { evaluateCapture, toStoreQuality } from '@/capture/captureOutcome';
import { type RgbaImage } from '@/capture/image';
import { type QualityAssessment } from '@/capture/quality';
import {
  QUALITY_THRESHOLDS,
  type CaptureQualityThresholds,
} from '@/capture/qualityThresholds';
import type { CaptureSubject } from '@/capture/subject';
import { useCaptureStore } from '@/stores/captureStore';

/**
 * The capture-quality hook.
 *
 * <p><strong>What it owns.</strong> The camera stream, the frame-grabbing, and the
 * assessment. It hands the caller a stream to show, a way to assess the frame that is
 * currently on screen, and a way to take the shot.
 *
 * <p><strong>WHY THE BROWSER CHECKS THE QUALITY AT ALL.</strong> It is a UX affordance,
 * not the control. It tells the customer "the photo is too dark" before they upload it,
 * and saves them a round trip to the server. The SERVER's gate (task 8.13) is the
 * authoritative one, because a client can bypass the browser's check entirely — nothing
 * in the customer's control decides whether their upload is accepted. The two have to
 * agree on the thresholds, which is what the shared threshold file is for.
 *
 * <p><strong>WHY THE DECISION LOGIC IS NOT IN THIS FILE.</strong> The camera cannot be
 * tested in jsdom, so the logic that decides what a capture IS lives in
 * {@code captureOutcome.evaluateCapture} — a pure function over pixels — and this file is
 * the wrapper that feeds it frames and shows the result. See {@code captureOutcome}.
 *
 * <p><strong>WHY THE IMAGE IS NEVER PERSISTED.</strong> A captured identity document is
 * the customer's PII. It lives in the capture store's memory and nowhere else — not
 * {@code localStorage}, not IndexedDB, not the URL. See {@code captureStore}.
 *
 * <p><strong>WHY THE STREAM IS STOPPED ON UNMOUNT.</strong> The camera light stays on
 * until every track is stopped, and a customer who navigates away from the capture
 * screen with the stream still running leaves their camera recording into a component
 * that is no longer on screen. The cleanup stops every track.
 */

/**
 * The result of the hook.
 */
export interface UseCaptureQualityResult {
  /** The stream to show in a {@code <video>} element, or null before it starts. */
  stream: MediaStream | null;
  /** Whether the camera is starting or running. */
  isStarting: boolean;
  /** The error from starting the camera, if it failed. */
  error: Error | null;
  /** The quality assessment of the last frame assessed. */
  assessment: QualityAssessment | null;
  /** Whether an assessment is in flight. */
  isAssessing: boolean;
  /**
   * Whether the video element is showing a frame that can be captured.
   *
   * <p><strong>WHY THIS IS NOT THE SAME AS {@code stream !== null}.</strong> The stream
   * being open only means the browser gave us a camera. The element needs a moment
   * AFTER the stream is attached to it before it has any pixels: its
   * {@code videoWidth} is zero until then, and a capture taken in that window grabs
   * nothing at all.
   *
   * <p>That window is invisible in a step that renders one video element, because the
   * element and the stream arrive together. It is NOT invisible in a step that swaps
   * its element — the identity-card step replaces the element when the customer
   * switches sides — and there the customer can press the shutter in the gap and watch
   * the photograph silently not be taken.
   *
   * <p>So the shutter is gated on this, and not on the stream.
   */
  hasFrame: boolean;
  /**
   * Assesses the frame that is currently on screen.
   *
   * <p>This is the LIVE check — the customer sees the verdict before they press the
   * button, so they can fix the problem while they still have the document in their
   * hand. Pressing the button afterwards is not a surprise.
   */
  assessFrame: () => Promise<QualityAssessment | null>;
  /**
   * Takes the shot.
   *
   * <p>Assesses the frame, applies the auto-crop, and records the image and its
   * assessment in the capture store. A capture that FAILS the quality gate is still
   * recorded — the customer is told what is wrong and can retake — but the assessment
   * is what the capture step reads to decide whether to accept it.
   */
  capture: () => Promise<void>;
  /**
   * Starts the camera, if it is not already running.
   *
   * <p><strong>WHY A STEP NEEDS TO ASK FOR THE CAMERA AGAIN.</strong> The camera is
   * stopped when the shot is taken — the customer is done with it, and leaving the
   * stream running keeps the camera light on through the next screen. But a RETAKE puts
   * the customer back in front of the camera, and nothing restarts it: the camera
   * starts once, when the hook mounts. So a step that offers a retake has to ask for
   * the camera again, or the customer gets a screen with a disabled button and no way
   * forward.
   */
  start: () => Promise<void>;
  /** Stops the camera. */
  stop: () => void;
  /**
   * Attaches the video element the frames are grabbed from.
   *
   * <p><strong>WHY THE CALLER PASSES THE ELEMENT IN.</strong> The hook needs the element
   * itself — it draws from it — so it cannot create one. But the hook also renders
   * nothing, so it cannot own one either. The caller renders the {@code <video>} and hands
   * the ref here, and the hook attaches the stream to it.
   */
  setVideoElement: (element: HTMLVideoElement | null) => void;
}

/**
 * The options for the hook.
 */
export interface UseCaptureQualityOptions {
  /**
   * Which camera to open — {@code user} (front) or {@code environment} (back).
   *
   * <p>The back camera is the default: an identity document is held in front of the
   * customer, and the front camera points at them.
   */
  facingMode?: 'user' | 'environment';
  /** The thresholds to assess against. Defaults to the shared ones. */
  thresholds?: CaptureQualityThresholds;
  /**
   * Which slot the capture is recorded in.
   *
   * <p><strong>WHY A STEP THAT PHOTOGRAPHS TWO THINGS CANNOT USE THIS HOOK TWICE.</strong>
   * The hook opens the camera ON MOUNT. Two instances of it would open two camera
   * streams at once — and a browser grants one stream per camera, so the second call
   * either fails or replaces the first, and the customer is left looking at a camera that
   * is showing the wrong side of their card.
   *
   * <p>So the step opens ONE camera and takes both sides with it, and the side it is
   * capturing into is named here. When this is absent the capture goes into the store's
   * single image slot, which is what every one-sided step wants.
   */
  side?: string;
  /**
   * What this capture is a photograph OF — a document or a face.
   *
   * <p><strong>WHY IT IS NOT DERIVED FROM {@code facingMode}.</strong> The obvious shortcut is
   * to read it off the camera: the front camera photographs a face, the back camera a
   * document. That inference is wrong twice over. The liveness step also uses the front
   * camera, so {@code 'user'} does not mean "document" is already false — and a selfie taken
   * with the back camera would be classified as a document and would get the document's
   * framing check and its landscape crop back.
   *
   * <p>The step knows what it is photographing, so the step says so.
   *
   * <p><strong>WHY IT MATTERS.</strong> A document is judged on whether it is fully inside the
   * frame and is then rectified to a square-on card for the OCR. A face is neither: a face is
   * not a quadrilateral, so the framing check reports it as a cut-off document, and the
   * card-shaped crop stretches the customer's photograph.
   */
  subject?: CaptureSubject;
}

/**
 * Attaches a stream to a video element, and asks the element to play.
 *
 * <p><strong>WHY THE ELEMENT IS PLAYED AND NOT LEFT TO {@code autoPlay}.</strong> The
 * {@code autoPlay} attribute only covers an element that is loading. A
 * {@code srcObject} assigned to an element that is already on screen is not a load, so
 * the element stays paused — and a paused element has no {@code videoWidth}, so the
 * capture grabs nothing at all. A step that renders its video element more than once
 * (the identity-card step swaps between the camera screen and the two-sided screen)
 * therefore ends up with a camera that shows nothing and records nothing: the customer
 * photographs their identity card and the photograph does not stay.
 *
 * <p><strong>AND WHY THE FAILURE IS SWALLOWED.</strong> A browser may refuse to play
 * until the customer has interacted with the page, and a test environment may not
 * implement playback at all. Neither is an error the customer can do anything about,
 * and neither is worth crashing the step over — the capture's own guard turns a
 * zero-width element into "nothing to grab".
 *
 * @param element the video element
 * @param stream the stream to show in it
 */
function attachStream(element: HTMLVideoElement, stream: MediaStream): void {
  element.srcObject = stream;

  try {
    const played = element.play() as Promise<void> | undefined;
    if (played !== undefined && typeof played.catch === 'function') {
      void played.catch(() => {
        // A browser that will not play yet is not an error.
      });
    }
  } catch {
    // Some environments have no playback at all. The element still has the stream,
    // and the capture's own guard handles an element with no dimensions.
  }
}

/**
 * Owns the camera and the capture-quality assessment.
 */
export function useCaptureQuality(
  options: UseCaptureQualityOptions = {},
): UseCaptureQualityResult {
  const {
    facingMode = 'environment',
    thresholds = QUALITY_THRESHOLDS,
    side,
    subject = 'DOCUMENT',
  } = options;

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [assessment, setAssessment] = useState<QualityAssessment | null>(null);
  const [isAssessing, setIsAssessing] = useState(false);
  /**
   * Whether the video element has a frame yet.
   *
   * <p><strong>WHY IT IS A PIECE OF STATE AND NOT A READ OF THE ELEMENT.</strong> The
   * element's {@code videoWidth} changes with no React event to announce it, so a
   * component that only re-renders when its state changes would never learn that the
   * frame arrived — and the shutter would stay disabled for ever.
   */
  const [hasFrame, setHasFrame] = useState(false);

  /** The video element the frames are grabbed from. */
  const videoRef = useRef<HTMLVideoElement | null>(null);
  /** The stream, in a ref, so the cleanup can stop it without re-running. */
  const streamRef = useRef<MediaStream | null>(null);
  /** The canvas the frames are drawn into. Reused — a canvas per frame would churn. */
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  /** Undoes the frame listeners on the current video element. */
  const frameListenerCleanupRef = useRef<(() => void) | null>(null);

  const setCapture = useCaptureStore((state) => state.setCapture);
  const setSideCapture = useCaptureStore((state) => state.setSideCapture);

  /**
   * Stops every track of the stream.
   *
   * <p>Stopping the tracks is what turns the camera light off. Dropping the reference
   * to the stream does not.
   */
  const stop = useCallback(() => {
    const current = streamRef.current;
    if (current !== null) {
      for (const track of current.getTracks()) {
        track.stop();
      }
    }
    streamRef.current = null;
    setStream(null);
  }, []);

  /**
   * Opens the camera and remembers the stream.
   *
   * <p><strong>WHY IT IS A CALLBACK AND NOT ONLY AN EFFECT.</strong> The camera has to
   * be opened twice in a step that offers a retake: once when the step mounts, and
   * again when the customer asks for another photograph. An effect that runs on mount
   * only would leave the customer with a dead camera after the first shot.
   *
   * @param cancelled tells the callback the caller has gone away, so a stream that
   *        arrives late is stopped rather than left running with nothing using it
   */
  const startCamera = useCallback(
    async (isCancelled: () => boolean): Promise<void> => {
      setIsStarting(true);
      setError(null);

      try {
        if (typeof navigator === 'undefined' || navigator.mediaDevices === undefined) {
          throw new Error('this browser has no camera access');
        }

        const acquired = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });

        // The caller went away while the permission prompt was open. The stream still
        // has to be stopped, or the camera light stays on with nothing using it.
        if (isCancelled()) {
          for (const track of acquired.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = acquired;
        setStream(acquired);

        // THE STREAM ARRIVES AFTER THE ELEMENT, USUALLY.
        //
        // The element is on screen from the first render, and the camera is granted
        // later. So by the time the stream exists there is very often an element
        // waiting for it — and a hook that only attached the stream in
        // `setVideoElement` would leave that element without a source, showing a
        // black rectangle for ever.
        const element = videoRef.current;
        if (element !== null) {
          attachStream(element, acquired);
        }
      } catch (cause) {
        if (!isCancelled()) {
          setError(cause instanceof Error ? cause : new Error(String(cause)));
        }
      } finally {
        if (!isCancelled()) {
          setIsStarting(false);
        }
      }
    },
    [facingMode],
  );

  /**
   * Starts the camera, if it is not already running.
   *
   * <p><strong>WHY IT DOES NOT START A SECOND CAMERA.</strong> A step that calls this
   * while the camera is already running would ask the browser for a second stream, and
   * a browser grants one stream per camera — so the second call either fails or
   * replaces the first, and the customer ends up photographing the wrong thing.
   */
  const start = useCallback(async (): Promise<void> => {
    if (streamRef.current !== null) {
      return;
    }
    await startCamera(() => false);
  }, [startCamera]);

  // The camera is started once, when the hook mounts, and stopped when it unmounts.
  useEffect(() => {
    let cancelled = false;

    void startCamera(() => cancelled);

    return () => {
      cancelled = true;
      const current = streamRef.current;
      if (current !== null) {
        for (const track of current.getTracks()) {
          track.stop();
        }
      }
      streamRef.current = null;

      // THE LISTENERS GO WITH THE HOOK. A listener left on an element the hook no
      // longer draws from is a listener that can still change state.
      if (frameListenerCleanupRef.current !== null) {
        frameListenerCleanupRef.current();
        frameListenerCleanupRef.current = null;
      }
    };
  }, [startCamera]);

  /**
   * Attaches the stream to the video element.
   *
   * <p>The element is a REF rather than something the caller renders, because the hook
   * needs the element itself to grab frames from. The caller renders the element and
   * passes it in through {@link setVideoElement}.
   *
   * <p><strong>AND WHY THE ELEMENT IS PLAYED EXPLICITLY.</strong> The {@code autoPlay}
   * attribute only covers the FIRST element: a browser honours it when an element loads,
   * and a {@code srcObject} assigned afterwards is not a load, so the element stays
   * paused. A step that renders its video element more than once — the identity-card
   * step swaps between the camera screen and the two-sided screen — therefore ends up
   * with a paused element whose {@code videoWidth} is zero. The capture then grabs NO
   * frame at all, and the customer photographs their identity card and NOTHING is
   * recorded: the photograph silently does not stay.
   *
   * <p>So the element is played here, and a failed play is ignored — a browser that
   * refuses to play (no user gesture yet) simply stays paused, which the capture's
   * own guard already handles.
   */
  const setVideoElement = useCallback((element: HTMLVideoElement | null) => {
    // THE OLD ELEMENT'S LISTENERS GO FIRST.
    //
    // An element that is no longer on the screen must not be able to change this
    // hook's state — and a listener that outlives its element is a leak that grows
    // with every side the customer photographs.
    if (frameListenerCleanupRef.current !== null) {
      frameListenerCleanupRef.current();
      frameListenerCleanupRef.current = null;
    }

    videoRef.current = element;

    // A NEW ELEMENT HAS NO FRAME YET.
    //
    // The old element's frame is not the new element's frame, and the shutter must not
    // be offered until the new one has pixels — otherwise the customer photographs
    // the back of their card into a void and nothing is recorded.
    setHasFrame(false);

    if (element === null) {
      return;
    }

    /*
      THE FRAME ARRIVES WITHOUT ANNOUNCING ITSELF.

      There is no event for "the video has its first frame" that a React component can
      subscribe to, but `loadedmetadata` is the event the browser fires once the
      element knows its dimensions — and the dimensions are exactly what the capture
      needs. So the hook listens for it.

      <p><strong>AND WHY THE LISTENER IS ALSO CHECKED IMMEDIATELY.</strong> An element
      that was already showing a frame when it was handed over — the same element,
      re-attached — will not fire `loadedmetadata` again, so the check has to happen
      either way.
    */
    const noteFrame = () => {
      if (videoRef.current === element && element.videoWidth > 0) {
        setHasFrame(true);
      }
    };

    element.addEventListener('loadedmetadata', noteFrame);
    element.addEventListener('canplay', noteFrame);
    element.addEventListener('resize', noteFrame);

    frameListenerCleanupRef.current = () => {
      element.removeEventListener('loadedmetadata', noteFrame);
      element.removeEventListener('canplay', noteFrame);
      element.removeEventListener('resize', noteFrame);
    };

    // THE STREAM IS ATTACHED HERE, AND TOO LATE IS HANDLED.
    //
    // The element and the stream arrive independently: the element is on screen
    // immediately, and the stream arrives when the camera is granted. So the element
    // may well be handed over BEFORE there is a stream to attach to it — and a hook
    // that returned early there would leave the element without a source for ever.
    const current = streamRef.current;
    if (current !== null) {
      attachStream(element, current);
    }

    noteFrame();
  }, []);

  /**
   * Grabs the current frame from the video element.
   *
   * @returns the frame as RGBA, or null when there is nothing to grab
   */
  const grabFrame = useCallback((): RgbaImage | null => {
    const video = videoRef.current;
    if (video === null || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const canvas = canvasRef.current ?? document.createElement('canvas');
    canvasRef.current = canvas;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (context === null) {
      return null;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    return { width: pixels.width, height: pixels.height, data: pixels.data };
  }, []);

  /**
   * Assesses a frame, and remembers the verdict.
   *
   * @param frame the frame, in RGBA
   * @returns the assessment
   */
  const assess = useCallback(
    (frame: RgbaImage): QualityAssessment => {
      const result = evaluateCapture(frame, thresholds, subject).assessment;
      setAssessment(result);
      return result;
    },
    [subject, thresholds],
  );

  const assessFrame = useCallback(async (): Promise<QualityAssessment | null> => {
    setIsAssessing(true);
    try {
      const frame = grabFrame();
      if (frame === null) {
        return null;
      }
      return assess(frame);
    } finally {
      setIsAssessing(false);
    }
  }, [assess, grabFrame]);

  const capture = useCallback(async (): Promise<void> => {
    const frame = grabFrame();
    if (frame === null) {
      return;
    }

    const outcome = evaluateCapture(frame, thresholds, subject);
    setAssessment(outcome.assessment);

    const blob = await rgbaToBlob(outcome.image);

    const metadata = {
      facingMode,
      timestamp: new Date().toISOString(),
      width: outcome.image.width,
      height: outcome.image.height,
      device: navigator.userAgent,
    };
    const quality = toStoreQuality(outcome.assessment, outcome.cropped);

    if (side !== undefined) {
      // A NAMED SIDE GOES INTO ITS OWN SLOT.
      //
      // The step that photographs the front and the back of a card keeps the two apart,
      // so a retake of the back does not throw the accepted front away.
      setSideCapture(side, blob, metadata, quality);
      return;
    }

    setCapture(blob, metadata, quality);
  }, [facingMode, grabFrame, setCapture, setSideCapture, side, subject, thresholds]);

  return {
    stream,
    isStarting,
    error,
    assessment,
    isAssessing,
    hasFrame,
    assessFrame,
    capture,
    start,
    stop,
    setVideoElement,
  };
}

/**
 * Encodes an RGBA image as a PNG blob.
 *
 * <p><strong>WHY PNG AND NOT JPEG.</strong> An identity document is text and fine detail,
 * and JPEG's lossy compression smears exactly that. The document is uploaded once and read
 * by an OCR, so the bytes are worth spending. The cost is a larger upload, which is the
 * right trade for a document that has to be read correctly.
 *
 * @param image the image
 * @returns the blob
 */
async function rgbaToBlob(image: RgbaImage): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;

  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('could not get a 2D context to encode the capture');
  }

  const pixels = context.createImageData(image.width, image.height);
  pixels.data.set(image.data);

  context.putImageData(pixels, 0, 0);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error('the capture could not be encoded'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}
