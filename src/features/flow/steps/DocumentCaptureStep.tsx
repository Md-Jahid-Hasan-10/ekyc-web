import { useCallback, useEffect, useRef, useState } from 'react';

import { useTranslation } from '@/i18n';
import { useCaptureQuality } from '@/hooks/useCaptureQuality';
import { useStep } from '@/hooks/useStep';
import { useCaptureStore } from '@/stores/captureStore';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { qualityReasonMessage } from './qualityReasonMessage';

/**
 * The document CAPTURE step — the camera, the quality gate, and the shot.
 *
 * <p><strong>WHY THIS STEP EXISTS ALONGSIDE THE DOCUMENT REVIEW STEP.</strong> Task 8.17
 * names a {@code DocumentCaptureStep} — "ID capture, upload, OCR, and the field review" —
 * and task 8.18 names the field review as its own piece of work. The review is the
 * customer checking what the OCR read; the capture is the customer photographing their
 * document. They are separate screens with separate jobs, and a customer must never be
 * asked to correct a field before they have a photo.
 *
 * <p>The parent — {@code DocumentStep} — decides which of the two is shown, by asking
 * whether the capture store holds an image. So this component is only ever rendered when
 * there is NO image, and its job ends the moment the shot is taken.
 *
 * <p><strong>WHY THE CAMERA IS OWNED HERE AND NOT BY THE REVIEW STEP.</strong> The camera
 * is the thing that has to be cleaned up — the stream stopped, the light turned off. The
 * customer leaves this screen the moment the shot is taken, so the stream must die with
 * this screen. A camera owned by the review screen would stay open on a screen the
 * customer has finished with.
 *
 * <p><strong>WHY THE QUALITY GATE IS SHOWN BUT NOT ENFORCED HERE.</strong> Task 8.13 is
 * the authoritative gate, and the server re-checks everything. The browser's check is a UX
 * affordance: it tells the customer "the photo is too dark" before they spend an upload
 * on it. So a failing capture is SHOWN, with the specific reason and what to do about it,
 * and the customer may take it anyway — the server has the final word.
 *
 * <p><strong>WHY THE SHOT IS SUBMITTED FROM HERE, AND NOT FROM THE REVIEW SCREEN.</strong>
 * The review screen (task 8.18) shows the fields the OCR read, and it can only show
 * fields it HAS. The fields arrive in the server's response to the document submission —
 * so the submission has to happen before the review screen can be anything but an empty
 * form. The customer takes the photo here, submits it here, and the review screen opens
 * with the fields already in it. This is the same shape as {@code FaceMatchStep}: take the
 * shot, submit it, and the verdict arrives with the submission.
 *
 * <p><strong>WHY THE SUBMIT IS A SEPARATE PRESS FROM THE SHUTTER.</strong> Taking a photo
 * and sending a customer's identity document to the server are different acts, and a
 * customer who is surprised by an upload is a customer who is anxious. So the shot is
 * taken first, and the customer is shown that it worked, and THEN the send happens.
 */
export function DocumentCaptureStep({
  index,
  total,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t } = useTranslation();
  const { submit, isSubmitting, errorMessage } = useStep('ID_VERIFICATION');

  const metadata = useCaptureStore((state) => state.metadata);
  const clearCapture = useCaptureStore((state) => state.clearCapture);
  const setOcrFields = useFlowStore((state) => state.setOcrFields);
  const markDocumentSubmitted = useFlowStore((state) => state.markDocumentSubmitted);

  const {
    stream,
    isStarting,
    isAssessing,
    error: cameraError,
    assessment,
    capture,
    start,
    stop,
    setVideoElement,
    hasFrame,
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
   * camera light on through the review screen — which is the difference between a
   * customer who felt in control and one who felt watched.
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
   * photo, so the image, its metadata and its assessment all belong to a photo they
   * do not want. Leaving the image in place would mean the next shot's metadata
   * described the previous one.
   *
   * <p><strong>WHY THE CAMERA IS ASKED FOR AGAIN.</strong> The camera was stopped when
   * the shot was taken, and the hook opens it only when it mounts — so a retake that did
   * not ask for the camera would leave the customer on a screen with a permanently
   * disabled shutter button, unable to finish the step at all.
   */
  const retake = useCallback(() => {
    clearCapture();
    setHasShot(false);
    void start();
  }, [clearCapture, start]);

  /**
   * Sends the document to the server and takes the fields it read.
   *
   * <p><strong>WHY THE FIELDS ARE PUT IN THE STORE HERE.</strong> The server's response
   * carries the fields it extracted. The review screen reads them from the flow store,
   * so they are written there as soon as the response arrives. Writing them here rather
   * than in the review screen is what makes the review screen able to be re-entered: a
   * customer who goes back to the capture screen and returns still sees the fields.
   *
   * <p><strong>WHY THE STEP IS NOT PASSED HERE.</strong> The step is not finished when the
   * document has been read — it is finished when the customer has been given the chance
   * to correct what was read. Advancing the journey from this screen would take the
   * customer past the review without ever showing it to them, and the review is the
   * whole point of task 8.18: the customer sees the extracted fields and corrects the
   * ones that are wrong. So the step is completed by the REVIEW screen's submission,
   * which carries the corrections.
   */
  const submitDocument = useCallback(async () => {
    const response = await submit({ captureMeta: metadata ?? null });

    // The document has been sent, whatever came back. The flag is set even when the
    // server read NO fields, because "we could not read this document" is only a thing
    // that can be said about a document the server has actually seen.
    if (response !== null) {
      markDocumentSubmitted();
    }

    if (response !== null && response.ocrFields !== undefined) {
      setOcrFields(
        response.ocrFields.map((field) => ({
          field: field.field,
          ocrValue: field.value,
          correctedValue: null,
          confidence: field.confidence,
          critical: field.critical,
        })),
      );
    }
  }, [markDocumentSubmitted, metadata, setOcrFields, submit]);

  const qualityReason = qualityReasonMessage(assessment?.reason, t);
  const failed = assessment !== null && !assessment.passed;

  // The photo is taken; the customer now sends it. The camera is gone by this point, so
  // this screen has no stream to show.
  if (hasShot) {
    return (
      <StepShell
        stepType="ID_VERIFICATION"
        index={index}
        total={total}
        error={errorMessage ?? null}
        canGoBack={onBack !== undefined}
        onBack={onBack}
        onCancel={onCancel}
        submitLabel={t('flow.document.usePhoto')}
        busy={isSubmitting}
        onSubmit={() => void submitDocument()}
        footer={
          <button type="button" className="step__link" onClick={retake}>
            {t('flow.document.retake')}
          </button>
        }
      >
        <p className="text-ink-700">{t('flow.document.photoTaken')}</p>

        {/*
          THE QUALITY VERDICT COMES WITH THE PHOTO.

          The message is on this screen as well as on the camera screen, and it has to
          be. The camera screen's message tells the customer what is wrong while they
          are still holding the document; this one tells them what is wrong with the
          photo they are about to send. A customer who is told "the photo is too dark"
          and then finds no warning anywhere can still send the dark photo, and the
          server will reject it — which is a worse outcome than the browser's warning
          existing in the first place.
        */}
        {failed ? (
          <p className="field__note" role="status">
            {qualityReason ?? t('flow.document.qualityFailed')}
          </p>
        ) : null}
      </StepShell>
    );
  }

  return (
    <StepShell
      stepType="ID_VERIFICATION"
      index={index}
      total={total}
      error={cameraError !== null ? t('flow.camera.unavailable') : null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.document.takePhoto')}
      busy={isAssessing}
      disabled={!hasFrame}
      onSubmit={() => void takeShot()}
    >
      <p className="text-lg font-semibold text-ink-900">{t('flow.document.uploadTitle')}</p>
      <p className="text-ink-700">{t('flow.document.uploadDescription')}</p>

      <div className="camera">
        <video
          className="camera__video"
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label={t('flow.document.cameraLabel')}
        />
        {isStarting ? (
          <p className="camera__status" role="status">
            {t('flow.camera.starting')}
          </p>
        ) : null}
        <div className="camera__overlay">
          <p className="camera__guide">{t('flow.document.frameGuide')}</p>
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
          {qualityReason ?? t('flow.document.qualityFailed')}
        </p>
      ) : null}
    </StepShell>
  );
}
