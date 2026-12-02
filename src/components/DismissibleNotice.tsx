import { useState } from 'react';
import { useTranslation } from '@/i18n';

/**
 * A dismissible notice.
 *
 * <p><strong>Why the notice can be dismissed but the underlying state cannot.</strong>
 * The notice is an interruption — "we sent your code", "your photo was too blurry". The
 * customer has read it, and it has done its job. Dismissing it is a UI action and touches
 * nothing. The state it is describing lives elsewhere, and dismissing the notice does not
 * touch it.
 */
export function DismissibleNotice({
  children,
  tone = 'info',
}: {
  children: React.ReactNode;
  /** The visual tone. */
  tone?: 'info' | 'warning';
}) {
  const { t } = useTranslation();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) {
    return null;
  }

  return (
    <div className={`notice notice--${tone}`} role="status" aria-live="polite">
      <div className="notice__body">{children}</div>
      <button
        type="button"
        className="notice__close"
        aria-label={t('app.close')}
        onClick={() => setDismissed(true)}
      >
        ×
      </button>
    </div>
  );
}
