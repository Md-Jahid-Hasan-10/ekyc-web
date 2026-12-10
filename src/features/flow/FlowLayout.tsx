import { Outlet } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { useEmbeddingMode } from './useEmbeddingMode';

/**
 * The customer flow's layout.
 *
 * <p><strong>Why this is a separate lazy chunk.</strong> This subtree carries the camera
 * capture code, the face-match code and the liveness code. A staff user opening the app
 * should never download any of it — the reviewer app and the customer flow share a bundle
 * only where the code is genuinely shared.
 *
 * <p><strong>Why the header changes in the embedded mode.</strong> The customer flow is
 * often embedded in an iframe by the bank (task 4.9 sets the per-tenant
 * {@code frame-ancestors}), and the bank's own header sits above it. A second header
 * would duplicate it — and inside a narrow iframe, a duplicate heading pushes the actual
 * content below the fold, which on a phone is the difference between the customer
 * reading the instruction and missing it.
 *
 * <p>So in the embedded mode the heading is dropped and the layout fills the frame. The
 * bank's page provides the context; this app provides the work.
 */
export function FlowLayout() {
  const { t } = useTranslation();
  const { isEmbedded } = useEmbeddingMode();

  if (isEmbedded) {
    return (
      <div className="flex min-h-full w-full flex-col">
        <Outlet />
      </div>
    );
  }

  return (
    <div className="flex min-h-full w-full flex-col gap-6">
      <h1 className="text-lg font-bold text-ink-900">{t('flow.title')}</h1>
      <Outlet />
    </div>
  );
}

export default FlowLayout;
