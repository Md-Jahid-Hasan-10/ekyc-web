import { useCallback, useEffect, useRef } from 'react';

import { useTranslation } from '@/i18n';
import { useCaptureQuality } from '@/hooks/useCaptureQuality';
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
 */
export function DocumentCaptureStep({
  index,
  total,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t } = useTranslation();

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
    stop();
  }, [capture, stop]);

  const qualityReason = qualityReasonMessage(assessment?.reason, t);
  const failed = assessment !== null && !assessment.passed;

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
      disabled={stream === null}
      onSubmit={() => void takeShot()}
    >
      <p>{t('flow.document.uploadTitle')}</p>
      <p>{t('flow.document.uploadDescription')}</p>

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
