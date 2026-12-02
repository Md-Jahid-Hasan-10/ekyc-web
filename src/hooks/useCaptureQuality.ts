import { useCallback, useEffect, useRef, useState } from 'react';

import { evaluateCapture, toStoreQuality } from '@/capture/captureOutcome';
import { type RgbaImage } from '@/capture/image';
import { type QualityAssessment } from '@/capture/quality';
import {
  QUALITY_THRESHOLDS,
  type CaptureQualityThresholds,
} from '@/capture/qualityThresholds';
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
}

/**
 * Owns the camera and the capture-quality assessment.
 */
export function useCaptureQuality(
  options: UseCaptureQualityOptions = {},
): UseCaptureQualityResult {
  const { facingMode = 'environment', thresholds = QUALITY_THRESHOLDS } = options;

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [assessment, setAssessment] = useState<QualityAssessment | null>(null);
  const [isAssessing, setIsAssessing] = useState(false);

  /** The video element the frames are grabbed from. */
  const videoRef = useRef<HTMLVideoElement | null>(null);
  /** The stream, in a ref, so the cleanup can stop it without re-running. */
  const streamRef = useRef<MediaStream | null>(null);
  /** The canvas the frames are drawn into. Reused — a canvas per frame would churn. */
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const setCapture = useCaptureStore((state) => state.setCapture);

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

  // The camera is started once, when the hook mounts, and stopped when it unmounts.
  useEffect(() => {
    let cancelled = false;

    const start = async () => {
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

        // The effect was cleaned up while the permission prompt was open. The stream
        // still has to be stopped, or the camera light stays on with nothing using it.
        if (cancelled) {
          for (const track of acquired.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = acquired;
        setStream(acquired);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause : new Error(String(cause)));
        }
      } finally {
        if (!cancelled) {
          setIsStarting(false);
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      const current = streamRef.current;
      if (current !== null) {
        for (const track of current.getTracks()) {
          track.stop();
        }
      }
      streamRef.current = null;
    };
  }, [facingMode]);

  /**
   * Attaches the stream to the video element.
   *
   * <p>The element is a REF rather than something the caller renders, because the hook
   * needs the element itself to grab frames from. The caller renders the element and
   * passes it in through {@link setVideoElement}.
   */
  const setVideoElement = useCallback((element: HTMLVideoElement | null) => {
    videoRef.current = element;
    const current = streamRef.current;
    if (element !== null && current !== null) {
      element.srcObject = current;
    }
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
      const result = evaluateCapture(frame, thresholds).assessment;
      setAssessment(result);
      return result;
    },
    [thresholds],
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

    const outcome = evaluateCapture(frame, thresholds);
    setAssessment(outcome.assessment);

    const blob = await rgbaToBlob(outcome.image);

    setCapture(
      blob,
      {
        facingMode,
        timestamp: new Date().toISOString(),
        width: outcome.image.width,
        height: outcome.image.height,
        device: navigator.userAgent,
      },
      toStoreQuality(outcome.assessment, outcome.cropped),
    );
  }, [facingMode, grabFrame, setCapture, thresholds]);

  return {
    stream,
    isStarting,
    error,
    assessment,
    isAssessing,
    assessFrame,
    capture,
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
