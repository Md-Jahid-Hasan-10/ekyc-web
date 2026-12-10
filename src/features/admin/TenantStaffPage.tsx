import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import {
  deactivateStaff,
  inviteStaff,
  listOwnStaff,
  type StaffMember,
} from '@/features/admin/adminApi';
import { ErrorNotice } from '@/components/ErrorNotice';

/**
 * The tenant admin's staff list.
 *
 * <p><strong>THIS IS THE ADMIN'S STAFF LIST, AND IT IS THE OFFBOARDING SURFACE.</strong>
 * The operational model is that a bank runs its own staff: the platform admin onboards the
 * bank, and the bank's admin hires and fires within it. So the leaver is removed here —
 * by setting their status to DEACTIVATED, which stops their login and invalidates their
 * outstanding access token immediately.
 *
 * <p><strong>THE TOKEN IS NOT DEACTIVATED, THE ROW IS.</strong> The row stays, because the
 * audit trail has to be able to say who was there and when they left.
 */
export function TenantStaffPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('MAKER');
  const [inviteToken, setInviteToken] = useState<string | null>(null);

  const staff = useQuery({
    queryKey: ['tenant', 'staff'],
    queryFn: () => listOwnStaff(),
  });

  const invite = useMutation({
    mutationFn: () => inviteStaff({ email: email.trim(), role }),
    onSuccess: (result) => {
      setInviteToken(result.token);
      setShowForm(false);
      setEmail('');
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'staff'] });
    },
  });

  const deactivate = useMutation({
    mutationFn: (userId: string) => deactivateStaff(userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'staff'] });
    },
  });

  const rows: StaffMember[] = staff.data ?? [];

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

      <section className="card">
        <div className="card__body flex flex-wrap items-center justify-between gap-3">
          <h2 className="card__title">{t('admin.staff.heading')}</h2>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setShowForm((open) => !open)}
          >
            {showForm ? t('admin.staff.cancel') : t('admin.staff.invite')}
          </button>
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
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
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
                <option value="MAKER">MAKER</option>
                <option value="CHECKER">CHECKER</option>
              </select>
              <p className="field__note">{t('admin.staff.roleNote')}</p>
            </div>

            {invite.error ? (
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
      </section>

      {staff.error ? (
        <ErrorNotice
          error={staff.error}
          title={t('admin.staff.loadFailed')}
          onRetry={() => void staff.refetch()}
        />
      ) : null}

      {deactivate.error ? (
        <ErrorNotice error={deactivate.error} title={t('admin.staff.deactivateFailed')} />
      ) : null}

      <section className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{t('admin.staff.email')}</th>
              <th scope="col">{t('admin.staff.role')}</th>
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
                </td>
              </tr>
            ))}
            {rows.length === 0 && !staff.isLoading ? (
              <tr>
                <td colSpan={5} className="text-center text-ink-500">
                  {t('admin.staff.empty')}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export default TenantStaffPage;
