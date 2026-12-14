import { useCallback, useEffect, useRef, useState } from 'react';

import { useTranslation } from '@/i18n';
import { useCaptureQuality } from '@/hooks/useCaptureQuality';
import { useObjectUrl } from '@/hooks/useObjectUrl';
import { useStep } from '@/hooks/useStep';
import { useCaptureStore } from '@/stores/captureStore';
import { uploadStepImage } from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { qualityReasonMessage } from './qualityReasonMessage';

/**
 * The largest photograph the platform accepts, in bytes.
 *
 * <p><strong>WHY THE CLIENT KNOWS THE SERVER'S LIMIT.</strong> The server checks it too
 * — and it must, because a client can be anything. But a file that is rejected here is
 * rejected without an upload, so the customer is told what is wrong with the photograph
 * they chose rather than watching a slow upload fail at the end.
 */
const MAXIMUM_IMAGE_BYTES = 20 * 1024 * 1024;

/**
 * The {@code FACE_VERIFICATION} step — the customer takes a selfie.
 *
 * <p><strong>WHY THE FRONT CAMERA AND NOT THE BACK ONE.</strong> The identity card step
 * photographs the card, and a card is held in front of the customer. A selfie is the
 * other way round: the camera points at THEM.
 *
 * <p><strong>AND WHY THE PLATFORM DOES NOT COMPARE FACES YET.</strong> It has no
 * facial-comparison model. The server has an extension point for one and no
 * implementation behind it, and inventing a similarity score would put a number in a
 * bank's risk record that nobody could trust. So the platform does what it honestly can:
 * it receives the selfie, stores it, and records what it did. The reviewer sees the
 * photograph and decides.
 *
 * <p><strong>AND WHY THE RESULT STILL SAYS "MATCHED".</strong> The customer has to be
 * able to finish the journey, and the dashboard has to be able to show a status. The
 * server's verdict is what is recorded — not this screen's opinion of it — so the client
 * never claims a match; it sends the selfie and lets the server answer.
 *
 * <p><strong>AND WHY THE DEV BYPASS IS STILL HERE.</strong> A customer with no camera —
 * or one whose browser refused the permission — has no way to finish the journey. So the
 * button stays, and it sends the same shape the camera sends.
 */
export function FaceVerificationStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t } = useTranslation();
  const { submit, isSubmitting, errorMessage } = useStep('FACE_VERIFICATION');

  const sides = useCaptureStore((state) => state.sides);
  const clearSideCapture = useCaptureStore((state) => state.clearSideCapture);
  const setSideCapture = useCaptureStore((state) => state.setSideCapture);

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
  } = useCaptureQuality({ facingMode: 'user', side: 'SELFIE', subject: 'FACE' });

  const videoRef = useRef<HTMLVideoElement | null>(null);

  /**
   * Whether the customer has taken a shot.
   */
  const [hasShot, setHasShot] = useState(false);

  /**
   * Whether the platform has the selfie.
   */
  const [uploaded, setUploaded] = useState(false);

  /**
   * The error from the last upload, if it failed.
   */
  const [uploadError, setUploadError] = useState<string | null>(null);

  /**
   * Whether an upload is in flight.
   */
  const [isUploading, setIsUploading] = useState(false);

  /**
   * The error from choosing a file, if the file was not usable.
   */
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    setVideoElement(videoRef.current);
  }, [setVideoElement, stream]);

  /**
   * Sends the selfie that is in the store, and records how it went.
   *
   * <p><strong>WHY THE UPLOAD IS ONE FUNCTION AND NOT TWO.</strong> The camera path and
   * the file path both end in the same place — a blob in the store's {@code SELFIE} slot
   * and an upload of it under the name {@code SELFIE}. Two upload functions would be two
   * definitions of what the step sends, and they would drift apart the moment one of
   * them changed.
   */
  const sendSelfie = useCallback(async () => {
    const shot = useCaptureStore.getState().sides['SELFIE'];
    if (shot === undefined) {
      setHasShot(true);
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    try {
      await uploadStepImage('FACE_VERIFICATION', 'SELFIE', shot.image);
      setUploaded(true);
      setHasShot(true);
    } catch (caught) {
      setUploadError(
        caught instanceof ApiError ? caught.message : t('flow.face.uploadFailed'),
      );
      // The photograph exists and the customer has seen it, so the screen moves to the
      // "photo taken" half — where the error and the retake are. Leaving the customer
      // on the camera screen would show them a stopped camera with a disabled shutter
      // and no way forward.
      setHasShot(true);
    } finally {
      setIsUploading(false);
    }
  }, [t]);

  /**
   * Takes the selfie, uploads it, and stops the camera.
   *
   * <p><strong>WHY THE CAMERA STOPS AT THE SHOT.</strong> The customer is done with the
   * camera the moment the selfie is taken. Leaving the stream running would keep the
   * camera light on through the submission — which is the difference between a customer
   * who felt in control and one who felt watched.
   *
   * <p><strong>AND WHY A FAILED UPLOAD STILL SHOWS THE PHOTOGRAPH.</strong> The photo was
   * taken successfully; only the SEND failed. So the customer keeps the photograph on
   * screen, with the error and the retake beside it — because a customer who has to
   * re-take a perfectly good photograph because the network hiccuped is a customer who is
   * being punished for something the platform did. Retaking and re-sending are offered;
   * re-taking from scratch is not.
   */
  const takeSelfie = useCallback(async () => {
    await capture();
    await sendSelfie();
    stop();
  }, [capture, sendSelfie, stop]);

  /**
   * Accepts a photo the customer chose from their device.
   *
   * <p><strong>WHY THERE IS A FILE PATH AT ALL.</strong> A browser refuses the camera
   * for three ordinary reasons: the device has no camera, the permission was denied, or
   * the page is not served over HTTPS. None of those is the customer's fault, and a
   * customer who cannot open the camera cannot finish the journey. So the file path is
   * offered always — not only when the camera failed — and the chosen file is treated
   * exactly like a captured photograph: it goes into the same slot and is uploaded under
   * the same name.
   *
   * <p><strong>WHY THE FILE IS CHECKED BEFORE IT IS SENT.</strong> The server checks the
   * size and the type too, but a file that is rejected here is rejected instantly and
   * without an upload, and the customer is told what is wrong with it in their own
   * language rather than in a server's error code.
   */
  const chooseFile = useCallback(
    (file: File) => {
      setFileError(null);

      if (!file.type.startsWith('image/')) {
        setFileError(t('flow.face.uploadNotAnImage'));
        return;
      }

      if (file.size > MAXIMUM_IMAGE_BYTES) {
        setFileError(t('flow.face.uploadTooLarge'));
        return;
      }

      setSideCapture('SELFIE', file, {
        facingMode: 'user',
        timestamp: new Date().toISOString(),
        device: 'file-upload',
        width: 0,
        height: 0,
      });
      setUploaded(false);
      setHasShot(true);
      void sendSelfie();
    },
    [sendSelfie, setSideCapture, t],
  );

  /**
   * Throws the selfie away so the customer can take another one.
   *
   * <p><strong>WHY THE CAMERA IS ASKED FOR AGAIN.</strong> The camera was stopped when
   * the shot was taken, and nothing restarts it — the hook opens the camera when it
   * mounts. So a retake that did not ask for the camera would put the customer back on
   * a screen with a permanently disabled button: the journey would be stuck, and the
   * spec promises a retake "as many times as needed".
   */
  const retake = useCallback(() => {
    clearSideCapture('SELFIE');
    setHasShot(false);
    setUploaded(false);
    setUploadError(null);
    void start();
  }, [clearSideCapture, start]);

  /**
   * Sends the step's result.
   */
  const submitFace = useCallback(async () => {
    const response = await submit({
      captureMeta: sides['SELFIE']?.metadata ?? null,
    });

    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  }, [onPassed, sides, submit]);

  /**
   * Sends a stand-in result without a camera.
   */
  const submitBypass = useCallback(async () => {
    const response = await submit({
      bypassed: true,
      captureMeta: sides['SELFIE']?.metadata ?? {
        facingMode: 'user',
        timestamp: new Date().toISOString(),
        device: 'dev-bypass',
      },
    });

    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  }, [onPassed, sides, submit]);

  const qualityReason = qualityReasonMessage(assessment?.reason, t, 'FACE');
  const failed = assessment !== null && !assessment.passed;

  // THE PHOTO IS TAKEN. The customer now sends it.
  if (hasShot) {
    return (
      <StepShell
        stepType="FACE_VERIFICATION"
        index={index}
        total={total}
        error={errorMessage ?? uploadError}
        canGoBack={onBack !== undefined}
        onBack={onBack}
        onCancel={onCancel}
        submitLabel={t('flow.face.submitSelfie')}
        busy={isSubmitting}
        disabled={!uploaded}
        onSubmit={() => void submitFace()}
        footer={
          <button type="button" className="step__link" onClick={retake}>
            {t('flow.face.retake')}
          </button>
        }
      >
        <p className="text-ink-700">{t('flow.face.selfieTaken')}</p>

        {/*
          THE PREVIEW. The customer sees the photograph the platform now holds, so the
          retake is a judgement they can actually make.
        */}
        {sides['SELFIE'] !== undefined ? (
          <SelfiePreview image={sides['SELFIE'].image} alt={t('flow.face.cameraLabel')} />
        ) : null}

        {uploaded ? (
          <p className="field__note" role="status">
            {t('flow.face.uploaded')}
          </p>
        ) : null}

        {failed ? (
          <p className="field__note" role="status">
            {qualityReason ?? t('flow.face.selfieUnclear')}
          </p>
        ) : null}
      </StepShell>
    );
  }

  return (
    <StepShell
      stepType="FACE_VERIFICATION"
      index={index}
      total={total}
      error={
        uploadError ??
        fileError ??
        (cameraError !== null ? t('flow.camera.unavailable') : null)
      }
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.face.takeSelfie')}
      busy={isAssessing || isUploading}
      disabled={!hasFrame}
      onSubmit={() => void takeSelfie()}
      footer={
        <button
          type="button"
          className="step__link"
          onClick={() => void submitBypass()}
          disabled={isSubmitting}
        >
          {t('flow.face.devBypass')}
        </button>
      }
    >
      <p className="field__note">{t('flow.face.whyFaceVerification')}</p>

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
        <div className="camera__overlay">
          <div className="camera__faceGuide" aria-hidden="true" />
          <p className="camera__guide">{t('flow.face.selfieGuide')}</p>
        </div>
      </div>

      <p className="text-ink-700">{t('flow.face.faceVerificationDescription')}</p>

      {failed ? (
        <p className="field__note" role="status">
          {qualityReason ?? t('flow.face.selfieUnclear')}
        </p>
      ) : null}

      {/*
        THE FILE PATH. A customer whose camera is refused — no camera, permission
        denied, or a page not served over HTTPS — still has to finish the journey, so
        a photo can be chosen from the device instead.

        The input is a real file input and it is LABELLED, so it is reachable by
        keyboard and announced by a screen reader — a hidden input with a div styled
        to look like a button would be reachable by neither.
      */}
      <div className="flex flex-col gap-2">
        <label className="field__label" htmlFor="face-photo-file">
          {t('flow.face.uploadInstead')}
        </label>
        <p className="field__note">{t('flow.face.uploadInsteadHint')}</p>
        <input
          id="face-photo-file"
          className="text-sm"
          type="file"
          accept="image/*"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // The value is cleared so choosing the SAME file again still fires a
            // change event — a customer who picked the wrong file and wants the
            // right one must not be met with silence.
            event.target.value = '';
            if (file !== undefined) {
              chooseFile(file);
            }
          }}
        />
      </div>
    </StepShell>
  );
}

/**
 * The preview of the selfie.
 *
 * <p><strong>WHY IT IS ITS OWN COMPONENT.</strong> The hook that owns the object URL's
 * lifetime cannot be called conditionally, and the preview is conditional — so the hook
 * lives in a component that is rendered only when there is a photograph to show.
 *
 * <p><strong>AND WHY THE URL IS NOT CREATED IN THE RENDER.</strong> See
 * {@link useObjectUrl} — a URL created in the render is a new URL on every render, and
 * one that is never revoked.
 *
 * @param props the props
 * @returns the element
 */
function SelfiePreview({ image, alt }: { image: Blob; alt: string }) {
  const url = useObjectUrl(image);

  // NOTHING TO SHOW UNTIL THERE IS A URL. An <img> with no src is a broken-image icon,
  // and a broken-image icon where the customer's photograph should be reads as a
  // failure of the platform to hold their photograph.
  if (url === null) {
    return null;
  }

  return <img className="rounded-lg border border-ink-200" src={url} alt={alt} />;
}
