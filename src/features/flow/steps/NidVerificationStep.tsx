import { useCallback, useEffect, useRef, useState } from 'react';

import { useTranslation } from '@/i18n';
import { useCaptureQuality } from '@/hooks/useCaptureQuality';
import { useStep } from '@/hooks/useStep';
import { useCaptureStore } from '@/stores/captureStore';
import { uploadStepImage } from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import { qualityReasonMessage } from './qualityReasonMessage';

/**
 * The {@code NID_VERIFICATION} step — the customer photographs BOTH sides of their national
 * identity card.
 *
 * <p><strong>WHY TWO PHOTOGRAPHS AND NOT ONE.</strong> The front of a national identity
 * card carries the photograph and the number. The back carries the issue and expiry dates
 * and the issuing office. A card checked on its front alone is a card that cannot be
 * checked for expiry — and an expired card is one the bank may not open an account
 * against. So both sides are required.
 *
 * <p><strong>AND WHY THE SIDES ARE PHOTOGRAPHED ONE AFTER THE OTHER, WITH ONE CAMERA.</strong>
 * The camera hook opens the camera when it mounts. Two of them would ask the browser for
 * two streams at once, and a browser grants one stream per camera — so the second call
 * either fails or replaces the first, and the customer ends up photographing the front of
 * their card twice. So there is ONE camera here, and the customer says which side they are
 * about to photograph.
 *
 * <p><strong>AND WHY THE PHOTOGRAPH IS UPLOADED WHEN THE CUSTOMER ACCEPTS IT, AND NOT AT
 * THE END.</strong> The upload is the moment the platform takes responsibility for the
 * photograph. Deferring both uploads to the end would mean a customer who photographs the
 * front, then cannot get the back right, has already sent the platform a photograph of
 * their card for a step they never finished.
 *
 * <p><strong>AND WHY THE SERVER DECIDES, NOT THIS SCREEN.</strong> The photographs are
 * uploaded, and the step's result names them. The server then looks at the images IT
 * holds and decides what they are — so a client that claimed "verified" without uploading
 * anything is refused, and a client that uploaded only a front is told the BACK is
 * missing.
 *
 * <p><strong>AND WHY THE DEV BYPASS IS STILL HERE.</strong> A customer with no camera has
 * no way to finish the journey, and a journey that cannot be finished is a journey that
 * cannot be tested. So the button stays — and it still sends the same result the camera
 * sends, so the server's path is exercised exactly as it is in production.
 */

/**
 * The sides the step photographs.
 */
const SIDES = [
  { key: 'FRONT', labelKey: 'flow.nid.frontLabel' },
  { key: 'BACK', labelKey: 'flow.nid.backLabel' },
] as const;

/**
 * The step.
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

  const sides = useCaptureStore((state) => state.sides);
  const clearSideCapture = useCaptureStore((state) => state.clearSideCapture);

  /**
   * Which side the customer is photographing RIGHT NOW.
   *
   * <p>Null means neither — the customer has not started, or both sides are done and the
   * screen is showing the two previews.
   */
  const [activeSide, setActiveSide] = useState<string | null>(null);

  const {
    stream,
    isStarting,
    isAssessing,
    error: cameraError,
    assessment,
    capture,
    start,
    setVideoElement,
  } = useCaptureQuality({
    facingMode: 'environment',
    // THE SIDE THE CAPTURE IS RECORDED IN.
    //
    // The hook records a capture into the store's SINGLE image slot when no side is
    // named, and into that side's own slot when one is. This step reads
    // `sides[side]` — so without the side here, the photograph lands in the one slot
    // the step never looks at, and NOTHING is ever uploaded: the customer photographs
    // both sides and the platform receives neither.
    side: activeSide ?? undefined,
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);

  /**
   * The sides whose photograph has been accepted AND uploaded.
   *
   * <p><strong>WHY THIS IS NOT THE SAME AS THE STORE'S SLOTS.</strong> The store holds the
   * image. This holds the fact that the PLATFORM has it. The next button is only offered
   * when both sides are on the server — because a step that submits before its evidence
   * has arrived is a step the server will refuse.
   */
  const [uploaded, setUploaded] = useState<Record<string, boolean>>({});

  /**
   * The side-specific error, if the last upload of a side failed.
   */
  const [sideError, setSideError] = useState<{ side: string; message: string } | null>(null);

  /**
   * Whether an upload is in flight.
   */
  const [isUploading, setIsUploading] = useState(false);

  // THE ELEMENT IS HANDED TO THE HOOK WHEN IT CHANGES.
  //
  // The other steps render their video element unconditionally, so the effect on mount
  // finds it. THIS step does not: the two-sided screen has no video at all, and the
  // camera screen — with the video — only appears when a side is chosen. So the effect
  // has to run again when the side changes, or the hook is left holding a null element
  // and the capture grabs no frame at all: the customer photographs the card and
  // nothing is recorded.
  useEffect(() => {
    setVideoElement(videoRef.current);
  }, [activeSide, setVideoElement, stream]);

  /**
   * Takes the photograph and uploads it.
   *
   * <p><strong>WHY THE UPLOAD FOLLOWS THE SHOT AND NOT THE SUBMIT.</strong> The upload is
   * the moment the platform takes responsibility for the photograph. And the server's
   * verdict is about the images it HOLDS — so the images have to be there before the
   * verdict is asked for.
   */
  const takeShot = useCallback(async () => {
    if (activeSide === null) {
      return;
    }

    const side = activeSide;

    await capture();

    // The capture is in the store now. It is read from the store rather than returned
    // by `capture` because the hook's contract is that it RECORDS the capture, and
    // reading the store is how every other step reads it.
    const shot = useCaptureStore.getState().sides[side];
    if (shot === undefined) {
      return;
    }

    setIsUploading(true);
    setSideError(null);

    try {
      await uploadStepImage('NID_VERIFICATION', side, shot.image);
      setUploaded((current) => ({ ...current, [side]: true }));
      setActiveSide(null);
    } catch (caught) {
      const message =
        caught instanceof ApiError
          ? caught.message
          : t('flow.nid.uploadFailed');
      setSideError({ side, message });
    } finally {
      setIsUploading(false);
    }
  }, [activeSide, capture, t]);

  /**
   * Throws one side's photograph away so the customer can take another one.
   *
   * <p><strong>WHY ONLY THAT SIDE IS CLEARED.</strong> The customer rejected the back of
   * their card, not the front. Clearing both would make them photograph a side they had
   * already accepted — which is exactly the friction the two-sided design exists to
   * remove.
   *
   * <p><strong>WHY THE CAMERA IS ASKED FOR AGAIN.</strong> The camera was stopped when
   * the shot was taken, and the hook opens the camera only when it mounts — so a
   * retake that did not ask for the camera would leave the customer on a screen with a
   * permanently disabled button, unable to finish the step at all.
   */
  const retake = useCallback(
    (side: string) => {
      clearSideCapture(side);
      setUploaded((current) => {
        const next = { ...current };
        delete next[side];
        return next;
      });
      setSideError(null);
      setActiveSide(side);
      void start();
    },
    [clearSideCapture, start],
  );

  /**
   * Sends the step's result once both sides are on the server.
   */
  const submitNid = useCallback(async () => {
    const response = await submit({
      front: sides['FRONT']?.metadata ?? null,
      back: sides['BACK']?.metadata ?? null,
      capturedSides: Object.keys(uploaded),
    });

    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  }, [onPassed, sides, submit, uploaded]);

  const qualityReason = qualityReasonMessage(assessment?.reason, t);
  const failed = assessment !== null && !assessment.passed;

  const bothUploaded = uploaded['FRONT'] === true && uploaded['BACK'] === true;
  const hasStarted = activeSide !== null || Object.keys(uploaded).length > 0;

  // THE CAMERA SCREEN. The customer is photographing one side.
  if (activeSide !== null) {
    const side = SIDES.find((candidate) => candidate.key === activeSide);

    return (
      <StepShell
        stepType="NID_VERIFICATION"
        index={index}
        total={total}
        error={
          sideError !== null && sideError.side === activeSide
            ? sideError.message
            : cameraError !== null
              ? t('flow.camera.unavailable')
              : null
        }
        canGoBack={onBack !== undefined}
        onBack={onBack}
        onCancel={onCancel}
        submitLabel={t('flow.nid.takePhoto')}
        busy={isAssessing || isUploading}
        disabled={stream === null}
        onSubmit={() => void takeShot()}
        footer={
          <button type="button" className="step__link" onClick={() => setActiveSide(null)}>
            {t('flow.nid.cancelSide')}
          </button>
        }
      >
        <p className="text-lg font-semibold text-ink-900">
          {side === undefined ? '' : t(side.labelKey)}
        </p>
        <p className="text-ink-700">{t('flow.nid.uploadDescription')}</p>

        <div className="camera">
          <video
            className="camera__video"
            ref={videoRef}
            autoPlay
            muted
            playsInline
            aria-label={side === undefined ? '' : t(side.labelKey)}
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

        {failed ? (
          <p className="field__note" role="status">
            {qualityReason ?? t('flow.nid.qualityFailed')}
          </p>
        ) : null}
      </StepShell>
    );
  }

  // THE TWO-SIDED SCREEN. The customer picks which side to photograph.
  return (
    <StepShell
      stepType="NID_VERIFICATION"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.nid.submit')}
      busy={isSubmitting}
      disabled={!bothUploaded}
      onSubmit={() => void submitNid()}
      footer={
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
      <p className="text-ink-700">{t('flow.nid.bothSidesDescription')}</p>

      {SIDES.map((side) => {
        const shot = sides[side.key];
        const isUploaded = uploaded[side.key] === true;
        const sideMessage =
          sideError !== null && sideError.side === side.key ? sideError.message : null;

        return (
          <div key={side.key} className="flex flex-col gap-2">
            <p className="font-medium text-ink-900">{t(side.labelKey)}</p>

            {shot !== undefined ? (
              <>
                {/* THE PREVIEW. The customer sees the photograph they are about to send. */}
                <img
                  className="rounded-lg border border-ink-200"
                  src={URL.createObjectURL(shot.image)}
                  alt={t(side.labelKey)}
                />
                <p className="field__note" role="status">
                  {isUploaded ? t('flow.nid.uploaded') : t('flow.nid.photoTaken')}
                </p>
                {sideMessage !== null ? (
                  <p className="field__note" role="alert">
                    {sideMessage}
                  </p>
                ) : null}
                <button
                  type="button"
                  className="btn btn--secondary btn--block"
                  onClick={() => retake(side.key)}
                  disabled={isUploading}
                >
                  {t('flow.nid.retake')}
                </button>
              </>
            ) : (
              <>
                {sideMessage !== null ? (
                  <p className="field__note" role="alert">
                    {sideMessage}
                  </p>
                ) : null}
                <button
                  type="button"
                  className="btn btn--secondary btn--block"
                  onClick={() => setActiveSide(side.key)}
                  disabled={isUploading}
                >
                  {t('flow.nid.takeSide', { side: t(side.labelKey) })}
                </button>
              </>
            )}
          </div>
        );
      })}

      {hasStarted && !bothUploaded ? (
        <p className="field__note" role="status">
          {t('flow.nid.bothSidesNeeded')}
        </p>
      ) : null}
    </StepShell>
  );

  /**
   * Sends a stand-in result without a camera.
   *
   * <p><strong>WHY THE BYPASS SUBMITS THE SAME SHAPE THE CAMERA DOES.</strong> A bypass
   * that sent a different payload would be a second definition of the step's result, and
   * the server would be storing one thing for the sandbox and another for production.
   */
  async function submitBypass(): Promise<void> {
    const response = await submit({
      bypassed: true,
      capturedSides: Object.keys(uploaded),
      front: sides['FRONT']?.metadata ?? null,
      back: sides['BACK']?.metadata ?? null,
    });

    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  }
}
