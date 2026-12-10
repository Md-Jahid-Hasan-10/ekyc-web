import { apiRequest } from '@/api/client';

/**
 * The reviewer's API.
 *
 * <p><strong>ONE CREDENTIAL, ONE ROUTE FAMILY.</strong> Everything here goes through
 * {@code /dashboard/v1/reviews/**}, which is behind the STAFF JWT. The reviewer signed in
 * with their own user and password, and that token is the only credential this app needs.
 *
 * <p><strong>WHY THERE IS NO API KEY HERE ANY MORE.</strong> The case list used to be read
 * through {@code GET /api/v1/kyc-records}, which is behind the API key — so the page asked a
 * human being to paste the bank's MACHINE credential into a browser, and the queue stayed
 * permanently empty without it. That was wrong twice over: an API key names a BANK and is a
 * server-to-server credential, so it has no business in a reviewer's browser; and the
 * four-eyes rule is about PEOPLE, so the person is the one whose credential must be
 * presented. The bank route still exists — a bank's own backend keeps integrating against
 * it — but the reviewer queue no longer needs it.
 *
 * <p><strong>AND NOTHING HERE COMPUTES A DECISION.</strong> The page renders what the API
 * allows. The four-eyes rule, the transition table and the queue a reviewer may act in are
 * the server's, and a second implementation here would drift from the first.
 */

/**
 * One record in the case list, as the reviewer's route serves it.
 *
 * <p><strong>THE SHAPE IS THE API'S, NOT THIS APP'S.</strong> The fields mirror what
 * {@code GET /dashboard/v1/reviews/records} returns, so a change to the server's response is
 * a change to this interface and not a silent mismatch that only shows up at runtime.
 */
export interface ReviewRecord {
  /** The record's identifier — the session id. */
  recordId: string;
  /** The customer's journey. */
  sessionId: string;
  /** The bank's case, or null for an attempt that was never submitted. */
  applicationId: string | null;
  /** The bank's identifier for the customer. */
  customerReference: string;
  /** The unified status. */
  status: string;
  /** APPROVE or REJECT, or null when the case is undecided. */
  verdict: string | null;
  /** Where the decision came from, or null. */
  decisionSource: string | null;
  /** The risk grade, or null. */
  riskGrade: string | null;
  /** The risk score, or null. */
  riskScore: number | null;
  /** The branch, or null. */
  branchCode: string | null;
  /** The steps that completed successfully. */
  completedSteps: string[];
  /** The step the journey failed at, or null. */
  failedAtStep: string | null;
  /** The phone, masked by the platform. */
  phoneMasked: string | null;
  /** The email, masked by the platform. */
  customerEmailMasked: string | null;
  /** The decision, or null. */
  decision: ReviewDecision | null;
  /** The decision trail. Empty in the list; populated by the single-record route. */
  trail: ReviewTrailEvent[];
  /** When the attempt was submitted, or null. */
  submittedAt: string | null;
  /** When the decision was made, or null. */
  decidedAt: string | null;
}

/**
 * Who decided, and why.
 */
export interface ReviewDecision {
  /** The reviewers, in the order they acted. */
  reviewers: ReviewReviewer[];
  /** The reason codes, distinct. */
  reasonCodes: string[];
}

/**
 * One reviewer's act.
 */
export interface ReviewReviewer {
  /** The role they held when they acted — MAKER or CHECKER. */
  role: string | null;
  /** What they did — APPROVE or REJECT. */
  action: string | null;
  /** Who they were. */
  userId: string | null;
  /** The reason code, or null. */
  reasonCode: string | null;
  /** When they acted. */
  decidedAt: string | null;
}

/**
 * One event in the decision trail.
 */
export interface ReviewTrailEvent {
  /** The event's identifier. */
  eventId: string;
  /** The tenant's chain position. */
  sequenceNumber: number;
  /** What happened. */
  eventType: string;
  /** The domain verb. */
  action: string | null;
  /** Who did it. */
  actorType: string | null;
  /** Which one. */
  actorId: string | null;
  /** When it happened. */
  occurredAt: string | null;
}

/**
 * A page of records.
 */
export interface ReviewRecordPage {
  /** The records on this page. */
  records: ReviewRecord[];
  /** The pagination metadata. */
  page: {
    /** The zero-based page index. */
    page: number;
    /** The page size. */
    size: number;
    /** How many records there are in total. */
    total: number;
  };
}

/**
 * The filters on the case list.
 *
 * <p><strong>THE AGE FILTER IS A RANGE, NOT A NUMBER.</strong> "Older than three days"
 * and "between two and five days" are both things a reviewer asks for, and the second one
 * is a range on the date the case was submitted. So the age filter is expressed as the
 * same {@code from}/{@code to} pair the API already takes, and the UI offers the
 * boundaries in days.
 */
export interface ReviewFilters {
  /** The status to filter on, or null for every status. */
  status: string | null;
  /** The risk grade to filter on, or null. */
  riskGrade: string | null;
  /** The branch to filter on, or null. */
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
 * The filters with nothing set — every case, first page.
 */
export const NO_FILTERS: ReviewFilters = {
  status: null,
  riskGrade: null,
  branchCode: null,
  from: null,
  to: null,
  page: 0,
  size: 25,
};

/**
 * The statuses a case can be in.
 *
 * <p><strong>THESE ARE THE TWO QUEUES PLUS THE DECIDED STATES.</strong> The API's list
 * route takes ONE status, so a filter of "no status" cannot be sent — the app fetches the
 * two review queues and merges them, and the decided states are shown when the reviewer
 * asks for them by name.
 */
export const REVIEW_STATUSES = [
  'PENDING_MAKER',
  'PENDING_CHECKER',
  'ACCEPTED',
  'REJECTED',
  'IN_PROGRESS',
  'FAILED',
  'ABANDONED',
] as const;

/** The statuses that are waiting for a reviewer. */
export const REVIEW_QUEUE_STATUSES = ['PENDING_MAKER', 'PENDING_CHECKER'] as const;

/** The risk grades a case can carry. */
export const RISK_GRADES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

/**
 * Lists the reviewer's cases.
 *
 * <p><strong>AND WHEN NO STATUS IS ASKED FOR, THE TWO QUEUES ARE FETCHED AND MERGED.</strong>
 * The API's list route takes exactly one status, so "every case" is not a request the
 * server can answer — it is two requests. The merge de-duplicates on the record id,
 * because a case that sits in both queues would otherwise appear twice.
 *
 * @param filters the filters
 * @returns the page of records
 */
export async function listRecords(filters: ReviewFilters): Promise<ReviewRecordPage> {
  const statuses: string[] =
    filters.status === null ? [...REVIEW_QUEUE_STATUSES] : [filters.status];

  const pages = await Promise.all(
    statuses.map((status) =>
      apiRequest<ReviewRecordPage>({
        path: '/dashboard/v1/reviews/records',
        auth: 'staff',
        query: {
          status,
          branchCode: filters.branchCode ?? undefined,
          riskGrade: filters.riskGrade ?? undefined,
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
 * Fetches one case, with its decision trail.
 *
 * @param id the session id or the application id
 * @returns the record
 */
export async function fetchRecord(id: string): Promise<ReviewRecord> {
  return apiRequest<ReviewRecord>({
    path: `/dashboard/v1/reviews/records/${encodeURIComponent(id)}`,
    auth: 'staff',
  });
}

/**
 * The reason codes the platform knows.
 *
 * @returns the codes, in enum order
 */
export async function fetchReasonCodes(): Promise<string[]> {
  return apiRequest<string[]>({
    path: '/dashboard/v1/reviews/reason-codes',
    auth: 'staff',
  });
}

/**
 * The outcome of a decision.
 */
export interface DecisionOutcome {
  /** The review that was written. */
  reviewId: string | null;
  /** The verdict, or null — a maker's approval produces no verdict yet. */
  verdict: string | null;
  /** Where the decision came from, or null. */
  decisionSource: string | null;
  /** The case's status after the decision. */
  status: string;
  /** The case's version after the decision. */
  version: number;
  /** When the decision was made. */
  decidedAt: string | null;
}

/**
 * Records a reviewer's action on a case.
 *
 * <p><strong>THE BODY CARRIES THE WHAT AND NEVER THE WHO.</strong> There is no reviewer
 * field, no actor field and no user field — the server takes the reviewer from the token's
 * {@code sub}. An identity the caller supplies is an identity the caller chooses, and the
 * four-eyes rule is precisely about not letting the caller choose who decided.
 *
 * @param applicationId the case
 * @param action APPROVE or REJECT
 * @param reasonCode the reason code, or null
 * @param comment the reviewer's comment, or null
 * @param expectedVersion the version the reviewer was looking at
 * @returns the outcome
 */
export async function submitDecision(
  applicationId: string,
  action: 'APPROVE' | 'REJECT',
  reasonCode: string | null,
  comment: string | null,
  expectedVersion: number | null,
): Promise<DecisionOutcome> {
  return apiRequest<DecisionOutcome>({
    path: `/dashboard/v1/reviews/${encodeURIComponent(applicationId)}/decision`,
    method: 'POST',
    auth: 'staff',
    body: {
      action,
      reasonCode: reasonCode ?? null,
      comment: comment ?? null,
      expectedVersion: expectedVersion ?? null,
    },
  });
}
