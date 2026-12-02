import { Outlet } from 'react-router-dom';
import { useTranslation } from '@/i18n';

/**
 * The customer flow's layout.
 *
 * <p><strong>Why this is a separate lazy chunk.</strong> This subtree carries the camera
 * capture code, the face-match code and the liveness code. A staff user opening the app
 * should never download any of it — the reviewer app and the customer flow share a bundle
 * only where the code is genuinely shared.
 *
 * <p><strong>Why it has no header chrome of its own.</strong> The customer flow is often
 * embedded in an iframe by the bank (task 4.9 sets the per-tenant {@code frame-ancestors}),
 * and the bank's own header sits above it. A second header would duplicate it.
 */
export function FlowLayout() {
  const { t } = useTranslation();

  return (
    <div className="flow-layout">
      <h1 className="flow-layout__title">{t('flow.title')}</h1>
      <Outlet />
    </div>
  );
}

export default FlowLayout;
