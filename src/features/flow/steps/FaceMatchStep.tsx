import { useCallback, useEffect, useRef, useState } from 'react';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useCaptureQuality } from '@/hooks/useCaptureQuality';
import { useCaptureStore } from '@/stores/captureStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { qualityReasonMessage } from './qualityReasonMessage';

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
 * <p><strong>WHY THE SELFIE IS ASSESSED BY THE SAME THRESHOLDS AS THE DOCUMENT.</strong> Task
 * 8.19: "the face capture is fed into the same quality checks as the document capture
 * (task 8.16) where applicable". The thresholds are the shared ones, so the browser and
 * the server agree. The checks that are about a DOCUMENT — the quadrilateral, the
 * cut-off edge — do not apply to a face, and the capture falls back to the un-cropped
 * frame, which is recorded rather than hidden.
 *
 * <p><strong>AND WHY "WHERE APPLICABLE" IS STATED BY THE STEP.</strong> The capture module
 * cannot tell a document from a face on its own: the framing check looks for a rectangular
 * outline, and run on a face it finds a spurious quadrilateral and reports the customer's
 * face as a cut-off document. The auto-crop then rectifies that quadrilateral onto an
 * identity card's landscape rectangle, which stretches the selfie. So this step declares
 * what it is photographing — {@code subject: 'FACE'} — and the capture module judges and
 * crops accordingly. The shared NUMBERS are still the shared numbers; only the checks that
 * are about a document are left out.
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
    hasFrame,
  } = useCaptureQuality({ facingMode: 'user', subject: 'FACE' });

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

  const failed = assessment !== null && !assessment.passed;

  // THE SPECIFIC DIAGNOSIS, NOT ONE MESSAGE FOR EVERY FAILURE.
  //
  // The customer can only fix what they are told is wrong, and the reasons have
  // different fixes: "too dark" wants a brighter room, "blurry" wants a steady hand.
  // The generic message stays as the catch-all for a failure with no reason.
  const qualityReason = qualityReasonMessage(assessment?.reason, t, 'FACE');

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
          THE QUALITY VERDICT, IN THE HALF WHERE THE CUSTOMER IS LOOKING.

          The customer has just taken the photograph, so this is where they read what is
          wrong with it — and the note has to be here, not only on the camera screen.
          A note that vanishes the moment the shutter fires is advice the customer
          cannot act on: the camera screen's note is gone the instant they press the
          button, and the photo they are looking at IS the one that was judged.
        */}
        {failed ? (
          <p className="field__note" role="status">
            {qualityReason ?? t('flow.face.selfieUnclear')}
          </p>
        ) : null}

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
      disabled={!hasFrame}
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
          {qualityReason ?? t('flow.face.selfieUnclear')}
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
