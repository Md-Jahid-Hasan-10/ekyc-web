import { Outlet } from 'react-router-dom';
import { useTranslation } from '@/i18n';

/**
 * The staff reviewer app's layout.
 *
 * <p>Lazy-loaded and separate from the customer flow, so a staff user never downloads the
 * camera code and a customer never downloads the reviewer's diff viewer.
 */
export function ReviewLayout() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-xl font-bold text-ink-900">{t('review.title')}</h1>
      <Outlet />
    </div>
  );
}

export default ReviewLayout;
