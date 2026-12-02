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
    <div className="review-layout">
      <h1 className="review-layout__title">{t('review.title')}</h1>
      <Outlet />
    </div>
  );
}

export default ReviewLayout;
