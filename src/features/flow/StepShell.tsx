import type { ReactNode } from 'react';
import { useTranslation } from '@/i18n';

/**
 * The step shell.
 *
 * <p><strong>What every step screen shares.</strong> The step's title, the progress
 * indicator, and the error area. A customer who fails a step and goes back must see the
 * same chrome they saw before, and a step screen that reinvented the header would make
 * the journey feel like a series of unrelated pages.
 *
 * <p><strong>Why the progress is "step N of M" and not a bar.</strong> A bar needs the
 * customer to judge their remaining effort from a fraction they cannot interpret. A count
 * tells them exactly how much is left. And the count comes from the SERVER's step list,
 * not from a hardcoded total — the tenant may have enabled three steps or nine.
 */
export interface StepShellProps {
  /** The step's type, e.g. {@code PHONE_OTP}. */
  stepType: string;
  /** The step's position, zero-based. */
  index: number;
  /** How many steps there are in total. */
  total: number;
  /** The step's body. */
  children: ReactNode;
  /** The error to show, if any. */
  error?: string | null;
  /** The submit button's label. */
  submitLabel?: string;
  /** Whether the submit button is disabled. */
  disabled?: boolean;
  /** Whether the submit button shows a busy state. */
  busy?: boolean;
  /** Called when the customer submits. */
  onSubmit?: () => void;
  /** Extra content below the form — a resend link, a note. */
  footer?: ReactNode;
  /**
   * Whether the customer may go back to the previous step.
   *
   * <p>Only true when there IS a previous step, and only for a step that has not been
   * submitted. A customer cannot go back from a step they have already completed — the
   * server has recorded it, and re-doing it is a replay.
   */
  canGoBack?: boolean;
  /** Called when the customer asks to go back. */
  onBack?: () => void;
  /** Called when the customer abandons the journey. */
  onCancel?: () => void;
}

/**
 * The shell around one step.
 */
export function StepShell({
  stepType,
  index,
  total,
  children,
  error,
  submitLabel,
  disabled,
  busy,
  onSubmit,
  footer,
  canGoBack,
  onBack,
  onCancel,
}: StepShellProps) {
  const { t, numeral } = useTranslation();

  return (
    <section className="step" aria-labelledby={`step-${stepType}-title`}>
      <p className="step__progress">
        {t('common.stepOf', {
          current: numeral(index + 1),
          total: numeral(total),
        })}
      </p>

      <h2 className="step__title" id={`step-${stepType}-title`}>
        {t(`flow.steps.${stepType}`)}
      </h2>

      {/*
        The error area is ALWAYS rendered, even when there is no error. A live region that
        is inserted into the DOM at the moment the error appears is often NOT announced by
        a screen reader — the region has to exist before the content changes. This is the
        standard fix, and the reason the empty <p> is here rather than nothing.
      */}
      <p className="step__error" role="alert" aria-live="assertive">
        {error ?? ''}
      </p>

      <div className="step__body">{children}</div>

      <div className="step__actions">
        {canGoBack === true && onBack !== undefined ? (
          <button type="button" className="step__back" onClick={onBack}>
            {t('app.back')}
          </button>
        ) : null}

        {onSubmit !== undefined ? (
          <button
            type="button"
            className="step__submit"
            onClick={onSubmit}
            disabled={disabled === true || busy === true}
          >
            {busy === true ? t('app.loading') : (submitLabel ?? t('app.next'))}
          </button>
        ) : null}
      </div>

      {onCancel !== undefined ? (
        <button type="button" className="step__cancel" onClick={onCancel}>
          {t('app.cancel')}
        </button>
      ) : null}

      {footer}
    </section>
  );
}
