import { useCallback, useEffect, useRef, useState } from 'react';

import { useTranslation } from '@/i18n';
import { useCaptureQuality } from '@/hooks/useCaptureQuality';
import { useStep } from '@/hooks/useStep';
import { useCaptureStore } from '@/stores/captureStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { qualityReasonMessage } from './qualityReasonMessage';

/**
 * The {@code NID_VERIFICATION} step — the customer photographs their national identity
 * card.
 *
 * <p><strong>WHY THIS IS ONE SCREEN AND NOT TWO, LIKE THE DOCUMENT STEP.</strong>
 * {@code ID_VERIFICATION} has a second half because the OCR reads FIELDS out of the
 * photo, and a customer must be shown those fields before the step is finished — a field
 * the OCR misread is a fact about the customer that the customer can correct. The NID
 * step reads nothing: the customer's photo IS the deliverable, and the server's result
 * is a verdict on the photo, not a set of fields for the customer to check. So there is
 * nothing to review, and a second screen would be a screen with nothing on it.
 *
 * <p><strong>WHY THE STEP IS PASSED FROM HERE.</strong> The capture half of
 * {@code ID_VERIFICATION} deliberately does NOT pass its step, because the review half
 * completes it. There is no second half here, so this screen's submission IS the
 * completion — and the journey does not move on until the server has said so.
 *
 * <p><strong>WHY THE PHOTO IS SENT AS METADATA AND NOT AS AN UPLOAD.</strong> There is no
 * multipart endpoint anywhere in the platform. The document step posts the capture's
 * metadata, and this step posts the same shape — which is why the payload is identical
 * and why the two steps agree about what a photo is.
 *
 * <p><strong>WHY THE DEV BYPASS IS A BUTTON AND NOT A SERVER FLAG.</strong> There is no
 * image to upload in a sandbox — there is no camera and no upload endpoint — so a
 * customer who cannot reach the camera has no way to finish the journey at all. The
 * bypass submits the same result the camera would have submitted, so the step's server
 * side is exercised exactly as it is in production. It is a client affordance: the
 * SERVER's gate is the authoritative one, and a client-side bypass cannot change what
 * the server accepts.
 */
export function NidVerificationStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t } = useTranslation();
  const { submit, isSubmitting, errorMessage } = useStep('NID_VERIFICATION');

  const metadata = useCaptureStore((state) => state.metadata);
  const clearCapture = useCaptureStore((state) => state.clearCapture);

  const {
    stream,
    isStarting,
    isAssessing,
    error: cameraError,
    assessment,
    capture,
    stop,
    setVideoElement,
  } = useCaptureQuality({ facingMode: 'environment' });

  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Whether the customer has taken the shot. The camera screen and the "photo taken"
  // screen are the two halves of this step, and this is the flag that says which one
  // the customer is looking at.
  const [hasShot, setHasShot] = useState(false);

  // The element is handed to the hook whenever it changes — on mount, and again when the
  // stream arrives, because the hook attaches the stream to the element it is given.
  useEffect(() => {
    setVideoElement(videoRef.current);
  }, [setVideoElement, stream]);

  /**
   * Takes the shot and stops the camera.
   *
   * <p><strong>WHY THE CAMERA STOPS AT THE SHOT.</strong> The customer is done with the
   * camera the moment the photo is taken. Leaving the stream running would keep the
   * camera light on through the rest of the screen.
   */
  const takeShot = useCallback(async () => {
    await capture();
    setHasShot(true);
    stop();
  }, [capture, stop]);

  /**
   * Throws the photo away so the customer can take another one.
   *
   * <p><strong>WHY THE CAPTURE IS CLEARED.</strong> The customer has rejected this
   * photo, so the image, its metadata and its assessment all belong to a photo they do
   * not want. Leaving the metadata in place would mean the next shot's metadata
   * described the previous one.
   */
  const retake = useCallback(() => {
    clearCapture();
    setHasShot(false);
  }, [clearCapture]);

  /**
   * Sends the photo's result and passes the step when the server accepts it.
   *
   * <p><strong>WHY THE STEP IS PASSED ONLY WHEN THE SERVER SAYS SO.</strong> The
   * customer pressing the button is not evidence that the step is done. The server
   * validates the result, and only a server that accepted it may move the journey on.
   */
  const submitNid = useCallback(async () => {
    const response = await submit({ captureMeta: metadata ?? null });

    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  }, [metadata, onPassed, submit]);

  /**
   * Sends a stand-in result without a camera.
   *
   * <p><strong>WHY THE BYPASS SUBMITS THE SAME SHAPE THE CAMERA DOES.</strong> A bypass
   * that sent a different payload would be a second definition of the step's result, and
   * the server would be storing one thing for the sandbox and another for production. So
   * the bypass carries the same {@code captureMeta} key, with the metadata the capture
   * would have produced.
   *
   * <p><strong>AND WHY THE BYPASS SAYS IT WAS A BYPASS.</strong> The customer
   * information step prefills the name, the parents and the date of birth from what the
   * identity check READ — and a bypass read nothing, because there was no card. So the
   * result carries the marker, and the customer information step leaves the fields
   * empty rather than filling them with values nobody read off anything.
   */
  const submitBypass = useCallback(async () => {
    const response = await submit({
      bypassed: true,
      captureMeta: metadata ?? {
        facingMode: 'environment',
        timestamp: new Date().toISOString(),
        device: 'dev-bypass',
      },
    });

    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  }, [metadata, onPassed, submit]);

  const qualityReason = qualityReasonMessage(assessment?.reason, t);
  const failed = assessment !== null && !assessment.passed;

  // The photo is taken; the customer now sends it. The camera is gone by this point, so
  // this screen has no stream to show.
  if (hasShot) {
    return (
      <StepShell
        stepType="NID_VERIFICATION"
        index={index}
        total={total}
        error={errorMessage ?? null}
        canGoBack={onBack !== undefined}
        onBack={onBack}
        onCancel={onCancel}
        submitLabel={t('flow.nid.usePhoto')}
        busy={isSubmitting}
        onSubmit={() => void submitNid()}
        footer={
          <button type="button" className="step__link" onClick={retake}>
            {t('flow.nid.retake')}
          </button>
        }
      >
        <p className="text-ink-700">{t('flow.nid.photoTaken')}</p>

        {/*
          THE QUALITY VERDICT COMES WITH THE PHOTO.

          The message is on this screen as well as on the camera screen, and it has to
          be. The camera screen's message tells the customer what is wrong while they
          are still holding the card; this one tells them what is wrong with the photo
          they are about to send.
        */}
        {failed ? (
          <p className="field__note" role="status">
            {qualityReason ?? t('flow.nid.qualityFailed')}
          </p>
        ) : null}
      </StepShell>
    );
  }

  return (
    <StepShell
      stepType="NID_VERIFICATION"
      index={index}
      total={total}
      error={cameraError !== null ? t('flow.camera.unavailable') : null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.nid.takePhoto')}
      busy={isAssessing}
      disabled={stream === null}
      onSubmit={() => void takeShot()}
      footer={
        /*
          THE DEV BYPASS.

          A customer with no camera has no way to finish the journey, and a journey
          that cannot be finished is a journey that cannot be tested. So the button is
          here, and it sends the same result the camera sends.
        */
        <button
          type="button"
          className="step__link"
          onClick={() => void submitBypass()}
          disabled={isSubmitting}
        >
          {t('flow.nid.devBypass')}
        </button>
      }
    >
      <p className="text-lg font-semibold text-ink-900">{t('flow.nid.uploadTitle')}</p>
      <p className="text-ink-700">{t('flow.nid.uploadDescription')}</p>

      <div className="camera">
        <video
          className="camera__video"
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label={t('flow.nid.cameraLabel')}
        />
        {isStarting ? (
          <p className="camera__status" role="status">
            {t('flow.camera.starting')}
          </p>
        ) : null}
        <div className="camera__overlay">
          <p className="camera__guide">{t('flow.nid.frameGuide')}</p>
        </div>
      </div>

      {/*
        The quality verdict is shown as soon as there is one, and the failure names the
        specific thing to fix. A customer who is told "the photo quality is not good
        enough" cannot act on it; one who is told "the photo is too dark — take it
        somewhere with more light" can.
      */}
      {failed ? (
        <p className="field__note" role="status">
          {qualityReason ?? t('flow.nid.qualityFailed')}
        </p>
      ) : null}
    </StepShell>
  );
}
