import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import {
  BRANCH_IN_USE_CODE,
  DUPLICATE_BRANCH_NAME_CODE,
  THANA_NOT_IN_DISTRICT_CODE,
  closeBranch,
  listBranches,
  listDistricts,
  listThanasOf,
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
 * so the branches are read from the table at the moment the console is opened — not from the
 * tenant's published configuration, where they used to live and where they were pinned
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
 *
 * <p><strong>A BRANCH IS A PLACE, AND A PLACE IS A DISTRICT AND A THANA.</strong> The
 * administrator picks the district and the thana from the country's own list — not by
 * typing them — so that a branch can only ever be filed at a place that exists, and so
 * that the customer, who is asked the same two questions in the same order, is choosing
 * from the same geography. The thana list is the chosen district's own thanas and
 * nothing else, so a selection the server would refuse cannot be made in the first place.
 *
 * <p><strong>AND A LEGACY BRANCH IS MARKED, NOT HIDDEN.</strong> The branches that were
 * seeded before the platform knew about thanas are still in the table — the applications
 * already filed under them still name them — and the customer is offered none of them,
 * because a branch in no thana is in no cascade. So the table says so, in the admin's own
 * words, and the admin's way out is to edit it and give it a district and a thana.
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
  /** The district's CODE — empty for a branch that has no district yet. */
  districtCode: string;
  /** The thana's CODE — empty for a branch that has no thana yet. */
  thanaCode: string;
  /** The branch's street address. */
  address: string;
}

/**
 * An empty draft, for a branch that does not exist yet.
 */
function emptyDraft(): Draft {
  return {
    existing: false,
    code: '',
    name: '',
    nameEn: '',
    districtCode: '',
    thanaCode: '',
    address: '',
  };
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

  /**
   * The text the administrator typed into the search box.
   */
  const [search, setSearch] = useState('');

  /**
   * The district the administrator filtered the table by, or empty for every district.
   */
  const [districtFilter, setDistrictFilter] = useState('');

  const branches = useQuery({
    queryKey: ['tenant', 'branches'],
    queryFn: () => listBranches(),
  });

  const districts = useQuery({
    queryKey: ['locations', 'districts'],
    queryFn: () => listDistricts(),
  });

  /**
   * The thanas of the district the draft has picked.
   *
   * <p><strong>THIS QUERY IS DISABLED UNTIL A DISTRICT IS PICKED.</strong> Asking for
   * "the thanas of " is not a question the server can answer, and a request with an empty
   * code would 404. So the query waits, and the dropdown waits with it.
   */
  const thanas = useQuery({
    queryKey: ['locations', 'thanas', draft?.districtCode ?? ''],
    queryFn: () => listThanasOf(draft?.districtCode ?? ''),
    enabled: draft !== null && draft.districtCode !== '',
  });

  const rows = branches.data ?? [];

  /**
   * The districts this bank's own branches sit in.
   *
   * <p><strong>THE FILTER LIST IS THE BANK'S, NOT THE COUNTRY'S.</strong> Filtering by a
   * district in which the bank has no branch would show an empty table — which looks like
   * the bank has no branches at all, and is the opposite of the truth. So the filter
   * offers only the districts this bank actually has a branch in.
   */
  const usedDistricts = [...new Set(rows.map((row) => row.districtCode).filter(Boolean))];

  /**
   * The rows the table shows, after the search and the filter.
   *
   * <p><strong>THE SEARCH MATCHES THE NAME, THE CODE, THE THANA AND THE ADDRESS.</strong>
   * An administrator who knows the branch as "Dhanmondi" or as "BR-003" or as the street
   * it stands on is looking for the same branch, and a search that only read one of those
   * would say "no results" for a branch that is on the page.
   */
  const visibleRows = rows.filter((row) => {
    if (districtFilter !== '' && row.districtCode !== districtFilter) {
      return false;
    }

    const needle = search.trim().toLowerCase();

    if (needle === '') {
      return true;
    }

    return [row.name, row.nameEn ?? '', row.code, row.thana ?? '', row.address ?? '']
      .some((value) => value.toLowerCase().includes(needle));
  });

  /**
   * Whether the bank has a branch the customer can actually be offered.
   *
   * <p><strong>A BRANCH NEEDS A DISTRICT AND A THANA TO BE OFFERED.</strong> The
   * customer's cascade asks which district and which thana, and a branch that names
   * neither is in none of them. So a bank whose every branch is legacy has nothing to
   * offer — and the administrator has to be told that, because a customer at the branch
   * step would see an empty picker and no explanation.
   */
  const hasOfferableBranch = rows.some(
    (row) =>
      row.status === ACTIVE &&
      row.districtCode !== null &&
      row.districtCode !== '' &&
      row.thanaCode !== null &&
      row.thanaCode !== '',
  );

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
            districtCode: input.draft.districtCode || null,
            thanaCode: input.draft.thanaCode || null,
            address: input.draft.address || null,
          })
        : saveBranch(input.draft.code, {
            name: input.draft.name,
            nameEn: input.draft.nameEn || null,
            districtCode: input.draft.districtCode || null,
            thanaCode: input.draft.thanaCode || null,
            address: input.draft.address || null,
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
   *
   * <p><strong>AND SO DO THE TWO PLACEMENT REFUSALS.</strong> A thana that does not
   * belong to the district, and a name already used in that thana, are the two things the
   * administrator gets wrong most often — and both are the administrator's own doing, so
   * both need a sentence that says what to do next.
   */
  function refusalFor(error: unknown): string | null {
    if (!(error instanceof ApiError)) {
      return null;
    }

    if (error.is(BRANCH_IN_USE_CODE)) {
      return t('admin.branches.inUse');
    }

    if (error.is(THANA_NOT_IN_DISTRICT_CODE)) {
      return t('admin.branches.thanaNotInDistrict');
    }

    if (error.is(DUPLICATE_BRANCH_NAME_CODE)) {
      return t('admin.branches.duplicateName');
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
      districtCode: branch.districtCode ?? '',
      thanaCode: branch.thanaCode ?? '',
      address: branch.address ?? '',
    });
    setClosed(null);
  }

  /**
   * The district's name, for the filter's options and for the table's cells.
   *
   * <p><strong>THE REFERENCE DATA IS THE SOURCE OF THE NAME.</strong> The branch carries
   * the district's CODE; the name comes from the country's list. A bank that also
   * carries its own spelling of the district is not wrong, and that spelling is shown
   * beside the reference one.
   *
   * @param code the district's code
   * @returns the district's name
   */
  function districtName(code: string | null): string {
    if (code === null || code === '') {
      return '—';
    }

    return (
      districts.data?.find((district) => district.code === code)?.name ?? code
    );
  }

  /**
   * The thana's name, for the table's cells.
   *
   * @param districtCode the district's code
   * @param code        the thana's code
   * @returns the thana's name
   */
  function thanaName(districtCode: string | null, code: string | null): string {
    if (code === null || code === '') {
      return '—';
    }

    const district = districts.data?.find((entry) => entry.code === districtCode);

    if (district === undefined) {
      return code;
    }

    return (
      thanas.data?.find((thana) => thana.code === code)?.name ?? district.name
    );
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

      {/*
        THE BANK HAS NOTHING TO OFFER, AND THE ADMINISTRATOR IS TOLD SO.

        The customer is asked which district and which thana, so a branch that names
        neither cannot be offered at all. A bank whose every branch is legacy has
        nothing for the customer to choose from — and the administrator has to know
        that here, before a customer reaches a step with an empty picker in it.

        THE ROLE IS "alert" AND NOT "status", BECAUSE THE CLOSED NOTICE ALREADY HAS
        "status". Two elements with the same role on one page are two elements a
        test cannot tell apart — and an assistive technology reading both as one
        region would read the wrong one. The warning is the more urgent of the two,
        so it takes the assertive role and the closed notice keeps the polite one.
      */}
      {rows.length > 0 && !hasOfferableBranch ? (
        <div className="notice notice--warning" role="alert" aria-live="polite">
          <div className="flex-1">
            <p className="notice__title">{t('admin.branches.noOfferableTitle')}</p>
            <p className="notice__body">{t('admin.branches.noOfferableBody')}</p>
          </div>
        </div>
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

        {/*
          THE SEARCH AND THE FILTER.

          Both are on the table's own row, because they are about the table and not
          about the branch being edited. The filter offers only the districts this
          bank has a branch in — a district with no branch of this bank would show an
          empty table, which reads as "this bank has no branches" and is the opposite
          of the truth.
        */}
        <div className="card__body flex flex-wrap items-end gap-4 border-t border-ink-200">
          <div className="field">
            <label className="field__label" htmlFor="branch-search">
              {t('admin.branches.search')}
            </label>
            <input
              id="branch-search"
              className="field__control"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="branch-district-filter">
              {t('admin.branches.filterByDistrict')}
            </label>
            <select
              id="branch-district-filter"
              className="field__control"
              value={districtFilter}
              onChange={(event) => setDistrictFilter(event.target.value)}
            >
              <option value="">{t('admin.branches.allDistricts')}</option>
              {usedDistricts.map((code) => (
                <option key={code} value={code ?? ''}>
                  {districtName(code)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {rows.length === 0 && !branches.isLoading ? (
          <p className="card__body border-t border-ink-200 text-sm text-ink-600">
            {t('admin.branches.empty')}
          </p>
        ) : null}

        {rows.length > 0 && visibleRows.length === 0 ? (
          <p className="card__body border-t border-ink-200 text-sm text-ink-600">
            {t('admin.branches.noMatches')}
          </p>
        ) : null}

        <div className="card__body overflow-x-auto border-t border-ink-200">
          <table className="w-full min-w-[52rem] text-left text-sm">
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
                  {t('admin.branches.thana')}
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
              {visibleRows.map((branch) => {
                /*
                  A LEGACY BRANCH IS MARKED IN ITS OWN ROW.

                  It has no district and no thana, so the customer's cascade can never
                  offer it — and the administrator has to be able to see that at a
                  glance, because the way out is to edit it and give it a place.
                */
                const legacy = branch.thanaCode === null || branch.thanaCode === '';

                return (
                  <tr key={branch.code} className="border-b border-ink-100 last:border-b-0">
                    <td className="py-2 pr-4 font-mono text-xs text-ink-700">{branch.code}</td>
                    <td className="py-2 pr-4 text-ink-900">
                      {branch.name}
                      {legacy ? (
                        <span className="mt-1 block text-xs text-ink-500">
                          {t('admin.branches.setLocation')}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-4 text-ink-600">
                      {districtName(branch.districtCode)}
                      {branch.district !== null && branch.district !== '' ? (
                        <span className="block text-xs text-ink-500">{branch.district}</span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-4 text-ink-600">
                      {legacy
                        ? '—'
                        : thanaName(branch.districtCode, branch.thanaCode)}
                    </td>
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
                );
              })}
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
                className="field__control"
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
                className="field__control"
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
                className="field__control"
                value={draft.nameEn}
                maxLength={200}
                onChange={(event) => setDraft({ ...draft, nameEn: event.target.value })}
              />
            </div>

            {/*
              THE DISTRICT IS PICKED, NOT TYPED.

              The country has a fixed list of districts, and a branch filed at a place
              that is not on it is a branch the customer cannot be offered — the
              cascade asks for a district by code. So the admin chooses from the list.
            */}
            <div className="field">
              <label className="field__label" htmlFor="branch-district">
                {t('admin.branches.district')}
              </label>
              <select
                id="branch-district"
                className="field__control"
                required
                value={draft.districtCode}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    districtCode: event.target.value,
                    // CHANGING THE DISTRICT CLEARS THE THANA. The thana belongs to the
                    // district, so a thana of the old district would be a selection the
                    // server refuses — and one the customer would read as a place in a
                    // district they had already left.
                    thanaCode: '',
                  })
                }
              >
                <option value="">{t('admin.branches.chooseDistrict')}</option>
                {(districts.data ?? []).map((district) => (
                  <option key={district.code} value={district.code}>
                    {district.name}
                  </option>
                ))}
              </select>
            </div>

            {/*
              THE THANA IS THE CHOSEN DISTRICT'S OWN THANAS, AND NOTHING ELSE.

              The dropdown is disabled until a district is picked, and it is emptied
              when the district changes — because the thana list belongs to the district
              that was chosen and not to the one that was chosen before.
            */}
            <div className="field">
              <label className="field__label" htmlFor="branch-thana">
                {t('admin.branches.thana')}
              </label>
              <select
                id="branch-thana"
                className="field__control"
                required
                disabled={draft.districtCode === ''}
                value={draft.thanaCode}
                onChange={(event) =>
                  setDraft({ ...draft, thanaCode: event.target.value })
                }
              >
                <option value="">
                  {draft.districtCode === ''
                    ? t('admin.branches.chooseDistrictFirst')
                    : t('admin.branches.chooseThana')}
                </option>
                {(thanas.data ?? []).map((thana) => (
                  <option key={thana.code} value={thana.code}>
                    {thana.name}
                  </option>
                ))}
              </select>
              {thanas.isLoading ? (
                <p className="field__note">{t('app.loading')}</p>
              ) : null}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="branch-address">
                {t('admin.branches.address')}
              </label>
              <input
                id="branch-address"
                className="field__control"
                value={draft.address}
                maxLength={500}
                onChange={(event) => setDraft({ ...draft, address: event.target.value })}
              />
              <p className="field__note">{t('admin.branches.addressNote')}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="btn btn--primary"
                disabled={
                  save.isPending ||
                  draft.code.trim() === '' ||
                  draft.name.trim() === '' ||
                  draft.districtCode === '' ||
                  draft.thanaCode === ''
                }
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
