import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import { createTenant, listTenants, type Tenant } from '@/features/admin/adminApi';
import { ErrorNotice } from '@/components/ErrorNotice';
import { isDuplicateEmailError } from '@/features/admin/duplicateEmail';

/**
 * The platform admin's tenant directory.
 *
 * <p><strong>THE ONLY PAGE THAT SEES EVERY TENANT.</strong> A platform admin manages every
 * bank, so this is where they onboard one and where they read the directory. A tenant
 * admin never reaches this page — the route guard sends them to their own console.
 *
 * <p><strong>THE INVITATION TOKEN IS SHOWN ONCE.</strong> Only its hash is stored, so the
 * platform cannot show it again. The token is displayed immediately after the tenant is
 * created, and the page says so.
 */
export function PlatformTenantsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('SANDBOX');
  const [contactEmail, setContactEmail] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [inviteToken, setInviteToken] = useState<string | null>(null);

  const tenants = useQuery({
    queryKey: ['platform', 'tenants'],
    queryFn: () => listTenants(),
  });

  const create = useMutation({
    mutationFn: () =>
      createTenant({
        name: name.trim(),
        environment,
        contactEmail: contactEmail.trim() === '' ? null : contactEmail.trim(),
        adminEmail: adminEmail.trim(),
      }),
    onSuccess: (result) => {
      setInviteToken(result.inviteToken);
      setShowForm(false);
      setName('');
      setContactEmail('');
      setAdminEmail('');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'tenants'] });
    },
  });

  const rows: Tenant[] = tenants.data ?? [];

  /**
   * THE REFUSAL, WHEN IT IS THE ADDRESS.
   *
   * <p><strong>THE SERVER'S MESSAGE IS NOT SHOWN HERE.</strong> The server's sentence is
   * English and says the same thing as this console's own sentence; the console's is in
   * the language this page is in. The server's code is what is branched on, because the
   * code is stable and the message is not.
   */
  const adminEmailError = isDuplicateEmailError(create.error)
    ? t('admin.tenants.adminEmailTaken')
    : null;

  return (
    <div className="mt-6 flex flex-col gap-6">
      {inviteToken ? (
        <div className="notice notice--success" role="status">
          <div>
            <p className="notice__title">{t('admin.tenants.inviteShown')}</p>
            <p className="notice__body">{t('admin.tenants.inviteShownBody')}</p>
            <code className="mt-2 block rounded bg-white/70 px-3 py-2 font-mono text-xs break-all">
              {inviteToken}
            </code>
          </div>
        </div>
      ) : null}

      <section className="card">
        <div className="card__body flex flex-wrap items-center justify-between gap-3">
          <h2 className="card__title">{t('admin.tenants.heading')}</h2>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setShowForm((open) => !open)}
          >
            {showForm ? t('admin.tenants.cancel') : t('admin.tenants.create')}
          </button>
        </div>

        {showForm ? (
          <form
            className="card__body flex flex-col gap-4 border-t border-ink-200"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <div className="field">
              <label className="field__label" htmlFor="tenant-name">
                {t('admin.tenants.name')}
              </label>
              <input
                id="tenant-name"
                type="text"
                required
                className="field__control"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="tenant-environment">
                {t('admin.tenants.environment')}
              </label>
              <select
                id="tenant-environment"
                className="field__control"
                value={environment}
                onChange={(event) => setEnvironment(event.target.value)}
              >
                <option value="SANDBOX">SANDBOX</option>
                <option value="PRODUCTION">PRODUCTION</option>
              </select>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="tenant-contact">
                {t('admin.tenants.contactEmail')}
              </label>
              <input
                id="tenant-contact"
                type="email"
                className="field__control"
                value={contactEmail}
                onChange={(event) => setContactEmail(event.target.value)}
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="tenant-admin">
                {t('admin.tenants.adminEmail')}
              </label>
              <input
                id="tenant-admin"
                type="email"
                required
                className="field__control"
                aria-invalid={adminEmailError ? 'true' : 'false'}
                aria-describedby={adminEmailError ? 'tenant-admin-error' : undefined}
                value={adminEmail}
                onChange={(event) => {
                  setAdminEmail(event.target.value);
                  // THE REFUSAL IS CLEARED AS SOON AS THE ADMIN TYPES.
                  //
                  // A refusal that survives the correction makes the field look wrong
                  // when it is right — and the admin cannot tell whether the message
                  // is about the address they just replaced or the one they meant.
                  if (create.isError) {
                    create.reset();
                  }
                }}
              />
              <p className="field__note">{t('admin.tenants.adminEmailNote')}</p>
              {/*
               * THE REFUSAL IS PUT NEXT TO THE FIELD THE ADMIN GOT WRONG.
               *
               * <p><strong>AND IT SAYS NOTHING ABOUT WHO HOLDS THE ADDRESS.</strong> The
               * API's refusal deliberately does not name the owning bank or role, so
               * neither does this: an administrator must not be able to probe the
               * platform's staff directory one address at a time.
               */}
              {adminEmailError ? (
                <p className="field__error" id="tenant-admin-error" role="alert">
                  {adminEmailError}
                </p>
              ) : null}
            </div>

            {create.error && !isDuplicateEmailError(create.error) ? (
              <ErrorNotice
                error={create.error}
                title={t('admin.tenants.createFailed')}
              />
            ) : null}

            <div className="flex gap-3">
              <button type="submit" className="btn btn--primary" disabled={create.isPending}>
                {create.isPending ? t('app.loading') : t('admin.tenants.create')}
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setShowForm(false)}
              >
                {t('admin.tenants.cancel')}
              </button>
            </div>
          </form>
        ) : null}
      </section>

      {tenants.error ? (
        <ErrorNotice error={tenants.error} title={t('admin.tenants.loadFailed')} />
      ) : null}

      <section className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{t('admin.tenants.name')}</th>
              <th scope="col">{t('admin.tenants.environment')}</th>
              <th scope="col">{t('admin.tenants.status')}</th>
              <th scope="col">{t('admin.tenants.contactEmail')}</th>
              <th scope="col">{t('admin.tenants.identifier')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((tenant) => (
              <tr key={tenant.id}>
                <td className="font-medium text-ink-900">{tenant.name}</td>
                <td>
                  <span className="badge badge--neutral">{tenant.environment}</span>
                </td>
                <td>
                  <span
                    className={`badge ${
                      tenant.status === 'ACTIVE' ? 'badge--success' : 'badge--warning'
                    }`}
                  >
                    {tenant.status}
                  </span>
                </td>
                <td>{tenant.contactEmail ?? '—'}</td>
                <td className="font-mono text-xs text-ink-500">{tenant.id}</td>
              </tr>
            ))}
            {rows.length === 0 && !tenants.isLoading ? (
              <tr>
                <td colSpan={5} className="text-center text-ink-500">
                  {t('admin.tenants.empty')}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export default PlatformTenantsPage;
