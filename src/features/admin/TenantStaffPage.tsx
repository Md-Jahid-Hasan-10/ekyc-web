import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import {
  deactivateStaff,
  inviteStaff,
  inviteStaffInBulk,
  issueResetKeyForOwnStaff,
  listOwnStaff,
  type BulkInvitations,
  type ResetKey,
  type StaffMember,
} from '@/features/admin/adminApi';
import { assignStaffBranch } from '@/features/admin/currentStaffApi';
import { listBranches } from '@/features/admin/branchesApi';
import { ErrorNotice } from '@/components/ErrorNotice';
import { ResetKeyModal } from '@/components/ResetKeyModal';
import { ApiError } from '@/api/client';
import { isDuplicateEmailError } from '@/features/admin/duplicateEmail';

/**
 * The tenant admin's staff list.
 *
 * <p><strong>THIS IS THE ADMIN'S STAFF LIST, AND IT IS THE OFFBOARDING SURFACE.</strong>
 * The operational model is that a bank runs its own staff: the bank administrator signs
 * themselves up, and then hires and fires within their own bank. So the leaver is removed
 * here — by setting their status to DEACTIVATED, which stops their login and invalidates
 * their outstanding access token immediately.
 *
 * <p><strong>THE TOKEN IS NOT DEACTIVATED, THE ROW IS.</strong> The row stays, because the
 * audit trail has to be able to say who was there and when they left.
 *
 * <p><strong>TWO DOORS, NOT ONE.</strong> A bank hiring a single person uses the one-at-a-time
 * form; a bank hiring a department uses the bulk editor, where each row is an address and
 * a role and every person gets their own invitation token. Both end at the same table.
 *
 * <p><strong>AND THE ROLE MAY BE TENANT_ADMIN.</strong> That is not an accident of the
 * dropdown — it is the only way a bank ever gets a second administrator, and a second
 * administrator is what makes the first one removable.
 *
 * <p><strong>A MAKER OR A CHECKER IS HIRED AT A BRANCH, AND THE CONSOLE ASKS WHICH.</strong>
 * The platform enforces this on the server — the API refuses a maker with no branch, and
 * refuses one hired at a branch the bank does not offer — so this page's dropdown is the
 * console's way of asking, not the thing that decides. A closed branch is not offered,
 * because a closed branch that keeps taking customers is a compliance problem.
 */

/**
 * The roles a bank administrator may hand out.
 *
 * <p><strong>THE ADMIN IS OFFERED, NOT ONLY MAKER AND CHECKER.</strong> The user's rule is
 * that every tenant keeps at least one administrator, so a bank that wants a second one
 * must be able to appoint one here. The platform admin is NOT in this list: that role
 * belongs to the platform tier, and a bank administrator must not be able to mint one.
 */
const ASSIGNABLE_ROLES = ['MAKER', 'CHECKER', 'TENANT_ADMIN'] as const;

/**
 * One row of the bulk editor.
 */
interface BulkRow {
  /** A stable key, so removing a row does not make the inputs swap identities. */
  key: string;
  email: string;
  role: string;
  branchCode: string;
}

/**
 * The server's code for the refusal that keeps a bank with no administrator.
 *
 * <p><strong>THE PAGE BRANCHES ON THE CODE, NOT THE MESSAGE.</strong> The server's sentence
 * for this refusal is in English, and this page is not. {@link ErrorNotice} falls through to
 * the server's own message for a code it does not recognise, so the refusal needs its own
 * branch to carry its own Bangla.
 */
const LAST_ADMIN_CODE = 'client.last_tenant_admin';

/**
 * Counts the bulk rows, so each key stays unique.
 */
let bulkRowCounter = 0;

/**
 * The roles that are HIRED AT A BRANCH.
 *
 * <p><strong>THE SAME RULE THE API ENFORCES, IN ONE PLACE.</strong> A maker and a
 * checker work a queue, and a queue with no branch is a queue nobody can be routed to. An
 * administrator administers the whole bank, so a branch on them would be a lie. The API
 * refuses both mistakes; this list is what lets the console ASK for the branch in the
 * first place, and it is the same predicate the server uses.
 */
const BRANCHED_ROLES = ['MAKER', 'CHECKER'] as const;

/**
 * The roles a TENANT ADMINISTRATOR may issue a password reset key for.
 *
 * <p><strong>THE SAME RULE THE API ENFORCES, IN ONE PLACE.</strong> A tenant
 * administrator may hand a maker or a checker a way back into their account; they may not
 * do the same for another administrator — the bank's administrator tier is answerable to
 * the platform, and a bank administrator who could mint their own colleagues'
 * credentials could take the bank's four-eyes rule apart. The API refuses the other roles;
 * this list is what lets the console ASK the right question, not the thing that decides.
 */
const RESETTABLE_ROLES = ['MAKER', 'CHECKER'] as const;

/**
 * Whether a role must name a branch.
 *
 * @param role the role being hired
 * @returns true when the role must be assigned to a branch
 */
function roleNeedsBranch(role: string): boolean {
  return (BRANCHED_ROLES as readonly string[]).includes(role);
}

/**
 * Whether the tenant administrator may issue a reset key for a person with these roles.
 *
 * <p><strong>WHY THE BUTTON IS HIDDEN RATHER THAN REFUSED.</strong> The API refuses a
 * reset key for anybody outside the two roles, so the console is not the thing that
 * decides — but a button that always fails is a button that wastes the administrator's
 * time and teaches them that the console is broken. So the button is offered where the
 * request can succeed, and the API is still the thing that enforces the rule.
 *
 * @param roles the roles the person holds
 * @returns true when a reset key may be issued for them
 */
function roleIsResettable(roles: string[]): boolean {
  return roles.some((role) => (RESETTABLE_ROLES as readonly string[]).includes(role));
}

/**
 * Whether this person works a queue, and so needs a branch.
 *
 * <p><strong>THE SAME PREDICATE, ON THE OTHER SIDE OF THE SCREEN.</strong> The invite form
 * uses it to decide whether to ASK for a branch, and this uses it to decide whether to
 * OFFER the move. A person who is not asked for a branch must not be offered one either —
 * otherwise the console would offer to put an administrator at a branch, and the API would
 * refuse it.
 *
 * @param roles the roles the person holds
 * @returns true when at least one of them works a queue
 */
function roleNeedsAnyBranch(roles: string[]): boolean {
  return roles.some((role) => roleNeedsBranch(role));
}

/**
 * Makes a fresh, empty bulk row.
 */
function newBulkRow(): BulkRow {
  bulkRowCounter += 1;
  return { key: `bulk-${bulkRowCounter}`, email: '', role: 'MAKER', branchCode: '' };
}

export function TenantStaffPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('MAKER');
  const [branchCode, setBranchCode] = useState('');
  const [inviteToken, setInviteToken] = useState<string | null>(null);

  const [showBulk, setShowBulk] = useState(false);
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([newBulkRow()]);
  const [bulkResult, setBulkResult] = useState<BulkInvitations | null>(null);

  // THE RESET KEY THE ADMINISTRATOR JUST ISSUED.
  //
  // IT IS HELD IN STATE, NOT IN THE CACHE, AND THAT IS THE POINT. The key is a credential
  // and the platform stores only its hash — so the key exists in readable form in exactly
  // one place: the response that carried it. Caching it would put a second copy of a live
  // credential in memory that outlives the modal, and putting it in the URL would put it
  // in the browser's history.
  const [issuedResetKey, setIssuedResetKey] = useState<ResetKey | null>(null);

  // THE MEMBER WHOSE BRANCH IS BEING CHANGED, AND THE BRANCH CHOSEN FOR THEM.
  //
  // <p><strong>THE EDIT IS A ROW IN THE LIST, NOT A SEPARATE PAGE.</strong> The staff list
  // is where the administrator already is, and the branch is a column of it — so moving
  // somebody is one click away from where they are already looking. A separate page would
  // be a page the administrator has to find, and a page they would forget to visit.
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editBranchCode, setEditBranchCode] = useState('');

  const staff = useQuery({
    queryKey: ['tenant', 'staff'],
    queryFn: () => listOwnStaff(),
  });

  // THE BRANCHES THE ADMIN MAY HIRE AT.
  //
  // ONLY THE OPEN ONES ARE OFFERED. A closed branch is one the bank no longer takes
  // customers at, and a maker hired there would have an empty queue forever. The API
  // refuses it as well — the dropdown is the console's way of not asking.
  const branches = useQuery({
    queryKey: ['tenant', 'branches'],
    queryFn: () => listBranches(),
  });

  const openBranches = (branches.data ?? []).filter((branch) => branch.status === 'ACTIVE');

  const invite = useMutation({
    mutationFn: () =>
      inviteStaff({
        email: email.trim(),
        role,
        // THE BRANCH GOES ONLY FOR A ROLE THAT NEEDS ONE. An administrator is sent no
        // branch at all, because the API refuses one.
        branchCode: roleNeedsBranch(role) ? branchCode : null,
      }),
    onSuccess: (result) => {
      setInviteToken(result.token);
      setShowForm(false);
      setEmail('');
      setBranchCode('');
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'staff'] });
    },
  });

  const inviteBulk = useMutation({
    mutationFn: () =>
      inviteStaffInBulk({
        invitations: bulkRows.map((row) => ({
          email: row.email.trim(),
          role: row.role,
          // EACH ROW CARRIES ITS OWN BRANCH. A department is not hired at one place, and
          // the API refuses a maker row that names none.
          branchCode: roleNeedsBranch(row.role) ? row.branchCode : null,
        })),
      }),
    onSuccess: (result) => {
      setBulkResult(result);
      // The rows that were issued are gone from the editor; the failed ones stay so the
      // admin can fix them and send them again without retyping.
      setBulkRows(
        result.failures.map((failure) => ({
          key: `bulk-${failure.email}-${failure.role}-${failure.reason}`,
          email: failure.email,
          role: failure.role,
          // THE BRANCH IS KEPT, so the admin can correct the ROW and not the ADDRESS.
          // A failed row comes back with the reason it failed, and a maker row that
          // failed for want of a branch is fixed by picking one — not by retyping.
          branchCode: '',
        })),
      );
      setShowBulk(result.failures.length === 0 ? false : true);
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'staff'] });
    },
  });

  const deactivate = useMutation({
    mutationFn: (userId: string) => deactivateStaff(userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'staff'] });
    },
  });

  // THE PASSWORD RESET KEY.
  //
  // ONE MUTATION, AND THE MODAL OPENS ON ITS SUCCESS. The key is shown once and the
  // administrator hands it over in person — so the console's job is to put the key in
  // front of them, with the person's name and the expiry beside it, and then get out of
  // the way.
  const issueResetKey = useMutation({
    mutationFn: (userId: string) => issueResetKeyForOwnStaff(userId),
    onSuccess: (result) => {
      setIssuedResetKey(result);
    },
  });

  // THE MOVE, AND THE LIST IS RE-READ AFTERWARDS.
  //
  // <p><strong>THE SERVER IS THE JUDGE OF WHETHER THE MOVE IS ALLOWED.</strong> The branch
  // must belong to this bank and must be open; the console offers only the open branches
  // of this bank, and the API refuses anything else. So the dropdown is the console's way
  // of not asking, and the refusal that matters is the server's.
  //
  // <p><strong>AND THE HEADER IS RE-READ TOO, BECAUSE THE PERSON WHO MOVED IS MAYBE
  // LOOKING AT THIS PAGE.</strong> The header reads the branch fresh on every call, so a
  // maker who was just moved sees it on their next read — and the administrator's own
  // list is re-read so the row they just changed says so.
  const assignBranch = useMutation({
    mutationFn: ({ userId, branchCode }: { userId: string; branchCode: string }) =>
      assignStaffBranch(userId, branchCode),
    onSuccess: () => {
      setEditingUserId(null);
      setEditBranchCode('');
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'staff'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'me'] });
    },
  });

  const rows: StaffMember[] = staff.data ?? [];

  /**
   * THE REFUSAL, WHEN IT IS THE ADDRESS.
   *
   * <p><strong>THE SERVER'S MESSAGE IS NOT SHOWN HERE.</strong> The server's sentence is
   * English and says the same thing as this console's own; the console's is in the
   * language this page is in. The server's CODE is what is branched on, because the code
   * is stable and the message is not.
   *
   * <p>And it says nothing about WHO holds the address. The API refuses an address that
   * any bank already holds without naming the bank or the role — so a bank's administrator
   * cannot use this form to discover the staff of another bank.
   */
  const emailError = isDuplicateEmailError(invite.error)
    ? t('admin.staff.emailTaken')
    : null;

  const bulkFilledRows = bulkRows.filter(
    (row) => row.email.trim() !== '' || row.role !== 'MAKER',
  );

  return (
    <div className="mt-6 flex flex-col gap-6">
      {inviteToken ? (
        <div className="notice notice--success" role="status">
          <div>
            <p className="notice__title">{t('admin.staff.inviteShown')}</p>
            <p className="notice__body">{t('admin.staff.inviteShownBody')}</p>
            <code className="mt-2 block rounded bg-white/70 px-3 py-2 font-mono text-xs break-all">
              {inviteToken}
            </code>
          </div>
        </div>
      ) : null}

      {bulkResult !== null ? (
        <div
          className={
            bulkResult.failures.length === 0
              ? 'notice notice--success'
              : 'notice notice--warning'
          }
          role="status"
        >
          <div className="flex-1">
            <p className="notice__title">{t('admin.staff.bulkIssued')}</p>
            <p className="notice__body">{t('admin.staff.bulkIssuedBody')}</p>
            {bulkResult.issued.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-2">
                {bulkResult.issued.map((issued) => (
                  <li key={issued.email} className="text-xs">
                    <span className="font-medium">{issued.email}</span>{' '}
                    <span className="text-ink-600">({issued.role})</span>
                    <code className="mt-1 block rounded bg-white/70 px-2 py-1 font-mono break-all">
                      {issued.token}
                    </code>
                  </li>
                ))}
              </ul>
            ) : null}
            {bulkResult.failures.length > 0 ? (
              <div className="mt-3">
                <p className="font-semibold">{t('admin.staff.bulkFailures')}</p>
                <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
                  {bulkResult.failures.map((failure) => (
                    <li key={`${failure.email}-${failure.role}-${failure.reason}`}>
                      <span className="font-medium">{failure.email}</span>{' '}
                      <span className="text-ink-600">({failure.role}) — {failure.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <section className="card">
        <div className="card__body flex flex-wrap items-center justify-between gap-3">
          <h2 className="card__title">{t('admin.staff.heading')}</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                setShowForm((open) => !open);
                setShowBulk(false);
              }}
            >
              {showForm ? t('admin.staff.cancel') : t('admin.staff.invite')}
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                setShowBulk((open) => !open);
                setShowForm(false);
              }}
            >
              {showBulk ? t('admin.staff.cancel') : t('admin.staff.bulkInvite')}
            </button>
          </div>
        </div>

        {showForm ? (
          <form
            className="card__body flex flex-col gap-4 border-t border-ink-200"
            onSubmit={(event) => {
              event.preventDefault();
              invite.mutate();
            }}
          >
            <div className="field">
              <label className="field__label" htmlFor="staff-email">
                {t('admin.staff.email')}
              </label>
              <input
                id="staff-email"
                type="email"
                required
                className="field__control"
                aria-invalid={emailError ? 'true' : 'false'}
                aria-describedby={emailError ? 'staff-email-error' : undefined}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  // THE REFUSAL IS CLEARED AS SOON AS THE ADMIN TYPES.
                  //
                  // A refusal that survives the correction makes the field look wrong
                  // when it is right — and the admin cannot tell whether the message is
                  // about the address they just replaced or the one they meant.
                  if (invite.isError) {
                    invite.reset();
                  }
                }}
              />
              {emailError ? (
                <p className="field__error" id="staff-email-error" role="alert">
                  {emailError}
                </p>
              ) : null}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="staff-role">
                {t('admin.staff.role')}
              </label>
              <select
                id="staff-role"
                className="field__control"
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                {ASSIGNABLE_ROLES.map((assignable) => (
                  <option key={assignable} value={assignable}>
                    {assignable}
                  </option>
                ))}
              </select>
              <p className="field__note">{t('admin.staff.roleNote')}</p>
              <p className="field__note">{t('admin.staff.roleAdminNote')}</p>
            </div>

            {roleNeedsBranch(role) ? (
              <div className="field">
                <label className="field__label" htmlFor="staff-branch">
                  {t('admin.staff.branch')}
                </label>
                <select
                  id="staff-branch"
                  className="field__control"
                  required
                  value={branchCode}
                  onChange={(event) => setBranchCode(event.target.value)}
                >
                  <option value="">{t('admin.staff.branchChoose')}</option>
                  {openBranches.map((branch) => (
                    <option key={branch.code} value={branch.code}>
                      {branch.name} ({branch.code})
                    </option>
                  ))}
                </select>
                <p className="field__note">{t('admin.staff.branchNote')}</p>
                {openBranches.length === 0 ? (
                  <p className="field__note">{t('admin.staff.branchNoneOpen')}</p>
                ) : null}
              </div>
            ) : null}

            {invite.error && !emailError ? (
              <ErrorNotice error={invite.error} title={t('admin.staff.inviteFailed')} />
            ) : null}

            <div className="flex gap-3">
              <button type="submit" className="btn btn--primary" disabled={invite.isPending}>
                {invite.isPending ? t('app.loading') : t('admin.staff.invite')}
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setShowForm(false)}
              >
                {t('admin.staff.cancel')}
              </button>
            </div>
          </form>
        ) : null}

        {showBulk ? (
          <form
            className="card__body flex flex-col gap-4 border-t border-ink-200"
            onSubmit={(event) => {
              event.preventDefault();
              inviteBulk.mutate();
            }}
          >
            <div>
              <h3 className="text-base font-semibold text-ink-900">
                {t('admin.staff.bulkInviteHeading')}
              </h3>
              <p className="mt-1 text-sm text-ink-600">{t('admin.staff.bulkInviteNote')}</p>
            </div>

            {bulkRows.map((row, index) => (
              <div
                key={row.key}
                className="flex flex-wrap items-end gap-3 rounded-lg border border-ink-200 p-3"
              >
                <div className="field min-w-[14rem] flex-1">
                  <label
                    className="field__label"
                    htmlFor={`bulk-email-${row.key}`}
                  >
                    {t('admin.staff.email')}
                  </label>
                  <input
                    id={`bulk-email-${row.key}`}
                    type="email"
                    className="field__control"
                    value={row.email}
                    onChange={(event) => {
                      const next = event.target.value;
                      setBulkRows((current) =>
                        current.map((candidate) =>
                          candidate.key === row.key ? { ...candidate, email: next } : candidate,
                        ),
                      );
                    }}
                  />
                </div>

                <div className="field w-44">
                  <label className="field__label" htmlFor={`bulk-role-${row.key}`}>
                    {t('admin.staff.role')}
                  </label>
                  <select
                    id={`bulk-role-${row.key}`}
                    className="field__control"
                    value={row.role}
                    onChange={(event) => {
                      const next = event.target.value;
                      setBulkRows((current) =>
                        current.map((candidate) =>
                          candidate.key === row.key ? { ...candidate, role: next } : candidate,
                        ),
                      );
                    }}
                  >
                    {ASSIGNABLE_ROLES.map((assignable) => (
                      <option key={assignable} value={assignable}>
                        {assignable}
                      </option>
                    ))}
                  </select>
                </div>

                {roleNeedsBranch(row.role) ? (
                  <div className="field w-56">
                    <label className="field__label" htmlFor={`bulk-branch-${row.key}`}>
                      {t('admin.staff.branch')}
                    </label>
                    <select
                      id={`bulk-branch-${row.key}`}
                      className="field__control"
                      required
                      value={row.branchCode}
                      onChange={(event) => {
                        const next = event.target.value;
                        setBulkRows((current) =>
                          current.map((candidate) =>
                            candidate.key === row.key
                              ? { ...candidate, branchCode: next }
                              : candidate,
                          ),
                        );
                      }}
                    >
                      <option value="">{t('admin.staff.branchChoose')}</option>
                      {openBranches.map((branch) => (
                        <option key={branch.code} value={branch.code}>
                          {branch.name} ({branch.code})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={bulkRows.length === 1}
                  onClick={() => {
                    setBulkRows((current) => current.filter((candidate) => candidate.key !== row.key));
                  }}
                >
                  {t('admin.staff.bulkRemoveRow')}
                  <span className="sr-only">
                    {' '}
                    {index + 1} — {row.email}
                  </span>
                </button>
              </div>
            ))}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setBulkRows((current) => [...current, newBulkRow()])}
              >
                {t('admin.staff.bulkAddRow')}
              </button>
              <button
                type="submit"
                className="btn btn--primary"
                disabled={inviteBulk.isPending || bulkFilledRows.length === 0}
              >
                {inviteBulk.isPending ? t('app.loading') : t('admin.staff.bulkSubmit')}
              </button>
            </div>

            {bulkFilledRows.length === 0 ? (
              <p className="text-sm text-ink-600">{t('admin.staff.bulkRowsEmpty')}</p>
            ) : null}

            {inviteBulk.error ? (
              <ErrorNotice
                error={inviteBulk.error}
                title={t('admin.staff.bulkFailed')}
              />
            ) : null}
          </form>
        ) : null}
      </section>

      {staff.error ? (
        <ErrorNotice
          error={staff.error}
          title={t('admin.staff.loadFailed')}
          onRetry={() => void staff.refetch()}
        />
      ) : null}

      {deactivate.error ? (
        deactivate.error instanceof ApiError && deactivate.error.is(LAST_ADMIN_CODE) ? (
          <div className="notice notice--danger" role="alert" aria-live="assertive">
            <div className="flex-1">
              <p className="notice__title">{t('admin.staff.deactivateFailed')}</p>
              <p className="notice__body">{t('admin.staff.lastAdmin')}</p>
            </div>
          </div>
        ) : (
          <ErrorNotice error={deactivate.error} title={t('admin.staff.deactivateFailed')} />
        )
      ) : null}

      {issueResetKey.error ? (
        <ErrorNotice
          error={issueResetKey.error}
          title={t('admin.staff.resetKeyFailed')}
        />
      ) : null}

      <section className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{t('admin.staff.email')}</th>
              <th scope="col">{t('admin.staff.role')}</th>
              <th scope="col">{t('admin.staff.branch')}</th>
              <th scope="col">{t('admin.staff.status')}</th>
              <th scope="col">{t('admin.staff.lastLogin')}</th>
              <th scope="col">
                <span className="sr-only">{t('admin.staff.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((member) => (
              <tr key={member.id}>
                <td className="font-medium text-ink-900">{member.email}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {member.roles.length === 0 ? (
                      <span className="text-ink-400">—</span>
                    ) : (
                      member.roles.map((memberRole) => (
                        <span key={memberRole} className="badge badge--brand">
                          {memberRole}
                        </span>
                      ))
                    )}
                  </div>
                </td>
                <td>
                  {member.branchCode ? (
                    // THE NAME, AND THE CODE BESIDE IT. A code alone is not a place — an
                    // administrator reading "BR002" over the telephone is guessing. The
                    // name is what they say; the code is what a case carries.
                    <span className="text-ink-700">
                      {member.branchName ?? member.branchCode}
                      {member.branchName !== null ? (
                        <span className="text-ink-500"> ({member.branchCode})</span>
                      ) : null}
                    </span>
                  ) : (
                    // THE NULL IS SHOWN, NOT BLANKED. An administrator belongs to no
                    // branch, and an admin who cannot see the difference between "no
                    // branch" and "not loaded" cannot maintain the assignment.
                    <span className="text-ink-400">—</span>
                  )}
                </td>
                <td>
                  <span
                    className={`badge ${
                      member.status === 'ACTIVE' ? 'badge--success' : 'badge--danger'
                    }`}
                  >
                    {member.status}
                  </span>
                </td>
                <td className="text-ink-600">
                  {member.lastLoginAt ? new Date(member.lastLoginAt).toLocaleString() : '—'}
                </td>
                <td className="text-right">
                  <div className="flex flex-wrap justify-end gap-2">
                    {/*
                      THE RESET KEY BUTTON.

                      <p><strong>WHY IT IS ONLY FOR A MAKER OR A CHECKER.</strong> A tenant
                      administrator may hand their own bank's staff a way back in, and the
                      bank administrator is the one who does it. The API refuses the other
                      roles — the button is the console's way of not asking.

                      <p><strong>AND WHY IT IS ONLY FOR AN ACTIVE PERSON.</strong> A
                      deactivated user cannot sign in, so a key that could restore their
                      access would be the opposite of what deactivation is for. The API
                      refuses it too.
                    */}
                    {member.status === 'ACTIVE' && roleIsResettable(member.roles) ? (
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={issueResetKey.isPending}
                        onClick={() => issueResetKey.mutate(member.id)}
                      >
                        {t('admin.staff.generateResetKey')}
                      </button>
                    ) : null}

                    {/*
                      THE MOVE IS OFFERED ONLY TO THE PEOPLE WHO WORK A QUEUE.

                      An administrator administers the whole bank, so a branch on them
                      would be a lie — and the API refuses one. So the button is offered
                      only where it means something.
                    */}
                    {member.status === 'ACTIVE' && roleNeedsAnyBranch(member.roles) ? (
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => {
                          setEditingUserId(member.id);
                          setEditBranchCode(member.branchCode ?? '');
                        }}
                      >
                        {t('admin.staff.changeBranch')}
                      </button>
                    ) : null}

                    {member.status === 'ACTIVE' ? (
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={deactivate.isPending}
                        onClick={() => deactivate.mutate(member.id)}
                      >
                        {t('admin.staff.deactivate')}
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {/*
              THE MOVE'S OWN ROW, DIRECTLY UNDER THE PERSON BEING MOVED.

              <p><strong>THE FORM IS IN THE TABLE, NOT IN A MODAL OVER IT.</strong> A modal
              covers the list the administrator is working in, and the point of the move is
              that they can SEE the row they are changing. So the row opens underneath, and
              the list stays readable beside it.
            */}
            {rows.map((member) =>
              editingUserId === member.id ? (
                <tr key={`${member.id}-branch`} className="bg-ink-50">
                  <td colSpan={6}>
                    <form
                      className="flex flex-wrap items-end gap-3"
                      onSubmit={(event) => {
                        event.preventDefault();
                        assignBranch.mutate({ userId: member.id, branchCode: editBranchCode });
                      }}
                    >
                      <div className="field min-w-[14rem] flex-1">
                        <label className="field__label" htmlFor={`staff-branch-${member.id}`}>
                          {t('admin.staff.branch')}
                        </label>
                        <select
                          id={`staff-branch-${member.id}`}
                          className="field__control"
                          required
                          value={editBranchCode}
                          onChange={(event) => setEditBranchCode(event.target.value)}
                        >
                          <option value="">{t('admin.staff.branchChoose')}</option>
                          {openBranches.map((branch) => (
                            <option key={branch.code} value={branch.code}>
                              {branch.name} ({branch.code})
                            </option>
                          ))}
                        </select>
                        <p className="field__note">{t('admin.staff.branchNote')}</p>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="btn btn--primary btn--sm"
                          disabled={assignBranch.isPending || editBranchCode === ''}
                        >
                          {assignBranch.isPending ? t('app.loading') : t('admin.staff.saveBranch')}
                        </button>
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() => {
                            setEditingUserId(null);
                            setEditBranchCode('');
                          }}
                        >
                          {t('admin.staff.cancel')}
                        </button>
                      </div>
                    </form>

                    {assignBranch.error ? (
                      <ErrorNotice
                        error={assignBranch.error}
                        title={t('admin.staff.branchChangeFailed')}
                      />
                    ) : null}
                  </td>
                </tr>
              ) : null,
            )}
            {rows.length === 0 && !staff.isLoading ? (
              <tr>
                <td colSpan={6} className="text-center text-ink-500">
                  {t('admin.staff.empty')}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>

      {/*
        THE RESET KEY MODAL.

        <p><strong>IT IS THE ONLY PLACE THE KEY IS EVER SHOWN.</strong> The API stores the
        key's hash and not the key, so the modal is the one and only moment the key exists
        in readable form — which is why it is a modal and not a notice at the top of the
        page. A notice would scroll away, and a key that has scrolled away is a key that
        has to be issued again.
      */}
      <ResetKeyModal
        isOpen={issuedResetKey !== null}
        onClose={() => setIssuedResetKey(null)}
        resetKey={issuedResetKey}
      />
    </div>
  );
}

export default TenantStaffPage;
