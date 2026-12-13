import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import { ErrorNotice } from '@/components/ErrorNotice';
import { listBranches } from '@/features/admin/branchesApi';
import {
  fetchMonitoredRecord,
  listMonitoredRecords,
  NO_MONITORING_FILTERS,
  type MonitoringFilters,
} from '@/features/admin/monitoringApi';
import type { ReviewRecord } from '@/features/review/reviewApi';

/**
 * THE ADMINISTRATOR'S READ-ONLY MONITORING CONSOLE.
 *
 * <p><strong>THIS PAGE READS THE BANK'S REQUESTS AND DECIDES NOTHING.</strong> An
 * administrator may see every request the bank has — queued for the maker, queued for the
 * checker, accepted and rejected — but they may not act on one. The server refuses a
 * decision from an administrator with a 403, and this page therefore renders no decision
 * control at all. Offering a button that the platform has already refused would be
 * offering an action the administrator does not have.
 *
 * <p><strong>AND IT IS A SEPARATE PAGE FROM THE REVIEWER'S QUEUE, NOT A COPY OF IT.</strong>
 * The reviewer's page at {@code /review} is a working page: it carries the Approve and
 * Reject buttons and the reason codes. This one is a monitoring view — it reads the same
 * records, over the same route, but it shows history as well as the open queues and it
 * carries no way to act. The two are different pages because they are different jobs, and
 * the reviewer's page stays the reviewer's.
 *
 * <p><strong>THE SERVER DECIDES WHAT IS VISIBLE, AND THIS PAGE ONLY NARROWS IT.</strong>
 * The administrator's reach is every branch of the tenant, and the server resolves that
 * before it builds the query — so the branch filter here can only narrow, exactly like
 * the reviewer's. The page asks the server and shows what it is given.
 */
export function AdminRequestsPage() {
  const { t } = useTranslation();

  const [filters, setFilters] = useState<MonitoringFilters>(NO_MONITORING_FILTERS);
  const [selected, setSelected] = useState<ReviewRecord | null>(null);

  /**
   * THE REQUESTS ON THE PAGE.
   *
   * <p><strong>THE FOUR STATUSES ARE FETCHED AS FOUR REQUESTS.</strong> The list route
   * takes one status at a time, so an unfiltered monitoring list is four calls merged —
   * which is why {@link listMonitoredRecords} owns the merge and this page does not.
   */
  const records = useQuery({
    queryKey: ['monitoring', 'records', filters],
    queryFn: () => listMonitoredRecords(filters),
  });

  /**
   * THE BRANCHES, FOR THE BRANCH FILTER.
   *
   * <p><strong>A FAILED BRANCH LIST MUST NOT EMPTY THE PAGE.</strong> The filter is a
   * narrowing control, not the data — so when the branches cannot be read the filter is
   * simply not offered and the requests still load.
   */
  const branches = useQuery({
    queryKey: ['tenant', 'branches'],
    queryFn: () => listBranches(),
  });

  /**
   * THE OPEN REQUEST, WITH ITS DECISION TRAIL.
   *
   * <p><strong>THE DETAIL IS FETCHED FROM THE SINGLE-RECORD ROUTE, NOT FROM THE ROW.</strong>
   * The list route carries an empty trail, and the trail is the whole point of opening a
   * request: an administrator wants to know WHICH maker and WHICH checker acted.
   */
  const detail = useQuery({
    queryKey: ['monitoring', 'record', selected?.recordId ?? null],
    queryFn: () => fetchMonitoredRecord(selected?.recordId ?? ''),
    enabled: selected !== null,
  });

  const rows = records.data?.records ?? [];

  /**
   * THE BRANCHES, IF THEY CAME BACK AS A LIST.
   *
   * <p><strong>THE FILTER MUST NOT CRASH THE PAGE ON A SHAPE IT DID NOT EXPECT.</strong>
   * The branch filter is a convenience; the requests are the data. So a branches
   * response that is not an array is treated as "no branches to offer" and the page
   * carries on — a filter that is not offered is better than a console that is blank.
   */
  const branchOptions = Array.isArray(branches.data) ? branches.data : [];

  /**
   * WHO ACTED ON THE OPEN REQUEST.
   *
   * <p><strong>THE DECISION MAY BE ABSENT, AND IT MAY CARRY NO REVIEWERS.</strong> A
   * case nobody has acted on yet carries no decision — and the page must not throw on
   * exactly the cases an administrator is most likely to open: the ones still waiting
   * for the maker.
   */
  const reviewers = detail.data?.decision?.reviewers ?? [];

  /**
   * THE TRAIL OF THE OPEN REQUEST.
   */
  const trail = detail.data?.trail ?? [];

  /**
   * Applies a filter and returns to the first page.
   *
   * <p><strong>THE PAGE GOES BACK TO ZERO WHEN A FILTER CHANGES.</strong> Page four of a
   * filter that no longer has four pages is an empty list with no explanation.
   */
  function applyFilter(patch: Partial<MonitoringFilters>): void {
    setFilters((current) => ({ ...current, ...patch, page: 0 }));
  }

  /**
   * Clears every filter.
   */
  function clearFilters(): void {
    setFilters(NO_MONITORING_FILTERS);
  }

  const hasFilters =
    filters.status !== null ||
    filters.branchCode !== null ||
    filters.from !== null ||
    filters.to !== null;

  return (
    <div className="mt-6 flex flex-col gap-6">
      {/*
        THE FILTERS. Every control maps onto a query parameter the list route already
        takes, because a client-side filter can only filter what was fetched — and this
        list is a page of a larger set, so filtering the page would silently show fewer
        records than the bank has.
      */}
      <section className="card">
        <div className="card__body flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="card__title">{t('admin.requests.heading')}</h2>
            <p className="mt-1 text-sm text-ink-600">{t('admin.requests.intro')}</p>
          </div>
          {hasFilters ? (
            <button type="button" className="btn btn--secondary btn--sm" onClick={clearFilters}>
              {t('admin.requests.clearFilters')}
            </button>
          ) : null}
        </div>

        <div className="card__body grid grid-cols-1 gap-4 border-t border-ink-200 sm:grid-cols-2 lg:grid-cols-4">
          <label className="field">
            <span className="field__label">{t('admin.requests.filterStatus')}</span>
            <select
              className="field__control"
              value={filters.status ?? ''}
              onChange={(event) =>
                applyFilter({ status: event.target.value === '' ? null : event.target.value })
              }
            >
              <option value="">{t('admin.requests.statusAll')}</option>
              <option value="PENDING_MAKER">{t('review.status.PENDING_MAKER')}</option>
              <option value="PENDING_CHECKER">{t('review.status.PENDING_CHECKER')}</option>
              <option value="ACCEPTED">{t('review.status.ACCEPTED')}</option>
              <option value="REJECTED">{t('review.status.REJECTED')}</option>
            </select>
          </label>

          <label className="field">
            <span className="field__label">{t('admin.requests.filterBranch')}</span>
            <select
              className="field__control"
              value={filters.branchCode ?? ''}
              onChange={(event) =>
                applyFilter({ branchCode: event.target.value === '' ? null : event.target.value })
              }
            >
              <option value="">{t('admin.requests.branchAll')}</option>
              {branchOptions.map((branch) => (
                <option key={branch.code} value={branch.code}>
                  {branch.code}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">{t('admin.requests.filterFrom')}</span>
            <input
              className="field__control"
              type="date"
              value={filters.from === null ? '' : filters.from.slice(0, 10)}
              onChange={(event) =>
                applyFilter({
                  from:
                    event.target.value === ''
                      ? null
                      : new Date(`${event.target.value}T00:00:00Z`).toISOString(),
                })
              }
            />
          </label>

          <label className="field">
            <span className="field__label">{t('admin.requests.filterTo')}</span>
            <input
              className="field__control"
              type="date"
              value={filters.to === null ? '' : filters.to.slice(0, 10)}
              onChange={(event) =>
                applyFilter({
                  to:
                    event.target.value === ''
                      ? null
                      : new Date(`${event.target.value}T23:59:59Z`).toISOString(),
                })
              }
            />
          </label>
        </div>
      </section>

      {records.error ? (
        <ErrorNotice
          error={records.error}
          title={t('admin.requests.loadFailed')}
          onRetry={() => void records.refetch()}
        />
      ) : null}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        {/*
          THE LIST. Every row says where the request is and who has it — the two facts
          an administrator is monitoring for.
        */}
        <section className="card">
          <div className="card__body flex flex-wrap items-center justify-between gap-3">
            <h2 className="card__title">{t('admin.requests.listHeading')}</h2>
            <span className="text-sm text-ink-600">
              {t('admin.requests.count', { count: records.data?.page.total ?? 0 })}
            </span>
          </div>

          {rows.length === 0 && !records.isLoading ? (
            <p className="card__body border-t border-ink-200 text-sm text-ink-600">
              {t('admin.requests.empty')}
            </p>
          ) : null}

          <div className="card__body overflow-x-auto border-t border-ink-200">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead>
                <tr className="border-b border-ink-200 text-xs tracking-wide text-ink-500 uppercase">
                  <th scope="col" className="py-2 pr-4">
                    {t('admin.requests.columnStatus')}
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    {t('admin.requests.columnBranch')}
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    {t('admin.requests.columnCustomer')}
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    {t('admin.requests.columnSubmitted')}
                  </th>
                  <th scope="col" className="py-2">
                    {t('admin.requests.columnDecided')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((record) => (
                  <tr
                    key={record.recordId}
                    className={`border-b border-ink-100 last:border-b-0 ${
                      selected?.recordId === record.recordId ? 'bg-ink-50' : ''
                    }`}
                  >
                    {/*
                      THE ROW IS THE BUTTON. A monitoring table is read by clicking
                      through it, and a table where only the status badge opens the
                      request is a table where the obvious thing to click does nothing.
                      So the customer reference carries the control, and the status
                      badge beside it is the badge — a badge is a status, not a button.
                    */}
                    <td className="py-2 pr-4">
                      <span className={`badge ${statusBadge(record.status)}`}>
                        {t(`review.status.${record.status}`)}
                      </span>
                    </td>
                    <td className="py-2 pr-4 font-mono text-xs text-ink-700">
                      {record.branchCode ?? '—'}
                    </td>
                    <td className="py-2 pr-4">
                      <button
                        type="button"
                        className="text-left font-medium text-ink-900 underline decoration-ink-300 underline-offset-2 hover:decoration-ink-500"
                        onClick={() => setSelected(record)}
                      >
                        {record.customerReference}
                      </button>
                    </td>
                    <td className="py-2 pr-4 text-ink-600">{record.submittedAt ?? '—'}</td>
                    <td className="py-2 text-ink-600">{record.decidedAt ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/*
            THE PAGE CONTROLS. The page count is the MERGED size, so the control walks
            over the pages of the merged list rather than over one status's pages.
          */}
          <div className="card__body flex flex-wrap items-center justify-between gap-3 border-t border-ink-200">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              disabled={filters.page === 0}
              onClick={() => applyFilter({ page: filters.page - 1 })}
            >
              {t('admin.requests.previous')}
            </button>
            <span className="text-sm text-ink-600">
              {t('admin.requests.page', { page: filters.page + 1 })}
            </span>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => applyFilter({ page: filters.page + 1 })}
            >
              {t('admin.requests.next')}
            </button>
          </div>
        </section>

        {/*
          THE OPEN REQUEST. Read-only: the facts, and WHO ACTED. There is no approve
          button and no reject button, because an administrator may not decide — and the
          server refuses the decision with a 403 if one is attempted anyway.
        */}
        {selected === null ? (
          <section
            className="flex items-center justify-center rounded-xl border border-dashed
              border-ink-300 bg-white p-10 text-center text-ink-500"
            aria-label={t('admin.requests.detailTitle')}
          >
            <p>{t('admin.requests.nothingSelected')}</p>
          </section>
        ) : (
          <section className="card" aria-label={t('admin.requests.detailTitle')}>
            <div className="card__body">
              <h2 className="card__title">{t('admin.requests.detailTitle')}</h2>
              <p className="mt-1 text-sm text-ink-600">{t('admin.requests.detailIntro')}</p>
            </div>

            {detail.error ? (
              <div className="card__body border-t border-ink-200">
                <ErrorNotice
                  error={detail.error}
                  title={t('admin.requests.detailFailed')}
                  onRetry={() => void detail.refetch()}
                />
              </div>
            ) : null}

            <div className="card__body border-t border-ink-200">
              <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                <Fact label={t('review.detail.customerReference')} value={selected.customerReference} />
                <Fact
                  label={t('review.detail.status')}
                  value={t(`review.status.${selected.status}`)}
                />
                <Fact label={t('review.detail.branch')} value={selected.branchCode ?? '—'} />
                <Fact label={t('review.detail.phone')} value={selected.phoneMasked ?? '—'} />
                <Fact label={t('review.detail.submitted')} value={selected.submittedAt ?? '—'} />
                <Fact
                  label={t('review.detail.verdict')}
                  value={selected.verdict ?? t('review.detail.undecided')}
                />
              </dl>
            </div>

            {/*
              THE REVIEWERS — WHO ACTED, AND WHAT THEY DID. This is the "identify
              relevant Maker/Checker information" the requirement asks for: the row tells
              the administrator which pair of eyes the request passed through.

              <p><strong>THE DECISION MAY BE ABSENT ENTIRELY, AND THAT IS NOT A
              CRASH.</strong> A case nobody has acted on yet carries no decision at all —
              and a page that read {@code decision.reviewers} without checking would
              throw on exactly the cases an administrator is most likely to open: the
              ones still waiting for the maker.
            */}
            <div className="card__body border-t border-ink-200">
              <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
                {t('review.detail.reviewers')}
              </h3>
              {reviewers.length === 0 ? (
                <p className="mt-1 text-ink-600">{t('review.detail.noReviewers')}</p>
              ) : (
                <div className="table-wrap mt-2">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">{t('review.detail.role')}</th>
                        <th scope="col">{t('review.detail.action')}</th>
                        <th scope="col">{t('review.detail.reasonCode')}</th>
                        <th scope="col">{t('review.detail.decidedAt')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reviewers.map((reviewer, index) => (
                        <tr key={`${reviewer.userId ?? 'unknown'}-${index}`}>
                          <td>{reviewer.role ?? '—'}</td>
                          <td>{reviewer.action ?? '—'}</td>
                          <td>{reviewer.reasonCode ?? '—'}</td>
                          <td>{reviewer.decidedAt ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/*
              THE TRAIL. What happened to the request, in order.
            */}
            <div className="card__body border-t border-ink-200">
              <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
                {t('review.detail.trail')}
              </h3>
              {trail.length === 0 ? (
                <p className="mt-1 text-ink-600">{t('review.detail.emptyTrail')}</p>
              ) : (
                <ol className="mt-2 flex flex-col gap-1 text-sm text-ink-700">
                  {trail.map((event) => (
                    <li key={event.eventId}>
                      <span className="font-mono text-xs text-ink-500">
                        #{event.sequenceNumber}
                      </span>{' '}
                      {event.eventType}
                      {event.action === null ? '' : ` — ${event.action}`}
                      {event.actorId === null ? '' : ` · ${event.actorId}`}
                      {event.occurredAt === null ? '' : ` · ${event.occurredAt}`}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {/*
              THE REMINDER THAT THIS PAGE CANNOT ACT. It is not decoration: an
              administrator who has just read a request should not be left wondering
              whether they are supposed to decide it.
            */}
            <div className="card__body border-t border-ink-200">
              <p className="text-sm text-ink-600">{t('admin.requests.readOnlyNote')}</p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default AdminRequestsPage;

/**
 * One fact in the facts table.
 */
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="text-sm font-medium text-ink-900">{value}</dd>
    </>
  );
}

/**
 * The badge a status wears.
 *
 * <p><strong>THE COLOUR SAYS WHERE THE REQUEST IS, NOT WHETHER IT IS GOOD.</strong> An
 * accepted request and a rejected one are both finished; they differ in the outcome, and
 * the outcome is what an administrator scans for.
 */
function statusBadge(status: string): string {
  switch (status) {
    case 'ACCEPTED':
      return 'badge badge--success';
    case 'REJECTED':
      return 'badge badge--danger';
    case 'PENDING_MAKER':
    case 'PENDING_CHECKER':
      return 'badge badge--warning';
    default:
      return 'badge badge--neutral';
  }
}
