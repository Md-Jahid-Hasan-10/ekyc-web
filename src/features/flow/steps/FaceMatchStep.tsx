import { useCallback, useEffect, useRef, useState } from 'react';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useCaptureQuality } from '@/hooks/useCaptureQuality';
import { useCaptureStore } from '@/stores/captureStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';

/**
 * The {@code FACE_MATCH} step.
 *
 * <p><strong>Why the client posts a capture id and not an image.</strong> The live frame
 * is captured, uploaded once, and referred to by id from here on. Posting the image
 * again would send the customer's biometric data across the wire twice for no reason.
 *
 * <p><strong>WHY THE SELFIE IS CAPTURED BY THE CAMERA AND NOT TYPED IN.</strong> The
 * previous version of this step rendered two text boxes — {@code captureId} and
 * {@code livenessId} — and asked the customer to type them in. That is not a capture UI
 * at all: a customer cannot be expected to know an identifier the platform minted, and a
 * customer who types ANYTHING into that box passes a face-match check that never
 * happened. The step now opens the front camera and takes the selfie.
 *
 * <p><strong>WHY THE SELFIE IS ASSESSED BY THE SAME GATE AS THE DOCUMENT.</strong> Task
 * 8.19: "the face capture is fed into the same quality checks as the document capture
 * (task 8.16) where applicable". The thresholds are the shared ones, so the browser and
 * the server agree. The checks that are about a DOCUMENT — the quadrilateral, the
 * cut-off edge — do not apply to a face, and the capture falls back to the un-cropped
 * frame, which is recorded rather than hidden.
 */
export function FaceMatchStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t } = useTranslation();
  const { submit, isSubmitting, error, errorMessage } = useStep('FACE_MATCH');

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
  } = useCaptureQuality({ facingMode: 'user' });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasShot, setHasShot] = useState(false);

  useEffect(() => {
    setVideoElement(videoRef.current);
  }, [setVideoElement, stream]);

  /**
   * Takes the selfie and stops the camera.
   *
   * <p><strong>WHY THE CAMERA STOPS AT THE SHOT.</strong> The customer is done with the
   * camera the moment the selfie is taken. Leaving the stream running would keep the
   * camera light on through the submission — which is the difference between a customer
   * who felt in control and one who felt watched.
   */
  const takeSelfie = useCallback(async () => {
    await capture();
    setHasShot(true);
    stop();
  }, [capture, stop]);

  const retake = useCallback(() => {
    clearCapture();
    setHasShot(false);
  }, [clearCapture]);

  const submitMatch = async () => {
    const response = await submit({
      captureMeta: metadata ?? null,
    });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  if (hasShot) {
    return (
      <StepShell
        stepType="FACE_MATCH"
        index={index}
        total={total}
        error={errorMessage ?? null}
        canGoBack={onBack !== undefined}
        onBack={onBack}
        onCancel={onCancel}
        submitLabel={t('app.submit')}
        busy={isSubmitting}
        onSubmit={() => void submitMatch()}
        footer={
          <button type="button" className="step__link" onClick={retake}>
            {t('flow.document.retake')}
          </button>
        }
      >
        <p className="text-ink-700">{t('flow.face.selfieTaken')}</p>

        {/*
          The safe message, in the branch where it is actually needed.

          The face match is decided when the customer PRESSES SUBMIT — which is after
          the selfie has been taken, so this is the branch the failure happens in. The
          shell's error area carries the catalogue text, but the step's own note is what
          explains the situation in the step's own voice, and the customer reads the note
          rather than the error strip.

          The reason code stays internal — the branch is matched on the CODE, not on the
          translated message, so changing the wording can never silently change which
          error this handles. See MASTER.md 10.8.
        */}
        {error?.is('FACE_MISMATCH') === true ? (
          <p className="field__note">{t('flow.face.notMatched')}</p>
        ) : null}
      </StepShell>
    );
  }

  const failed = assessment !== null && !assessment.passed;

  return (
    <StepShell
      stepType="FACE_MATCH"
      index={index}
      total={total}
      error={errorMessage ?? (cameraError !== null ? t('flow.camera.unavailable') : null)}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.face.takeSelfie')}
      busy={isSubmitting || isAssessing}
      disabled={stream === null}
      onSubmit={() => void takeSelfie()}
    >
      {/*
        The WHY. Task 8.19 asks for an explicit "why are we asking this" explainer on
        both steps, because it measurably reduces abandonment.
      */}
      <p className="field__note">{t('flow.face.whyFaceMatch')}</p>

      <div className="camera">
        <video
          className="camera__video"
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label={t('flow.face.cameraLabel')}
        />
        {isStarting ? (
          <p className="camera__status" role="status">
            {t('flow.camera.starting')}
          </p>
        ) : null}
        {isAssessing ? (
          <p className="camera__status" role="status">
            {t('flow.face.capturing')}
          </p>
        ) : null}
        {/*
          The guide overlay. Task 8.19: "show a live preview with a face-detection guide
          overlay". It is drawn OVER the video so that "put your face in the oval" is
          spatially true rather than merely stated.
        */}
        <div className="camera__overlay">
          <div className="camera__faceGuide" aria-hidden="true" />
          <p className="camera__guide">{t('flow.face.livenessPrompt')}</p>
        </div>
      </div>

      <p className="text-ink-700">{t('flow.face.description')}</p>

      {failed ? (
        <p className="field__note" role="status">
          {t('flow.face.selfieUnclear')}
        </p>
      ) : null}

      {/*
        The face-match failure is the one error the customer must not be told about
        directly. MASTER.md 10.8: a customer told "your face did not match" is a
        customer-service incident and a potential discrimination complaint. So the
        message says the verification could not be completed and that the bank will be
        in touch. The reason code stays internal — it is matched here on the CODE, not
        on the translated message, so changing the wording can never silently break
        which error this branch handles.
      */}
      {error?.is('FACE_MISMATCH') === true ? (
        <p className="field__note">{t('flow.face.notMatched')}</p>
      ) : null}
    </StepShell>
  );
}
