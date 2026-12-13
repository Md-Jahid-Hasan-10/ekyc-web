import { apiRequest } from '@/api/client';
import type { ReviewRecord, ReviewRecordPage } from '@/features/review/reviewApi';

/**
 * The administrator's READ-ONLY view of the bank's requests.
 *
 * <p><strong>THIS IS THE SAME LIST ROUTE THE REVIEWER USES, READ DIFFERENTLY.</strong>
 * The records are read from {@code GET /dashboard/v1/reviews/records}, which is the only
 * route that serves them over the staff token — so the administrator and the reviewer see
 * the SAME records, and a second list route would be a second implementation of the same
 * query that could drift from it.
 *
 * <p><strong>WHAT IS DIFFERENT IS THE AUTHORITY, AND THE AUTHORITY IS THE SERVER'S.</strong>
 * The server resolves the caller's branch scope before it builds the query: a maker is
 * confined to their own branch, an administrator reaches every branch of the tenant. So
 * this module does not narrow anything — it asks, and the server answers with what the
 * caller may see. That is why an administrator's console is a monitoring view rather than
 * a second implementation of the branch rule.
 *
 * <p><strong>AND NOTHING HERE DECIDES ANYTHING.</strong> There is no
 * {@code submitDecision} in this file. The administrator may read a request and may not
 * act on one, and the server refuses the decision with a 403 — so a client that offered
 * the button would offer an action the platform has already decided the administrator
 * does not have. The absence is the point: the console cannot act because the console
 * cannot.
 */

/**
 * The statuses the administrator monitors.
 *
 * <p><strong>THREE, AND THEY ARE THE THREE THE REQUIREMENT NAMES.</strong> A pending
 * request, an accepted one and a rejected one. The customer's journey states — in
 * progress, failed, abandoned — are NOT here: they are the customer's progress, not a
 * maker/checker request, and a monitoring console about the review workflow that listed
 * a customer's half-finished forms would be answering a different question.
 */
export const MONITORED_STATUSES = ['PENDING_MAKER', 'PENDING_CHECKER', 'ACCEPTED', 'REJECTED'] as const;

/**
 * The statuses the administrator may filter to.
 *
 * <p><strong>"PENDING" IS TWO STATUSES, SO IT IS NOT ONE OF THEM.</strong> A request
 * waiting for the maker and a request waiting for the checker are different states with
 * different queues, and an administrator asking "what is waiting?" wants to tell them
 * apart. So the filter offers the four concrete statuses and an "all" that means every
 * one of them — and the two pending states are labelled by the queue they wait in.
 */
export const MONITORED_FILTER_STATUSES = [
  'PENDING_MAKER',
  'PENDING_CHECKER',
  'ACCEPTED',
  'REJECTED',
] as const;

/**
 * The filters on the administrator's monitoring list.
 *
 * <p><strong>THEY ARE THE SERVER'S FILTERS, NOT THE CLIENT'S.</strong> Every control maps
 * onto a query parameter the list route already takes, because a client-side filter can
 * only filter what was fetched — and the administrator's list is a page of a larger set,
 * so filtering the page would silently show fewer records than the bank has.
 */
export interface MonitoringFilters {
  /** The status to filter on, or null for every monitored status. */
  status: string | null;
  /** The branch to filter on, or null for every branch. */
  branchCode: string | null;
  /** The start of the date range, as an ISO instant, or null. */
  from: string | null;
  /** The end of the date range, as an ISO instant, or null. */
  to: string | null;
  /** The zero-based page index. */
  page: number;
  /** The page size. */
  size: number;
}

/**
 * The filters with nothing set — every monitored request, first page.
 */
export const NO_MONITORING_FILTERS: MonitoringFilters = {
  status: null,
  branchCode: null,
  from: null,
  to: null,
  page: 0,
  size: 25,
};

/**
 * The statuses a filter asks for.
 *
 * <p><strong>AN UNFILTERED LIST IS ALL FOUR, NOT "EVERY STATUS IN THE SYSTEM".</strong>
 * The list route takes one status at a time, so an unfiltered monitoring list is four
 * requests merged. It is four, and not seven: the customer's journey states are not
 * monitored requests, and asking for them would put a customer's unfinished form on a
 * compliance console.
 *
 * @param filters the filters
 * @returns the statuses to ask the server for
 */
export function monitoredStatusesToFetch(filters: MonitoringFilters): string[] {
  if (filters.status !== null) {
    return [filters.status];
  }

  return [...MONITORED_STATUSES];
}

/**
 * Lists the requests the administrator is monitoring.
 *
 * <p><strong>THE MERGE DE-DUPLICATES ON THE RECORD ID.</strong> A case that sits in
 * neither queue cannot appear twice, but the merge is defensive anyway: the four requests
 * are made in parallel and a case that changed state between two of them could otherwise
 * appear under both its old and its new status.
 *
 * <p><strong>AND THE TOTAL IS THE MERGED SIZE, NOT THE SUM OF THE TOTALS.</strong> The
 * server's total is per status, and summing four totals would count a case twice. The
 * merged size is the honest number of requests on the page.
 *
 * @param filters the filters
 * @returns the page of records
 */
export async function listMonitoredRecords(
  filters: MonitoringFilters,
): Promise<ReviewRecordPage> {
  const statuses = monitoredStatusesToFetch(filters);

  const pages = await Promise.all(
    statuses.map((status) =>
      apiRequest<ReviewRecordPage>({
        path: '/dashboard/v1/reviews/records',
        auth: 'staff',
        query: {
          status,
          branchCode: filters.branchCode ?? undefined,
          from: filters.from ?? undefined,
          to: filters.to ?? undefined,
          page: filters.page,
          size: filters.size,
        },
      }),
    ),
  );

  const merged = new Map<string, ReviewRecord>();
  for (const page of pages) {
    for (const record of page.records) {
      merged.set(record.recordId, record);
    }
  }

  return {
    records: [...merged.values()],
    page: {
      page: filters.page,
      size: filters.size,
      total: merged.size,
    },
  };
}

/**
 * Fetches one request, with its decision trail.
 *
 * <p><strong>THE ADMINISTRATOR MAY READ A REQUEST THEY MAY NOT ACT ON.</strong> The
 * route returns the record and the trail of what the maker and the checker did — which
 * is exactly the "identify relevant Maker/Checker information" the requirement asks for.
 *
 * @param id the session id or the application id
 * @returns the record
 */
export async function fetchMonitoredRecord(id: string): Promise<ReviewRecord> {
  return apiRequest<ReviewRecord>({
    path: `/dashboard/v1/reviews/records/${encodeURIComponent(id)}`,
    auth: 'staff',
  });
}
