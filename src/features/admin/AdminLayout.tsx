import { Outlet } from 'react-router-dom';
import { useTranslation } from '@/i18n';

/**
 * The tenant admin console's layout.
 *
 * <p><strong>A placeholder for Phase 4.</strong> The route exists so the admin console has
 * an address before it has a body — an admin who navigates to {@code /admin} gets a page
 * that says the console is coming, not a 404 that says the URL is wrong.
 */
export function AdminLayout() {
  const { t } = useTranslation();

  return (
    <div className="admin-layout">
      <h1 className="admin-layout__title">{t('admin.title')}</h1>
      <p>{t('admin.placeholder')}</p>
      <Outlet />
    </div>
  );
}

export default AdminLayout;
