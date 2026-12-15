import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import {
  createTenant,
  issueResetKeyForTenantAdmin,
  listTenantStaff,
  listTenants,
  type ResetKey,
  type StaffMember,
  type Tenant,
} from '@/features/admin/adminApi';
import { ErrorNotice } from '@/components/ErrorNotice';
import { ResetKeyModal } from '@/components/ResetKeyModal';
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
 *
 * <p><strong>AND THE TENANT'S ADMINISTRATORS ARE HERE, UNDER THEIR BANK.</strong> The
 * platform tier's reset-key duty is to a bank's ADMINISTRATOR — a platform administrator
 * looks after the banks, and a bank's administrator looks after its own makers and
 * checkers. So the administrator who needs a key from the platform is somebody the
 * platform has to be able to find, and the bank row is where the platform already looks
 * for them. The row expands to show that bank's administrators, and each one carries the
 * action that issues their key.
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

  // THE BANK WHOSE ADMINISTRATORS ARE BEING LOOKED AT.
  //
  // ONE AT A TIME, AND ONLY WHEN ASKED. The platform directory lists every bank, and
  // asking each of them for their staff list the moment the page opens would be a
  // request per bank for a list the administrator did not ask for.
  const [expandedTenantId, setExpandedTenantId] = useState<string | null>(null);

  // THE RESET KEY THE PLATFORM ADMINISTRATOR JUST ISSUED.
  //
  // IT IS HELD IN STATE AND NOWHERE ELSE. Only the hash is stored server-side, so the key
  // exists in readable form in exactly one place: the response that carried it.
  const [issuedResetKey, setIssuedResetKey] = useState<ResetKey | null>(null);

  const tenants = useQuery({
    queryKey: ['platform', 'tenants'],
    queryFn: () => listTenants(),
  });

  // THE TENANT'S STAFF, FETCHED ONLY FOR THE BANK THAT IS OPEN.
  //
  // `enabled` IS FALSE UNTIL A BANK IS EXPANDED, so the query does not run at all until
  // somebody asks for it.
  const tenantStaff = useQuery({
    queryKey: ['platform', 'tenant-staff', expandedTenantId],
    queryFn: () => listTenantStaff(expandedTenantId as string),
    enabled: expandedTenantId !== null,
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

  // THE PASSWORD RESET KEY.
  //
  // THE TENANT IS NAMED IN THE PATH, because naming a tenant is the platform tier's job.
  const issueResetKey = useMutation({
    mutationFn: (target: { clientId: string; userId: string }) =>
      issueResetKeyForTenantAdmin(target.clientId, target.userId),
    onSuccess: (result) => {
      setIssuedResetKey(result);
    },
  });

  const rows: Tenant[] = tenants.data ?? [];

  // THE BANK'S ADMINISTRATORS.
  //
  // ONLY THE TENANT_ADMIN ROWS. The platform tier's duty is to a bank's administrator;
  // the bank's makers and checkers are that bank's own business, and the API refuses the
  // platform administrator on them.
  const tenantAdmins: StaffMember[] = (tenantStaff.data ?? []).filter((member) =>
    member.roles.includes('TENANT_ADMIN'),
  );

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

      {issueResetKey.error ? (
        <ErrorNotice
          error={issueResetKey.error}
          title={t('admin.tenants.resetKeyFailed')}
        />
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
              <th scope="col">
                <span className="sr-only">{t('admin.tenants.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((tenant) => (
              <Fragment key={tenant.id}>
                <tr>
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
                  <td className="text-right">
                    {/*
                      THE DOOR TO THE BANK'S ADMINISTRATORS.

                      <p><strong>WHY IT IS ASKED FOR RATHER THAN SHOWN.</strong> The
                      directory lists every bank, and the platform administrator's job on
                      this page is the directory. The administrators of ONE bank are
                      fetched when that bank is opened, so the page asks the server for
                      one bank at a time instead of one request per bank on every load.
                    */}
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      aria-expanded={expandedTenantId === tenant.id}
                      onClick={() =>
                        setExpandedTenantId((current) =>
                          current === tenant.id ? null : tenant.id,
                        )
                      }
                    >
                      {expandedTenantId === tenant.id
                        ? t('admin.tenants.hideAdministrators')
                        : t('admin.tenants.showAdministrators')}
                    </button>
                  </td>
                </tr>

                {expandedTenantId === tenant.id ? (
                  <tr>
                    <td colSpan={6} className="bg-ink-50">
                      {/*
                        THE BANK'S ADMINISTRATORS.

                        <p><strong>WHY ONLY THE ADMINISTRATORS ARE LISTED.</strong> The
                        platform tier's reset-key duty is to a bank's administrator. The
                        bank's makers and checkers are that bank's own business — the API
                        refuses the platform administrator on them — so listing them here
                        would be offering a look at people the platform does not look
                        after.
                      */}
                      {tenantStaff.isLoading ? (
                        <p className="py-2 text-sm text-ink-600">{t('app.loading')}</p>
                      ) : tenantStaff.error ? (
                        <ErrorNotice
                          error={tenantStaff.error}
                          title={t('admin.tenants.staffLoadFailed')}
                        />
                      ) : tenantAdmins.length === 0 ? (
                        <p className="py-2 text-sm text-ink-600">
                          {t('admin.tenants.noAdministrators')}
                        </p>
                      ) : (
                        <ul className="flex flex-col gap-2">
                          {tenantAdmins.map((administrator) => (
                            <li
                              key={administrator.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink-200 bg-white p-3"
                            >
                              <div>
                                <p className="text-sm font-medium text-ink-900">
                                  {administrator.email}
                                </p>
                                <p className="mt-1 flex flex-wrap gap-1">
                                  {administrator.roles.map((role) => (
                                    <span key={role} className="badge badge--brand">
                                      {role}
                                    </span>
                                  ))}
                                  <span
                                    className={`badge ${
                                      administrator.status === 'ACTIVE'
                                        ? 'badge--success'
                                        : 'badge--danger'
                                    }`}
                                  >
                                    {administrator.status}
                                  </span>
                                </p>
                              </div>

                              {/*
                                THE RESET KEY BUTTON.

                                <p><strong>WHY ONLY FOR AN ACTIVE ADMINISTRATOR.</strong> A
                                deactivated user cannot sign in, so a key that could restore
                                their access would be the opposite of what deactivation is
                                for. The API refuses it too.
                              */}
                              {administrator.status === 'ACTIVE' ? (
                                <button
                                  type="button"
                                  className="btn btn--secondary btn--sm"
                                  disabled={issueResetKey.isPending}
                                  onClick={() =>
                                    issueResetKey.mutate({
                                      clientId: tenant.id,
                                      userId: administrator.id,
                                    })
                                  }
                                >
                                  {t('admin.tenants.generateResetKey')}
                                </button>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
            {rows.length === 0 && !tenants.isLoading ? (
              <tr>
                <td colSpan={6} className="text-center text-ink-500">
                  {t('admin.tenants.empty')}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>

      {/*
        THE RESET KEY MODAL.

        <p><strong>THE KEY IS SHOWN HERE, ONCE.</strong> The API stores the key's hash and
        not the key, so this modal is the one and only moment the key exists in readable
        form.
      */}
      <ResetKeyModal
        isOpen={issuedResetKey !== null}
        onClose={() => setIssuedResetKey(null)}
        resetKey={issuedResetKey}
      />
    </div>
  );
}

export default PlatformTenantsPage;
