import { useCallback, useEffect, useRef, useState } from 'react';

import { useTranslation } from '@/i18n';
import { useCaptureQuality } from '@/hooks/useCaptureQuality';
import { useObjectUrl } from '@/hooks/useObjectUrl';
import { useStep } from '@/hooks/useStep';
import { useCaptureStore } from '@/stores/captureStore';
import type { SideCapture } from '@/stores/captureStore';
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
    hasFrame,
  } = useCaptureQuality({
    facingMode: 'environment',
    // THE SIDE THE CAPTURE IS RECORDED IN.
    //
    // The hook records a capture into the store's SINGLE image slot when no side is
    // named, and into that side's own slot when one is. This step reads
    // `sides[side]` — so without the side here, the photograph lands in the one slot
    // the step never looks at, and NOTHING is ever uploaded: the customer photographs
    // both sides and the platform receives neither.
    //
    // <p><strong>AND WHY NO {@code subject} IS PASSED HERE.</strong> The hook's default is
    // {@code 'DOCUMENT'}, and that is CORRECT for a card. A national identity card is a
    // document-shaped object: the detector finds it, the framing check verifies it, and the
    // auto-crop rectifies it to the card's own 1024 x 640 — which is what the OCR reads.
    //
    // <p>Only the WORDING changes for a card, and that is a separate thing entirely: the
    // message vocabulary is chosen by {@link qualityReasonMessage}, not by the capture
    // module. The capture module must never be told about copy.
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

  /**
   * Sends a stand-in result without a camera.
   *
   * <p><strong>WHY THE BYPASS SUBMITS THE SAME SHAPE THE CAMERA DOES.</strong> A bypass
   * that sent a different payload would be a second definition of the step's result, and
   * the server would be storing one thing for the sandbox and another for production.
   */
  const submitBypass = useCallback(async () => {
    const response = await submit({
      bypassed: true,
      capturedSides: Object.keys(uploaded),
      front: sides['FRONT']?.metadata ?? null,
      back: sides['BACK']?.metadata ?? null,
    });

    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  }, [onPassed, sides, submit, uploaded]);

  // THE CARD'S OWN VOCABULARY.
  //
  // <p><strong>WHY NOT THE DOCUMENT'S.</strong> This screen says "Keep the whole card
  // inside the frame", and then told the customer "one edge of the DOCUMENT is outside the
  // photo" — the screen contradicting itself, and naming a thing the customer was not
  // holding. The card is JUDGED like a document and CALLED a card, and those are two
  // different things.
  const qualityReason = qualityReasonMessage(assessment?.reason, t, 'CARD');
  const failed = assessment !== null && !assessment.passed;

  const bothUploaded = uploaded['FRONT'] === true && uploaded['BACK'] === true;
  const hasStarted = activeSide !== null || Object.keys(uploaded).length > 0;

  const labelFor = (key: string): string => {
    const side = SIDES.find((candidate) => candidate.key === key);
    return t(side?.labelKey ?? 'flow.nid.frontLabel');
  };

  /*
    THE PREVIEWS ARE RENDERED ONCE, ABOVE BOTH SCREENS.

    The camera screen and the two-sided screen are two different trees, and React
    unmounts everything in the first when the second is rendered. So if the previews
    were rendered inside either screen, photographing the back of the card would UNMOUNT
    the front's preview — which revokes its object URL, and the customer's photograph of
    the front of their card would vanish from the screen and come back with a new
    identity.

    That is not a cosmetic problem. The customer's photograph of the front of their
    identity card must not disappear while they photograph the back of it — and the
    platform holding it is exactly what the preview is there to show.

    So the previews live in a component of their own, mounted HERE, and the screens
    below only decide what ELSE is on the screen. Because the previews' position in the
    tree never changes, React keeps the same instances — and the same object URLs —
    across the switch.

    <p><strong>AND WHY THE PREVIEWS ARE BELOW THE SCREEN, NOT ABOVE IT.</strong> The
    order in the DOM is the order the customer reads. On the camera screen the live
    view is what they are looking at, so the already-taken photographs come after it.
  */
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5">
      {activeSide !== null ? (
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
          disabled={!hasFrame}
          onSubmit={() => void takeShot()}
          footer={
            <button type="button" className="step__link" onClick={() => setActiveSide(null)}>
              {t('flow.nid.cancelSide')}
            </button>
          }
        >
          <p className="text-lg font-semibold text-ink-900">{labelFor(activeSide)}</p>
          <p className="text-ink-700">{t('flow.nid.uploadDescription')}</p>

          <div className="camera">
            <video
              className="camera__video"
              ref={videoRef}
              autoPlay
              muted
              playsInline
              aria-label={labelFor(activeSide)}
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
      ) : (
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
      )}

      {/*
        THE PREVIEWS. Always mounted, in the same place in the tree, whether the
        customer is at the camera or at the two-sided screen.

        <p><strong>WHY THE PREVIEW IS BELOW THE SCREEN ON THE TWO-SIDED PAGE TOO.</strong>
        The customer photographs the front, reads the screen, and the photograph they
        just took is at the bottom of it. Then they photograph the back and the front is
        still there. The photograph they are about to send is always visible.
      */}
      <SidePreviews sides={sides} labelFor={labelFor} />
    </div>
  );
}

/**
 * The previews of the sides the customer has photographed.
 *
 * <p><strong>WHY IT IS ITS OWN COMPONENT.</strong> It has to be: the step renders the
 * camera screen and the two-sided screen as two different branches of the same tree,
 * and React unmounts the first when the second appears. A preview rendered inside
 * either branch would therefore be unmounted when the customer switches sides — which
 * revokes its object URL and loses the photograph. Mounted here, as a sibling of both
 * branches, it survives the switch.
 *
 * <p><strong>AND WHY IT RENDERS THE SIDES IN A FIXED ORDER.</strong> The front is
 * always first and the back always second, so the photograph of the front does not move
 * when the back is taken.
 *
 * @param props the props
 * @returns the element
 */
function SidePreviews({
  sides,
  labelFor,
}: {
  sides: Record<string, SideCapture>;
  labelFor: (key: string) => string;
}) {
  const captured = SIDES.filter((side) => sides[side.key] !== undefined);

  if (captured.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2" data-testid="nid-previews">
      {captured.map((side) => (
        <SidePreview
          key={side.key}
          image={sides[side.key]!.image}
          alt={labelFor(side.key)}
        />
      ))}
    </div>
  );
}

/**
 * The preview of one side's photograph.
 *
 * <p><strong>WHY IT IS ITS OWN COMPONENT.</strong> The two sides are rendered by a
 * {@code map}, and a hook cannot be called inside a loop. So the hook that owns the
 * object URL's lifetime lives here, in a component that is rendered once per side.
 *
 * <p><strong>AND WHY THE URL IS NOT CREATED IN THE RENDER.</strong> See
 * {@link useObjectUrl} — a URL created in the render is a new URL on every render, and
 * one that is never revoked.
 *
 * @param props the props
 * @returns the element
 */
function SidePreview({ image, alt }: { image: Blob; alt: string }) {
  const url = useObjectUrl(image);

  // NOTHING TO SHOW UNTIL THERE IS A URL. An <img> with no src is a broken-image icon,
  // and a broken-image icon where the customer's photograph should be reads as a
  // failure of the platform to hold their photograph.
  if (url === null) {
    return null;
  }

  return <img className="rounded-lg border border-ink-200" src={url} alt={alt} />;
}
