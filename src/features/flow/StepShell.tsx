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
 * <p><strong>Why the progress is "step N of M" AND a dot tracker.</strong> The count
 * tells a customer how much is left. The tracker tells them WHERE they are — which is the
 * thing a count cannot. A customer on step 4 of 5 who sees a bar of unknown meaning will
 * tap the next button; a customer who sees four filled dots and one empty one knows
 * exactly how much is left and does not tap early. The count is in the screen-reader text
 * so the information is available to everyone, not only to those who can see the dots.
 *
 * <p><strong>Why the dots are ordered and the total comes from the server.</strong> The
 * tenant may have enabled three steps or nine. A hardcoded total would be a second,
 * competing definition of the journey — and because the client renders it, the client's
 * would be the one the customer actually sees.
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
   * <p><strong>ONLY TRUE WHEN THERE IS A PREVIOUS STEP.</strong> A button that is shown
   * must work — a Back button that is present but inert is a silent failure, and the
   * customer has no way to tell it apart from an app that has frozen. So the caller
   * passes {@code undefined} for {@code onBack} when there is nowhere to go, and the
   * button is not rendered at all.
   *
   * <p>A COMPLETED STEP IS A STEP THE CUSTOMER MAY GO BACK TO. The server accepts a
   * revisit: the OTP steps are re-verified against the code, and a form step's answer
   * is overwritten. So the old rule — "a customer cannot go back from a step they have
   * already completed" — no longer holds, and it was the reason the Back button did
   * nothing at all.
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
    <section className="mx-auto flex w-full max-w-lg flex-col gap-5" aria-labelledby={`step-${stepType}-title`}>
      <p className="text-xs font-semibold tracking-wide text-ink-500">
        {t('common.stepOf', {
          current: numeral(index + 1),
          total: numeral(total),
        })}
      </p>

      {/*
        The progress tracker.

        <p><strong>WHY THE DOTS ARE DECORATIVE AND THE COUNT IS THE TEXT.</strong> The
        list is presentational — it says nothing a screen reader needs, because the count
        above already says the same thing in words. So the list is hidden from assistive
        technology and the count carries the information.

        <p><strong>WHY THE FILLED DOTS ARE BRAND-COLOURED AND NOT GREEN.</strong> Green
        means "passed" in most interfaces, and here a filled dot does not mean the step
        PASSED — it means the step is BEHIND the customer. The brand colour says "done
        with" without claiming a verdict. A customer who failed a step sees a filled dot
        behind them, which is exactly true: they are past it, they are fixing it.
      */}
      <ol
        className="flex items-center gap-2"
        aria-hidden="true"
        data-testid="step-progress"
      >
        {Array.from({ length: total }, (_, position) => {
          const isCurrent = position === index;
          const isDone = position < index;

          return (
            <li key={position} className="flex flex-1 items-center gap-2">
              <span
                className={`block h-2.5 flex-1 rounded-full ${
                  isDone ? 'bg-brand-600' : isCurrent ? 'bg-brand-300' : 'bg-ink-200'
                }`}
              />
            </li>
          );
        })}
      </ol>

      <h2 className="text-xl font-bold text-ink-900" id={`step-${stepType}-title`}>
        {t(`flow.steps.${stepType}`)}
      </h2>

      {/*
        The error area is ALWAYS rendered, even when there is no error. A live region that
        is inserted into the DOM at the moment the error appears is often NOT announced by
        a screen reader — the region has to exist before the content changes. This is the
        standard fix, and the reason the empty <p> is here rather than nothing.
      */}
      <p className="min-h-5 text-sm text-danger-700" role="alert" aria-live="assertive">
        {error ?? ''}
      </p>

      <div className="flex flex-col gap-4">{children}</div>

      <div className="flex flex-col gap-3">
        {onSubmit !== undefined ? (
          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={onSubmit}
            disabled={disabled === true || busy === true}
          >
            {busy === true ? t('flow.navigation.submitting') : (submitLabel ?? t('app.next'))}
          </button>
        ) : null}

        {canGoBack === true && onBack !== undefined ? (
          <button type="button" className="btn btn--ghost btn--block" onClick={onBack}>
            {t('app.back')}
          </button>
        ) : null}
      </div>

      {onCancel !== undefined ? (
        <button type="button" className="btn btn--ghost btn--block" onClick={onCancel}>
          {t('app.cancel')}
        </button>
      ) : null}

      {footer}
    </section>
  );
}
