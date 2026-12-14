import { useTranslation } from "@/i18n";
import {
  RISK_GRADES,
  REVIEW_STATUSES,
  REVIEW_QUEUE_STATUSES,
  queuesForRoles,
  type ReviewFilters,
  type ReviewRecord,
} from "./reviewApi";

/**
 * The case list and its filters.
 *
 * <p><strong>THE FILTERS ARE THE SERVER'S FILTERS.</strong> Every control here maps onto a
 * query parameter the list route already takes — status, risk grade, branch, date range.
 * There is no client-side filtering of a fetched page, because a client-side filter can
 * only filter what was fetched, so a reviewer who filtered to "HIGH risk" and saw eleven
 * cases when the bank has two hundred would be looking at an incomplete answer with no way
 * to know it.
 *
 * <p><strong>AND THE AGE FILTER IS A DATE RANGE, IN DAYS.</strong> A reviewer thinks in
 * "the last 7 days" and "older than 30 days", not in ISO instants. So the control is a
 * number of days and the range is computed from it — and the computed range goes to the
 * server, which is what actually filters.
 */

/**
 * The props for the case list.
 */
export interface ReviewCaseListProps {
  /** The records to show. */
  records: ReviewRecord[];
  /** The filters in force. */
  filters: ReviewFilters;
  /** Called when a filter changes. */
  onFiltersChange: (filters: ReviewFilters) => void;
  /** The record that is open, or null. */
  selectedRecordId: string | null;
  /** Called when a row is chosen. */
  onSelect: (record: ReviewRecord) => void;
  /** Whether the list is loading. */
  isLoading: boolean;
  /** The error, if the list could not be loaded. */
  error: unknown;
  /** Called when the reviewer asks to try again. */
  onRetry: () => void;
  /**
   * The reviewer's staff roles.
   *
   * <p><strong>THEY DECIDE WHICH QUEUES APPEAR IN THE FILTER.</strong> A maker is offered
   * the maker queue and a checker the checker queue; offering both would let a reviewer
   * pick a filter the server will refuse to fill.
   */
  roles?: string[];
}

/**
 * The case list.
 *
 * @param props the props
 * @returns the element
 */
export function ReviewCaseList(props: ReviewCaseListProps) {
  const { t } = useTranslation();
  const {
    records,
    filters,
    onFiltersChange,
    selectedRecordId,
    onSelect,
    isLoading,
    error,
    onRetry,
    roles = [],
  } = props;

  // THE STATUSES THE REVIEWER MAY FILTER TO.
  //
  // The two OPEN queues are shown only to the role that works them. The decided states
  // are history and everybody may look at them.
  const allowedQueues = queuesForRoles(roles);
  const visibleStatuses = REVIEW_STATUSES.filter(
    (status) =>
      !(REVIEW_QUEUE_STATUSES as readonly string[]).includes(status) ||
      allowedQueues.includes(status),
  );

  /**
   * Changes one filter, keeping the rest.
   *
   * <p>AND IT RESETS THE PAGE. A reviewer who is on page three and then filters to
   * "HIGH risk" would land on page three of the filtered set — which may not exist, and
   * which is never what they meant. So every filter change goes back to the first page.
   */
  function change(patch: Partial<ReviewFilters>): void {
    onFiltersChange({ ...filters, ...patch, page: 0 });
  }

  return (
    <section
      className="flex flex-col gap-4 rounded-xl border border-ink-200 bg-white p-4"
      aria-label={t("review.queue.title")}
    >
      <h2 className="card__title">{t("review.queue.title")}</h2>

      {/*
        The filters. They are the SERVER'S filters — every control maps onto a query
        parameter the list route already takes. A client-side filter can only filter
        what was fetched, so a reviewer who filtered to "HIGH risk" and saw eleven
        cases when the bank has two hundred would be looking at an incomplete answer
        with no way to know it.
      */}
      <div
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
        role="group"
        aria-label={t("review.queue.filters")}
      >
        <label className="field">
          <span className="field__label">{t("review.queue.filterStatus")}</span>
          <select
            className="field__control"
            value={filters.status ?? ""}
            onChange={(event) => change({ status: event.target.value || null })}
          >
            <option value="">{t("review.queue.anyStatus")}</option>
            {visibleStatuses.map((status) => (
              <option key={status} value={status}>
                {t(`review.status.${status}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="field__label">{t("review.queue.filterRisk")}</span>
          <select
            className="field__control"
            value={filters.riskGrade ?? ""}
            onChange={(event) =>
              change({ riskGrade: event.target.value || null })
            }
          >
            <option value="">{t("review.queue.anyRisk")}</option>
            {RISK_GRADES.map((grade) => (
              <option key={grade} value={grade}>
                {t(`review.risk.${grade}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="field__label">{t("review.queue.filterBranch")}</span>
          <input
            className="field__control"
            type="text"
            value={filters.branchCode ?? ""}
            onChange={(event) =>
              change({ branchCode: event.target.value.trim() || null })
            }
            placeholder={t("review.queue.anyBranch")}
          />
        </label>

        <label className="field">
          <span className="field__label">
            {t("review.queue.filterAgeDays")}
          </span>
          <input
            className="field__control"
            type="number"
            min={0}
            value={ageDaysValue(filters)}
            onChange={(event) =>
              change({ from: daysAgo(Number(event.target.value)) })
            }
            placeholder={t("review.queue.anyAge")}
          />
        </label>

        <label className="field">
          <span className="field__label">{t("review.queue.filterFrom")}</span>
          <input
            className="field__control"
            type="date"
            value={datePart(filters.from)}
            onChange={(event) =>
              change({ from: startOfDay(event.target.value) })
            }
          />
        </label>

        <label className="field">
          <span className="field__label">{t("review.queue.filterTo")}</span>
          <input
            className="field__control"
            type="date"
            value={datePart(filters.to)}
            onChange={(event) => change({ to: endOfDay(event.target.value) })}
          />
        </label>

        <button
          type="button"
          className="btn btn--secondary btn--sm self-end"
          onClick={() =>
            onFiltersChange({
              status: null,
              riskGrade: null,
              branchCode: null,
              from: null,
              to: null,
              page: 0,
              size: filters.size,
            })
          }
        >
          {t("review.queue.clearFilters")}
        </button>
      </div>

      {isLoading ? (
        <p className="text-ink-600" role="status" aria-live="polite">
          {t("review.queue.loading")}
        </p>
      ) : null}

      {error !== null && error !== undefined ? (
        <div className="notice notice--danger" role="alert">
          <div className="flex-1">
            <p className="notice__body mt-0">{t("review.queue.loadFailed")}</p>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm shrink-0"
            onClick={onRetry}
          >
            {t("app.retry")}
          </button>
        </div>
      ) : null}

      {!isLoading && error === null && records.length === 0 ? (
        // THE EMPTY STATE IS NOT AN ERROR AND NOT A SPINNER. It says what happened and
        // what to do about it, because a reviewer who has filtered to "older than 90 days"
        // and sees nothing needs to know whether the queue is empty or the filter is
        // too narrow.
        <p className="text-ink-600" role="status">
          {hasAnyFilter(filters)
            ? t("review.queue.emptyFiltered")
            : t("review.queue.empty")}
        </p>
      ) : null}

      {records.length > 0 ? (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">{t("review.queue.title")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("review.queue.columnCustomer")}</th>
                <th scope="col">{t("review.queue.columnStatus")}</th>
                <th scope="col">{t("review.queue.columnRisk")}</th>
                <th scope="col">{t("review.queue.columnBranch")}</th>
                <th scope="col">{t("review.queue.columnSubmitted")}</th>
                <th scope="col">{t("review.queue.columnAge")}</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr
                  key={record.recordId}
                  className={
                    record.recordId === selectedRecordId
                      ? "bg-brand-50"
                      : undefined
                  }
                  aria-selected={record.recordId === selectedRecordId}
                >
                  <th scope="row">
                    <button
                      type="button"
                      className="font-semibold text-brand-800 underline underline-offset-4
                      hover:text-brand-900"
                      onClick={() => onSelect(record)}
                      aria-current={
                        record.recordId === selectedRecordId
                          ? "true"
                          : undefined
                      }
                    >
                      {record.customerReference}
                    </button>
                  </th>
                  <td>{t(`review.status.${record.status}`)}</td>
                  <td>
                    {record.riskGrade === null
                      ? "—"
                      : `${t(`review.risk.${record.riskGrade}`)}${
                          record.riskScore === null
                            ? ""
                            : ` (${record.riskScore})`
                        }`}
                  </td>
                  <td>{record.branchCode ?? "—"}</td>
                  <td>{record.submittedAt ?? "—"}</td>
                  <td>{ageLabel(record.submittedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {records.length > 0 ? (
        <nav
          className="flex items-center justify-end gap-3"
          aria-label={t("review.queue.pagination")}
        >
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={filters.page === 0}
            onClick={() =>
              onFiltersChange({ ...filters, page: filters.page - 1 })
            }
          >
            {t("review.queue.previousPage")}
          </button>
          <span className="text-sm text-ink-600">
            {t("review.queue.pageNumber", { page: filters.page + 1 })}
          </span>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={records.length < filters.size}
            onClick={() =>
              onFiltersChange({ ...filters, page: filters.page + 1 })
            }
          >
            {t("review.queue.nextPage")}
          </button>
        </nav>
      ) : null}
    </section>
  );
}

/**
 * Whether any filter is in force.
 *
 * @param filters the filters
 * @returns true when at least one filter narrows the list
 */
function hasAnyFilter(filters: ReviewFilters): boolean {
  return (
    filters.status !== null ||
    filters.riskGrade !== null ||
    filters.branchCode !== null ||
    filters.from !== null ||
    filters.to !== null
  );
}

/**
 * The age filter's value in days, or an empty string when it is not set.
 *
 * @param filters the filters
 * @returns the number of days, or an empty string
 */
function ageDaysValue(filters: ReviewFilters): number | string {
  if (filters.from === null) {
    return "";
  }
  const days = Math.floor(
    (Date.now() - new Date(filters.from).getTime()) / 86_400_000,
  );
  return days > 0 ? days : 0;
}

/**
 * The date part of an ISO instant, for a date input's value.
 *
 * @param instant the instant, or null
 * @returns the date, or an empty string
 */
function datePart(instant: string | null): string {
  if (instant === null) {
    return "";
  }
  return instant.slice(0, 10);
}

/**
 * The start of a day, as an ISO instant.
 *
 * @param date the date, as {@code YYYY-MM-DD}
 * @returns the instant, or null when the field is empty
 */
function startOfDay(date: string): string | null {
  if (date === "") {
    return null;
  }
  return new Date(`${date}T00:00:00.000Z`).toISOString();
}

/**
 * The end of a day, as an ISO instant.
 *
 * @param date the date, as {@code YYYY-MM-DD}
 * @returns the instant, or null when the field is empty
 */
function endOfDay(date: string): string | null {
  if (date === "") {
    return null;
  }
  return new Date(`${date}T23:59:59.999Z`).toISOString();
}

/**
 * The start of the day N days ago, as an ISO instant.
 *
 * @param days how many days ago
 * @returns the instant
 */
function daysAgo(days: number): string | null {
  if (!Number.isFinite(days) || days < 0) {
    return null;
  }
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

/**
 * How old a case is, in words.
 *
 * @param submittedAt when the case was submitted, or null
 * @returns the age
 */
function ageLabel(submittedAt: string | null): string {
  if (submittedAt === null) {
    return "—";
  }
  const days = Math.floor(
    (Date.now() - new Date(submittedAt).getTime()) / 86_400_000,
  );
  if (days < 0) {
    return "—";
  }
  if (days === 0) {
    return "today";
  }
  if (days === 1) {
    return "1 day";
  }
  return `${days} days`;
}
