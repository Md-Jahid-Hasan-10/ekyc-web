import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import { StepShell } from '../StepShell';

/**
 * The {@code QUESTIONNAIRE} step.
 *
 * <p><strong>Why the questions come from the server.</strong> The bank's configured
 * questions live in the config version, and the step's {@code config} carries them. The
 * client renders whatever it is given — a hardcoded question list would be a second,
 * stale definition of the bank's questionnaire.
 *
 * <p><strong>Why a radio group and not a text field.</strong> A questionnaire answer is
 * one of a fixed set of options, and the answers go to risk and screening. A free-text
 * field would put an unbounded string into a value that downstream scoring expects to be
 * an enum.
 */
export function QuestionnaireStep({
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
  const { submit, isSubmitting, errorMessage } = useStep('QUESTIONNAIRE');

  const [answers, setAnswers] = useState<Record<string, string>>({});


  /**
   * The questions, as the server described them.
   *
   * <p>The config's shape is the server's, so it is read defensively: a config without
   * questions renders an empty questionnaire rather than crashing the journey.
   */
  const questions = readQuestions(useStepConfig('QUESTIONNAIRE'));

  const submitAnswers = async () => {
    const response = await submit({
      answers: Object.entries(answers).map(([questionId, answer]) => ({
        questionId,
        answer,
      })),
    });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  return (
    <StepShell
      stepType="QUESTIONNAIRE"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('app.submit')}
      busy={isSubmitting}
      onSubmit={() => void submitAnswers()}
    >
      <p>{t('flow.questionnaire.title')}</p>

      {questions.map((question) => (
        <fieldset className="field" key={question.id}>
          <legend>{question.text}</legend>
          <p className="field__legend-hint">{t('flow.questionnaire.answer')}</p>
          {question.options.map((option) => (
            <label className="field__radio" key={option.value}>
              <input
                type="radio"
                name={question.id}
                value={option.value}
                checked={answers[question.id] === option.value}
                onChange={() =>
                  setAnswers((current) => ({ ...current, [question.id]: option.value }))
                }
              />
              {labelFor(option, t)}
            </label>
          ))}
        </fieldset>
      ))}
    </StepShell>
  );
}

/**
 * One question, as the server described it.
 */
interface Question {
  id: string;
  text: string;
  options: Array<{ value: string; label: string }>;
}

/**
 * Reads a step's config from the flow store.
 *
 * <p><strong>Why this is a hook and not a plain function.</strong> It reads from the
 * Zustand store, so it must be called during a render. Making it a hook makes that
 * requirement visible in the name rather than hidden in a call site.
 */
function useStepConfig(stepType: string): Record<string, unknown> | undefined {
  const steps = useFlowStore((state) => state.steps);
  return steps.find((step) => step.type === stepType)?.config;
}

/**
 * The label for an answer option.
 *
 * <p><strong>Why the well-known values get a translated label.</strong> YES, NO and OTHER
 * are the same three answers in every bank's questionnaire, and the bank does not
 * translate them — it sends {@code YES}, {@code NO} and {@code OTHER}. The customer sees
 * Bangla, so the client maps those three values to the Bangla labels.
 *
 * <p>Anything else keeps the label the server sent. A bank's own question has its own
 * wording, and the server is the only one that knows it.
 */
function labelFor(
  option: { value: string; label: string },
  t: (key: string) => string,
): string {
  switch (option.value.toUpperCase()) {
    case 'YES':
      return t('flow.questionnaire.yes');
    case 'NO':
      return t('flow.questionnaire.no');
    case 'OTHER':
      return t('flow.questionnaire.other');
    default:
      return option.label;
  }
}

/**
 * Reads the questions out of a step's config.
 */
function readQuestions(config: Record<string, unknown> | undefined): Question[] {
  const raw = config?.['questions'];
  if (!Array.isArray(raw)) {
    return [];
  }

  const questions: Question[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const id = record['id'];
    const text = record['text'];
    if (typeof id !== 'string' || typeof text !== 'string') {
      continue;
    }

    const options: Array<{ value: string; label: string }> = [];
    const rawOptions = record['options'];
    if (Array.isArray(rawOptions)) {
      for (const rawOption of rawOptions) {
        if (typeof rawOption !== 'object' || rawOption === null) {
          continue;
        }
        const option = rawOption as Record<string, unknown>;
        const value = option['value'];
        if (typeof value !== 'string') {
          continue;
        }
        options.push({
          value,
          label: typeof option['label'] === 'string' ? option['label'] : value,
        });
      }
    }

    questions.push({ id, text, options });
  }

  return questions;
}
