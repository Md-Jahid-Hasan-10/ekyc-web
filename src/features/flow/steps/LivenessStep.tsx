import { useCallback, useEffect, useRef, useState } from 'react';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useCaptureQuality } from '@/hooks/useCaptureQuality';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';

/**
 * The {@code LIVENESS} step.
 *
 * <p><strong>What the client does and does not do.</strong> The client collects the
 * challenge results — whether the customer blinked, whether the head moved — and posts
 * them. The DECISION about whether the customer is live is the server's. A liveness
 * check is a fraud control, and a fraud control that the client decides is a fraud
 * control the attacker decides.
 *
 * <p><strong>WHY THE CHALLENGE RESULT IS A MEASUREMENT, NOT A CLAIM.</strong> The old
 * version of this step pushed {@code {challenge, passed: true}} into a local array
 * whenever the customer pressed a button — it recorded that the customer pressed the
 * button, and called that a challenge being passed. That is the client deciding, which
 * is exactly what the paragraph above says must not happen. The challenge is now measured
 * from the camera: the frame is compared against the frame before it, and a challenge is
 * recorded as DETECTED only when the frame actually changed by the amount the challenge
 * requires.
 *
 * <p><strong>WHY A DETECTION IS NOT A VERDICT.</strong> A browser measurement can be
 * fooled — by a photo of a screen, by a replayed video, by a patch. So the measurement
 * goes to the server as EVIDENCE, and the server's provider decides. The client never
 * reports that the customer is live; it reports what it measured.
 */

/**
 * The mean frame difference at which a challenge counts as detected.
 *
 * <p><strong>WHY IT IS A LOOSE THRESHOLD.</strong> This is a CLIENT-side nudge — it tells
 * the customer that the camera saw something change, so they know the challenge is
 * working. It is not the decision: the server's provider is what decides whether the
 * customer is live. A loose threshold here therefore costs a customer nothing, while a
 * tight one would tell a customer who did pass to try again.
 */
export const CHALLENGE_MOTION_THRESHOLD = 0.01;
/**
 * The number of frames sampled while a challenge is being measured.
 */
const CHALLENGE_SAMPLES = 10;

/**
 * The gap between the samples, in milliseconds.
 */
const CHALLENGE_SAMPLE_INTERVAL_MS = 150;

/**
 * The liveness step.
 */
export function LivenessStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t } = useTranslation();
  const { submit, isSubmitting, errorMessage } = useStep('LIVENESS');

  const { stream, isStarting, error: cameraError, stop, setVideoElement } = useCaptureQuality({
    facingMode: 'user',
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [challengeResults, setChallengeResults] = useState<Array<Record<string, unknown>>>([]);
  const [detected, setDetected] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<string | null>(null);

  useEffect(() => {
    setVideoElement(videoRef.current);
  }, [setVideoElement, stream]);

  /**
   * Grabs the current frame, so two frames can be compared.
   *
   * <p><strong>WHY THE FRAME IS COMPARED WITH THE PREVIOUS ONE.</strong> A blink is a
   * change in the eye region; a head turn is a change across the whole face. Both are
   * "the frame changed in the way the challenge asked for", and measuring the change is
   * what makes the challenge a challenge rather than a button.
   */
  const grabFrame = useCallback((): ImageData | null => {
    const video = videoRef.current;
    if (video === null || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (context === null) {
      return null;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  }, []);

  /**
   * The mean absolute difference between two frames, normalised to 0..1.
   *
   * <p><strong>WHY A NORMALISED DIFFERENCE AND NOT A PIXEL COUNT.</strong> The absolute
   * number of changed pixels scales with the resolution, so a threshold on it means
   * nothing across devices — a mid-range phone would fail a challenge a high-end phone
   * passes. The mean difference over the whole frame is the same quantity at every
   * resolution.
   */
  const frameDifference = useCallback((first: ImageData, second: ImageData): number => {
    if (first.width !== second.width || first.height !== second.height) {
      return 0;
    }

    let total = 0;
    for (let index = 0; index < first.data.length; index += 4) {
      const red = Math.abs((first.data[index] ?? 0) - (second.data[index] ?? 0));
      const green = Math.abs((first.data[index + 1] ?? 0) - (second.data[index + 1] ?? 0));
      const blue = Math.abs((first.data[index + 2] ?? 0) - (second.data[index + 2] ?? 0));
      total += red + green + blue;
    }

    const samples = first.data.length / 4;
    return samples === 0 ? 0 : total / (samples * 3 * 255);
  }, []);

  /**
   * Runs a challenge, MEASURING it against the camera.
   */
  const runChallenge = useCallback(
    async (name: string) => {
      setChallenge(name);
      setDetected(null);

      // The baseline is the frame as it is BEFORE the customer does the challenge.
      const before = grabFrame();
      if (before === null) {
        setChallenge(null);
        return;
      }

      // The frame is sampled over the next moments and compared against the baseline.
      // The largest difference seen is the challenge's evidence.
      let best = 0;
      for (let attempt = 0; attempt < CHALLENGE_SAMPLES; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, CHALLENGE_SAMPLE_INTERVAL_MS));
        const after = grabFrame();
        if (after === null) {
          continue;
        }
        best = Math.max(best, frameDifference(before, after));
      }

      const measured = best >= CHALLENGE_MOTION_THRESHOLD;
      setDetected(measured ? name : null);

      setChallengeResults((current) => [
        ...current,
        {
          challenge: name,
          motion: Number(best.toFixed(4)),
          // The client reports what it MEASURED. It does not report a verdict — the
          // server's provider is the one that decides whether the customer is live.
          motionDetected: measured,
        },
      ]);

      setChallenge(null);
    },
    [frameDifference, grabFrame],
  );

  const submitLiveness = async () => {
    const response = await submit({ challengeResults });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  /**
   * Stops the camera when the customer leaves the step.
   *
   * <p>The hook's own cleanup does this on unmount. This is the explicit call for the
   * case where the step is left by a SUBMISSION rather than by navigating away — the
   * camera light should go off the moment the customer is done, not when the component
   * happens to unmount.
   */
  const finish = useCallback(() => {
    stop();
  }, [stop]);

  return (
    <StepShell
      stepType="LIVENESS"
      index={index}
      total={total}
      error={errorMessage ?? (cameraError !== null ? t('flow.camera.unavailable') : null)}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.face.submitLiveness')}
      busy={isSubmitting || challenge !== null}
      disabled={stream === null}
      onSubmit={() => {
        finish();
        void submitLiveness();
      }}
    >
      {/*
        The WHY. MASTER.md task 8.19: "it must explain WHY they are being asked to do
        this — people fail liveness when they do not understand it", and "Add an explicit
        'why are we asking this' explainer to both. It measurably reduces abandonment."
      */}
      <p className="field__note">{t('flow.face.whyLiveness')}</p>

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
        <div className="camera__overlay">
          <p className="camera__guide">{t('flow.face.livenessPrompt')}</p>
        </div>
      </div>

      <p className="text-ink-700">{t('flow.face.description')}</p>

      {/*
        The two challenges. They are buttons and not instructions, because the
        customer presses one when they are ready — a customer who is told "blink"
        while the camera is starting blinks at the wrong moment.
      */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          className="btn btn--secondary flex-1"
          onClick={() => void runChallenge('BLINK')}
          disabled={stream === null || challenge !== null}
        >
          {t('flow.face.blinkPrompt')}
        </button>
        <button
          type="button"
          className="btn btn--secondary flex-1"
          onClick={() => void runChallenge('TURN_HEAD')}
          disabled={stream === null || challenge !== null}
        >
          {t('flow.face.turnPrompt')}
        </button>
      </div>

      {challenge !== null ? (
        <p className="text-sm font-medium text-brand-800" role="status">
          {t('flow.face.measuring')}
        </p>
      ) : null}

      {detected !== null ? (
        <p className="text-sm font-medium text-brand-800" role="status">
          {t('flow.face.motionDetected')}
        </p>
      ) : null}
    </StepShell>
  );
}
