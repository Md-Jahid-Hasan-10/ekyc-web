import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import {
  BRANCH_IN_USE_CODE,
  closeBranch,
  listBranches,
  openBranch,
  saveBranch,
  type Branch,
} from '@/features/admin/branchesApi';
import { ErrorNotice } from '@/components/ErrorNotice';
import { ApiError } from '@/api/client';

/**
 * THE BANK ADMINISTRATOR'S BRANCHES.
 *
 * <p><strong>THE BRANCHES ARE A TABLE, AND THE ADMINISTRATOR OWNS IT.</strong> A branch is
 * a place the bank takes customers at. Which places those are is the bank's own decision,
 * so the branches are read from the table at the moment the console is opened — not from
 * the tenant's published configuration, where they used to live and where they were pinned
 * with everything else.
 *
 * <p><strong>THE PINNING WAS THE BUG THIS REPLACES.</strong> A branch the bank closed
 * today kept being offered to every customer whose journey had already started, because
 * their session reads the version it pinned. A closed branch that keeps taking customers
 * is a compliance problem, not a cosmetic one. So the list is live.
 *
 * <p><strong>AND THE SERVER IS THE AUTHORITY, AND THIS PAGE IS NOT THE JUDGE.</strong> A
 * maker who called the API directly would be refused with a 403 — the gate reads the
 * stored role rows, so a revoked administrator role stops working at once rather than
 * when the token expires. This page is the convenience; the server is the enforcement.
 *
 * <p><strong>CLOSING IS NOT DELETING, AND THE PAGE SAYS SO.</strong> A closed branch stops
 * being offered to customers and stays in the record — the cases carry its code, and staff
 * may be assigned to it. A console that implied a close was a delete would be telling the
 * admin something untrue.
 *
 * <p><strong>AND A BRANCH WITH STAFF ON IT MAY NOT BE CLOSED.</strong> The maker assigned
 * to it would have nothing to work on. The server refuses with
 * {@link BRANCH_IN_USE_CODE}, and the page explains it in the bank's own words rather
 * than showing the server's English sentence.
 */

/**
 * The status of an open branch.
 */
const ACTIVE = 'ACTIVE';

/**
 * The draft of a branch being edited.
 */
interface Draft {
  /**
   * Whether the branch ALREADY EXISTS.
   *
   * <p><strong>THIS IS A FLAG, NOT A DERIVATION, AND IT MATTERS.</strong> The obvious way
   * to say "the code is locked" is {@code readOnly={code !== ''}} — but that is also true
   * for a brand-new branch the admin is halfway through typing, and an input that turns
   * read-only after its first character accepts exactly ONE character. The admin types
   * "BRANCH-009" and gets "B". So the flag says whether the branch exists, which is the
   * thing that is actually being asked.</p>
   */
  existing: boolean;
  /** The branch's code. Empty for a branch that does not exist yet. */
  code: string;
  /** The branch's name, in Bangla. */
  name: string;
  /** The branch's English name. */
  nameEn: string;
  /** The district. */
  district: string;
}

/**
 * An empty draft, for a branch that does not exist yet.
 */
function emptyDraft(): Draft {
  return { existing: false, code: '', name: '', nameEn: '', district: '' };
}

export function BranchesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  /**
   * The branch being edited, or null when the page is not editing one.
   *
   * <p><strong>NULL MEANS "NOT EDITING", NOT "NO BRANCH".</strong> The list and the form
   * are on the same page, so the form is a panel that is either open or closed.
   */
  const [draft, setDraft] = useState<Draft | null>(null);

  /**
   * The code of the branch that was just closed, so the page can say which one.
   */
  const [closed, setClosed] = useState<string | null>(null);

  const branches = useQuery({
    queryKey: ['tenant', 'branches'],
    queryFn: () => listBranches(),
  });

  const rows = branches.data ?? [];

  /**
   * Reloads the list, which is what every mutation does when it succeeds.
   *
   * <p><strong>THE LIST IS RE-READ FROM THE SERVER, NOT PATCHED LOCALLY.</strong> The
   * server may have refused part of a change, and a list the console patched itself could
   * show a state the server never agreed to.
   */
  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['tenant', 'branches'] });
  }

  const save = useMutation({
    mutationFn: (input: { draft: Draft; editing: boolean }) =>
      input.editing
        ? saveBranch(input.draft.code, {
            name: input.draft.name,
            nameEn: input.draft.nameEn || null,
            district: input.draft.district || null,
          })
        : saveBranch(input.draft.code, {
            name: input.draft.name,
            nameEn: input.draft.nameEn || null,
            district: input.draft.district || null,
            status: ACTIVE,
          }),
    onSuccess: () => {
      setDraft(null);
      refresh();
    },
  });

  const close = useMutation({
    mutationFn: (code: string) => closeBranch(code),
    onSuccess: (branch) => {
      setClosed(branch.code);
      refresh();
    },
  });

  const reopen = useMutation({
    mutationFn: (code: string) => openBranch(code),
    onSuccess: () => {
      setClosed(null);
      refresh();
    },
  });

  /**
   * The refusal the server sent, in the bank's own words.
   *
   * <p><strong>THE BRANCH-IN-USE REFUSAL GETS ITS OWN SENTENCE.</strong> The server's
   * message is in English, and this page is not. And the reason matters: the admin has to
   * know the branch cannot be closed because people work there, not because something
   * went wrong.
   */
  function refusalFor(error: unknown): string | null {
    if (!(error instanceof ApiError)) {
      return null;
    }

    if (error.is(BRANCH_IN_USE_CODE)) {
      return t('admin.branches.inUse');
    }

    return null;
  }

  const refusal = refusalFor(close.error) ?? refusalFor(save.error);

  /**
   * Starts a new branch.
   */
  function startNew() {
    setDraft(emptyDraft());
    setClosed(null);
  }

  /**
   * Starts editing an existing branch.
   *
   * <p><strong>THE STATUS IS NOT PART OF THE DRAFT.</strong> The draft is the branch's
   * fields, and a save without a status leaves the status alone — so editing a closed
   * branch's name cannot re-open it. The status is changed by the close and open buttons,
   * and by nothing else.
   *
   * @param branch the branch to edit
   */
  function startEditing(branch: Branch) {
    setDraft({
      existing: true,
      code: branch.code,
      name: branch.name,
      nameEn: branch.nameEn ?? '',
      district: branch.district ?? '',
    });
    setClosed(null);
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      {closed !== null ? (
        <div className="notice notice--success" role="status">
          <div className="flex-1">
            <p className="notice__title">{t('admin.branches.closedTitle')}</p>
            <p className="notice__body">{t('admin.branches.closedBody')}</p>
          </div>
        </div>
      ) : null}

      {branches.error ? (
        <ErrorNotice
          error={branches.error}
          title={t('admin.branches.loadFailed')}
          onRetry={() => void branches.refetch()}
        />
      ) : null}

      {refusal !== null ? (
        <div className="notice notice--danger" role="alert" aria-live="assertive">
          <div className="flex-1">
            <p className="notice__title">{t('admin.branches.actionFailed')}</p>
            <p className="notice__body">{refusal}</p>
          </div>
        </div>
      ) : close.error !== null &&
        close.error !== undefined &&
        refusal === null ? (
        <ErrorNotice error={close.error} title={t('admin.branches.actionFailed')} />
      ) : save.error !== null &&
        save.error !== undefined &&
        refusal === null ? (
        <ErrorNotice error={save.error} title={t('admin.branches.saveFailed')} />
      ) : null}

      <section className="card">
        <div className="card__body flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="card__title">{t('admin.branches.heading')}</h2>
            <p className="mt-1 text-sm text-ink-600">{t('admin.branches.intro')}</p>
          </div>
          <button type="button" className="btn btn--primary" onClick={startNew}>
            {t('admin.branches.add')}
          </button>
        </div>

        {rows.length === 0 && !branches.isLoading ? (
          <p className="card__body border-t border-ink-200 text-sm text-ink-600">
            {t('admin.branches.empty')}
          </p>
        ) : null}

        <div className="card__body overflow-x-auto border-t border-ink-200">
          <table className="w-full min-w-[42rem] text-left text-sm">
            <thead>
              <tr className="border-b border-ink-200 text-xs uppercase tracking-wide text-ink-500">
                <th scope="col" className="py-2 pr-4">
                  {t('admin.branches.code')}
                </th>
                <th scope="col" className="py-2 pr-4">
                  {t('admin.branches.name')}
                </th>
                <th scope="col" className="py-2 pr-4">
                  {t('admin.branches.district')}
                </th>
                <th scope="col" className="py-2 pr-4">
                  {t('admin.branches.status')}
                </th>
                <th scope="col" className="py-2">
                  {t('admin.branches.actions')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((branch) => (
                <tr key={branch.code} className="border-b border-ink-100 last:border-b-0">
                  <td className="py-2 pr-4 font-mono text-xs text-ink-700">{branch.code}</td>
                  <td className="py-2 pr-4 text-ink-900">{branch.name}</td>
                  <td className="py-2 pr-4 text-ink-600">{branch.district ?? '—'}</td>
                  <td className="py-2 pr-4">
                    <span
                      className={
                        branch.status === ACTIVE
                          ? 'badge badge--brand'
                          : 'badge badge--neutral'
                      }
                    >
                      {branch.status === ACTIVE
                        ? t('admin.branches.open')
                        : t('admin.branches.closed')}
                    </span>
                  </td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => startEditing(branch)}
                      >
                        {t('admin.branches.edit')}
                      </button>
                      {branch.status === ACTIVE ? (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          disabled={close.isPending || reopen.isPending}
                          onClick={() => close.mutate(branch.code)}
                        >
                          {t('admin.branches.close')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          disabled={close.isPending || reopen.isPending}
                          onClick={() => reopen.mutate(branch.code)}
                        >
                          {t('admin.branches.reopen')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {draft !== null ? (
        <section className="card">
          <div className="card__body">
            <h2 className="card__title">
              {draft.existing ? t('admin.branches.edit') : t('admin.branches.add')}
            </h2>
            <p className="mt-1 text-sm text-ink-600">{t('admin.branches.formIntro')}</p>
          </div>

          <form
            className="card__body flex flex-col gap-4 border-t border-ink-200"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate({ draft, editing: draft.existing });
            }}
          >
            <div className="field">
              <label className="field__label" htmlFor="branch-code">
                {t('admin.branches.code')}
              </label>
              <input
                id="branch-code"
                className="field__input"
                value={draft.code}
                required
                maxLength={64}
                readOnly={draft.existing}
                onChange={(event) =>
                  setDraft({ ...draft, code: event.target.value })
                }
                onBlur={() =>
                  setDraft((current) =>
                    current === null
                      ? current
                      : { ...current, code: current.code.toUpperCase() },
                  )
                }
              />
              {/*
                THE CODE IS LOCKED ON AN EXISTING BRANCH. The code is what the customer
                submits and what the cases carry, so changing it would orphan every case
                that names it. Closing and opening is how a branch's availability changes;
                the code itself does not.
              */}
              {draft.existing ? (
                <p className="field__note">{t('admin.branches.codeLocked')}</p>
              ) : null}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="branch-name">
                {t('admin.branches.name')}
              </label>
              <input
                id="branch-name"
                className="field__input"
                value={draft.name}
                required
                maxLength={200}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="branch-name-en">
                {t('admin.branches.nameEn')}
              </label>
              <input
                id="branch-name-en"
                className="field__input"
                value={draft.nameEn}
                maxLength={200}
                onChange={(event) => setDraft({ ...draft, nameEn: event.target.value })}
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="branch-district">
                {t('admin.branches.district')}
              </label>
              <input
                id="branch-district"
                className="field__input"
                value={draft.district}
                maxLength={120}
                onChange={(event) => setDraft({ ...draft, district: event.target.value })}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="btn btn--primary"
                disabled={save.isPending || draft.code.trim() === '' || draft.name.trim() === ''}
              >
                {save.isPending ? t('app.loading') : t('admin.branches.save')}
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setDraft(null)}
              >
                {t('admin.branches.cancel')}
              </button>
            </div>
          </form>
        </section>
      ) : null}
    </div>
  );
}

export default BranchesPage;
