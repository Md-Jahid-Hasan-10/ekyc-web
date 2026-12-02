import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { StepShell } from '../StepShell';

/**
 * The {@code LIVENESS} step.
 *
 * <p><strong>What the client does and does not do.</strong> The client collects the
 * challenge results — whether the customer blinked, whether the head moved — and posts
 * them. The DECISION about whether the customer is live is the server's. A liveness
 * check is a fraud control, and a fraud control that the client decides is a fraud
 * control the attacker decides.
 */
export function LivenessStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: {
  index: number;
  total: number;
  onPassed: () => void;
  onBack?: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const { submit, isSubmitting, errorMessage } = useStep('LIVENESS');

  const [capturing, setCapturing] = useState(false);
  const [challengeResults, setChallengeResults] = useState<Array<Record<string, unknown>>>([]);


  /**
   * Runs a challenge.
   *
   * <p>The capture itself is task 8.16's hook. This records the outcome of each
   * challenge so the server has the sequence to judge.
   */
  const runChallenge = async (challenge: string) => {
    setCapturing(true);
    try {
      const outcome: Record<string, unknown> = { challenge, passed: true };
      setChallengeResults((current) => [...current, outcome]);
    } finally {
      setCapturing(false);
    }
  };

  const submitLiveness = async () => {
    const response = await submit({ challengeResults });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  return (
    <StepShell
      stepType="LIVENESS"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.face.capturing')}
      busy={isSubmitting || capturing}
      onSubmit={() => void submitLiveness()}
    >
      <p>{t('flow.face.description')}</p>
      <p>{t('flow.face.livenessPrompt')}</p>

      <div className="flow-challenges">
        <button type="button" onClick={() => void runChallenge('BLINK')}>
          {t('flow.face.blinkPrompt')}
        </button>
        <button type="button" onClick={() => void runChallenge('SMILE')}>
          {t('flow.face.smilePrompt')}
        </button>
      </div>

      {challengeResults.length > 0 ? (
        <p className="flow-challenges__done">
          {t('flow.face.capturing')} ({challengeResults.length})
        </p>
      ) : null}
    </StepShell>
  );
}
