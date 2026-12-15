import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import {
  activateTenant,
  createTenant,
  deactivateTenant,
  deleteTenant,
  issueResetKeyForTenantAdmin,
  listTenantStaff,
  listTenants,
  type ResetKey,
  type StaffMember,
  type Tenant,
} from '@/features/admin/adminApi';
import { ErrorNotice } from '@/components/ErrorNotice';
import { Modal } from '@/components/Modal';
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

  // THE BANK WHOSE STANDING IS ABOUT TO CHANGE, AND THE DIRECTION.
  //
  // THE DIRECTION IS PART OF THE STATE, not a boolean, because "about to deactivate" and
  // "about to activate" are two different sentences with two different consequences, and
  // the dialog has to say the right one. A single boolean would make the dialog's text a
  // guess.
  const [standingChange, setStandingChange] = useState<{
    tenant: Tenant;
    action: 'deactivate' | 'activate';
  } | null>(null);

  // THE BANK WHOSE STANDING WAS CHANGED, FOR THE SUCCESS NOTICE.
  //
  // IT IS THE BANK'S NAME, NOT ITS ID. A notice that names a uuid tells the administrator
  // nothing they can act on.
  const [standingChanged, setStandingChanged] = useState<{ name: string; action: 'deactivate' | 'activate' } | null>(
    null,
  );

  // THE BANK THAT IS ABOUT TO BE ERASED.
  //
  // IT IS A SEPARATE STATE FROM THE STANDING CHANGE, AND THAT IS THE POINT. Deactivation
  // and erasure are different operations with different consequences, and a dialog whose
  // wording is chosen by a flag is a dialog whose wording can be wrong. Two separate
  // dialogs means two separate sets of sentences, each written for its own operation.
  const [deleteTarget, setDeleteTarget] = useState<Tenant | null>(null);

  // THE NAME THE ADMINISTRATOR HAS TYPED INTO THE CONFIRMATION FIELD.
  //
  // IT IS KEPT SEPARATE FROM THE TENANT SO THAT IT CAN BE COMPARED AGAINST THE TENANT'S
  // NAME — and so that the comparison is a comparison of what was TYPED with what is
  // STORED, not a flag that something set somewhere else.
  const [deleteConfirmName, setDeleteConfirmName] = useState('');

  // THE BANK THAT WAS ERASED, FOR THE SUCCESS NOTICE.
  //
  // IT IS THE BANK'S NAME, NOT ITS ID. A notice that names a uuid tells the administrator
  // nothing they can act on — and the row is gone, so the name is all that is left of it.
  const [deletedTenant, setDeletedTenant] = useState<{ name: string } | null>(null);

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

  /*
    THE BANK'S STANDING.

    <p><strong>ONE MUTATION FOR BOTH DIRECTIONS.</strong> "Deactivate" and "activate" are
    one operation with two values, and two mutations would have to agree about when the
    dialog closes, when the notice appears and when the list is re-read. So there is one
    mutation and the direction travels with it.

    <p><strong>THE LIST IS RE-READ FROM THE SERVER, NOT PATCHED LOCALLY.</strong> The
    response carries the tenant, so the badge could be updated in place — but the SERVER's
    answer is the one that matters, and a locally-patched list is a list that can disagree
    with the database. The query is invalidated and the server's own rows are read back.
  */
  const changeStanding = useMutation({
    mutationFn: (target: { tenant: Tenant; action: 'deactivate' | 'activate' }) =>
      target.action === 'deactivate'
        ? deactivateTenant(target.tenant.id)
        : activateTenant(target.tenant.id),
    onSuccess: (_result, target) => {
      setStandingChange(null);
      setStandingChanged({ name: target.tenant.name, action: target.action });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'tenants'] });
    },
  });

  /*
    THE ERASURE.

    <p><strong>ONE MUTATION, AND THE TYPED NAME GOES WITH IT.</strong> The name the
    administrator typed is part of the request, because the SERVER enforces it — a
    request with the wrong name is refused and the bank survives. The console's disabled
    confirm button is a convenience; this is the guarantee.

    <p><strong>THE LIST IS RE-READ FROM THE SERVER, NOT PATCHED LOCALLY.</strong> The
    erased bank is gone from the database, so the server's own rows are the truth. The
    query is invalidated and the list is read back — which also removes the row for a
    bank the server erased even if the console was showing something else.

    <p><strong>AND A REFUSAL LEAVES THE DIALOG OPEN.</strong> The administrator can read
    what the server said and try again.
  */
  const erase = useMutation({
    mutationFn: (target: { tenant: Tenant; confirmName: string }) =>
      deleteTenant(target.tenant.id, target.confirmName),
    onSuccess: (_result, target) => {
      setDeleteTarget(null);
      setDeleteConfirmName('');
      setDeletedTenant({ name: target.tenant.name });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'tenants'] });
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

      {/*
        THE SUCCESS NOTICE.

        <p><strong>IT NAMES THE BANK.</strong> A notice that says "the bank was
        deactivated" tells the administrator that something happened and not to what. The
        bank's name is in it, because the administrator is about to go and tell somebody.
      */}
      {standingChanged ? (
        <div className="notice notice--success" role="status">
          <div>
            <p className="notice__title">
              {standingChanged.action === 'deactivate'
                ? t('admin.tenants.deactivatedTitle')
                : t('admin.tenants.activatedTitle')}
            </p>
            <p className="notice__body">
              {standingChanged.action === 'deactivate'
                ? t('admin.tenants.deactivatedBody', { name: standingChanged.name })
                : t('admin.tenants.activatedBody', { name: standingChanged.name })}
            </p>
          </div>
        </div>
      ) : null}

      {/*
        THE ERASURE NOTICE.

        <p><strong>IT NAMES THE BANK, AND IT SAYS WHAT HAPPENED.</strong> The bank is
        gone, so the name is all that is left of it — and the administrator is about to go
        and tell somebody. A notice that said "a bank was deleted" would leave them
        wondering which one.
      */}
      {deletedTenant ? (
        <div className="notice notice--success" role="status">
          <div>
            <p className="notice__title">{t('admin.tenants.deletedTitle')}</p>
            <p className="notice__body">
              {t('admin.tenants.deletedBody', { name: deletedTenant.name })}
            </p>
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
                    {/*
                      THE STANDING BADGE.

                      <p><strong>THE RAW ENUM NEVER REACHES THE SCREEN.</strong> The
                      database says SUSPENDED; a bank administrator reads "Deactivated".
                      Printing the enum would put an implementation detail in front of the
                      person who has to act on it.
                    */}
                    <span
                      className={`badge ${
                        tenant.status === 'ACTIVE' ? 'badge--success' : 'badge--warning'
                      }`}
                    >
                      {tenant.status === 'ACTIVE'
                        ? t('admin.tenants.statusActive')
                        : t('admin.tenants.statusDeactivated')}
                    </span>
                  </td>
                  <td>{tenant.contactEmail ?? '—'}</td>
                  <td className="font-mono text-xs text-ink-500">{tenant.id}</td>
                  <td className="text-right">
                    <div className="flex flex-wrap justify-end gap-2">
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

                      {/*
                        THE STANDING BUTTON.

                        <p><strong>ONE BUTTON, LABELLED WITH THE ACT.</strong> A bank that
                        is in service offers "Deactivate"; a bank that is out of service
                        offers "Activate". A button labelled with the STATE would have to
                        change meaning when the state changed, and a two-button cell would
                        offer an administrator the one action that is already true.

                        <p><strong>AND DEACTIVATION IS NOT THE DANGEROUS ONE.</strong> It
                        preserves everything and is reversible, so it gets the SECONDARY
                        styling — a red button would train administrators to click the red
                        button, and the red button is the one that is simply undone by
                        pressing "Activate" again.
                      */}
                      <button
                        type="button"
                        className={`btn btn--sm ${
                          tenant.status === 'ACTIVE' ? 'btn--secondary' : 'btn--primary'
                        }`}
                        disabled={changeStanding.isPending}
                        onClick={() =>
                          setStandingChange({
                            tenant,
                            action: tenant.status === 'ACTIVE' ? 'deactivate' : 'activate',
                          })
                        }
                      >
                        {tenant.status === 'ACTIVE'
                          ? t('admin.tenants.deactivate')
                          : t('admin.tenants.activate')}
                      </button>

                      {/*
                        THE DELETE BUTTON.

                        <p><strong>IT IS NOT OFFERED FOR THE PLATFORM TENANT.</strong> The
                        server refuses to erase the platform tenant — it holds the platform
                        administrator's own account — and offering a button that is known to
                        fail would teach administrators that this page's buttons do not
                        always work.

                        <p><strong>AND IT IS THE ONLY RED BUTTON ON THIS PAGE.</strong> The
                        page has exactly one irreversible action on it, and the danger
                        styling is reserved for it. Deactivation gets the secondary
                        styling because it is undone by pressing "Activate" again; this one
                        is not undone by anything.
                      */}
                      {!tenant.isPlatform ? (
                        <button
                          type="button"
                          className="btn btn--danger btn--sm"
                          disabled={erase.isPending}
                          onClick={() => {
                            setDeleteTarget(tenant);
                            setDeleteConfirmName('');
                            erase.reset();
                          }}
                        >
                          {t('admin.tenants.delete')}
                        </button>
                      ) : null}
                    </div>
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

      {/*
        THE CONFIRMATION DIALOG.

        <p><strong>THE CONSEQUENCE IS STATED FOR THE PEOPLE, NOT FOR THE ROW.</strong> An
        administrator's question is not "what does the row say" — it is "what happens to
        the people". So the dialog says that the staff still sign in, still work the cases
        in their queue, and cannot start a new journey. A dialog that said only "are you
        sure?" would be a dialog that answered a question nobody asked.

        <p><strong>AND THE CONFIRM BUTTON'S NAME IS NOT THE ROW BUTTON'S NAME.</strong> If
        both were called "Deactivate", the page would carry two buttons with the same
        accessible name, and a reader looking for one of them would find two. So the
        dialog's button is called "Deactivate bank" and the row's is called "Deactivate".

        <p><strong>THE REFUSAL IS INSIDE THE DIALOG.</strong> A failure has to be next to
        the button the administrator pressed, and the dialog has to stay open so the
        change can be tried again. A refusal that closed the dialog would throw away the
        context of what went wrong.
      */}
      <Modal
        isOpen={standingChange !== null}
        onClose={() => setStandingChange(null)}
        title={
          standingChange?.action === 'activate'
            ? t('admin.tenants.activateTitle')
            : t('admin.tenants.deactivateTitle')
        }
      >
        {standingChange === null ? null : (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-ink-700">{t('admin.tenants.confirmBody')}</p>

            <p className="notice notice--warning" role="note">
              {standingChange.action === 'activate'
                ? t('admin.tenants.activateConsequence')
                : t('admin.tenants.deactivateConsequence')}
            </p>

            {changeStanding.error ? (
              <ErrorNotice
                error={changeStanding.error}
                title={t('admin.tenants.statusChangeFailed')}
              />
            ) : null}

            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setStandingChange(null)}
              >
                {t('admin.tenants.cancel')}
              </button>
              <button
                type="button"
                className={`btn ${
                  standingChange.action === 'activate' ? 'btn--primary' : 'btn--secondary'
                }`}
                disabled={changeStanding.isPending}
                onClick={() =>
                  changeStanding.mutate({
                    tenant: standingChange.tenant,
                    action: standingChange.action,
                  })
                }
              >
                {changeStanding.isPending
                  ? t('app.loading')
                  : standingChange.action === 'activate'
                    ? t('admin.tenants.confirmActivate')
                    : t('admin.tenants.confirmDeactivate')}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/*
        THE ERASURE DIALOG.

        <p><strong>IT IS A SECOND, SEPARATE DIALOG, NOT A FLAG ON THE FIRST ONE.</strong>
        Deactivation and erasure are different operations, and a dialog whose wording is
        chosen by a flag is a dialog whose wording can be wrong. Two dialogs means two
        sets of sentences, each written for its own operation — and the erase dialog
        carries the irreversible-operation warning that the deactivate dialog must not.

        <p><strong>THE CONFIRM BUTTON STAYS DISABLED UNTIL THE NAME MATCHES.</strong> The
        administrator has to type the bank's exact name. A confirmation button is clicked
        without being read; typing a name is not. And the server enforces the same rule, so
        a direct API call without the right name is refused and the bank survives — the
        disabled button is a convenience, not the guarantee.

        <p><strong>THE COMPARISON IS EXACT AND IT IS TRIMMED.</strong> Case-sensitive, and
        with the surrounding whitespace removed — because a name typed with a trailing
        space is the same name, and refusing it would teach the administrator that the
        rule is arbitrary.

        <p><strong>THE BUTTON'S NAME IS NOT THE ROW BUTTON'S NAME.</strong> If both were
        called "Delete", the page would carry two buttons with the same accessible name,
        and a reader looking for one of them would find two.

        <p><strong>THE REFUSAL IS INSIDE THE DIALOG.</strong> A failure has to be next to
        the button that was pressed, and the dialog has to stay open so the erasure can be
        tried again.
      */}
      <Modal
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={t('admin.tenants.deleteTitle')}
      >
        {deleteTarget === null ? null : (
          <div className="flex flex-col gap-4">
            {/*
              THE WARNING. It is stated in full, and it lists what is about to stop
              existing — because "Delete" is a word people click without reading.
            */}
            <div className="notice notice--danger" role="alert">
              <p className="notice__title">{t('admin.tenants.deleteWarning')}</p>
              <p className="notice__body">{t('admin.tenants.deleteWarningBody')}</p>
            </div>

            <p className="text-sm text-ink-700">
              <span className="font-medium text-ink-900">{deleteTarget.name}</span>
            </p>

            <div className="field">
              <label className="field__label" htmlFor="tenant-delete-confirm">
                {t('admin.tenants.deleteConfirmPrompt')}
              </label>
              <input
                id="tenant-delete-confirm"
                type="text"
                autoComplete="off"
                className="field__control"
                placeholder={t('admin.tenants.deleteConfirmPlaceholder')}
                value={deleteConfirmName}
                aria-invalid={
                  deleteConfirmName.trim() !== deleteTarget.name ? 'true' : 'false'
                }
                onChange={(event) => {
                  setDeleteConfirmName(event.target.value);
                  // THE REFUSAL IS CLEARED AS SOON AS THE ADMINISTRATOR TYPES.
                  //
                  // A refusal that survives the correction makes the field look wrong when
                  // it is right, and the administrator cannot tell whether the message is
                  // about the name they just replaced or the one they meant.
                  if (erase.isError) {
                    erase.reset();
                  }
                }}
              />
              {deleteConfirmName.trim() !== '' &&
              deleteConfirmName.trim() !== deleteTarget.name ? (
                <p className="field__note">{t('admin.tenants.deleteConfirmMismatch')}</p>
              ) : null}
            </div>

            {erase.error ? (
              <ErrorNotice error={erase.error} title={t('admin.tenants.deleteFailed')} />
            ) : null}

            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setDeleteTarget(null)}
              >
                {t('admin.tenants.cancel')}
              </button>
              <button
                type="button"
                className="btn btn--danger"
                disabled={
                  erase.isPending ||
                  deleteConfirmName.trim() !== deleteTarget.name
                }
                onClick={() =>
                  erase.mutate({
                    tenant: deleteTarget,
                    confirmName: deleteConfirmName.trim(),
                  })
                }
              >
                {erase.isPending ? t('app.loading') : t('admin.tenants.confirmDelete')}
              </button>
            </div>

            <p className="text-xs text-ink-500">{t('admin.tenants.deleteIrreversible')}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default PlatformTenantsPage;
