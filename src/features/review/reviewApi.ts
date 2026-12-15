import { apiRequest, apiRequestBytes } from '@/api/client';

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
  /**
   * The branch's name, or null.
   *
   * <p><strong>WHY THE NAME IS CARRIED AND NOT RESOLVED BY THE APP.</strong> The branch
   * list is the tenant's, and it is read on the client pool — a pool the review console
   * does not hold a privilege on. So the platform resolves the name where it can reach
   * the branch, and the app shows what it was given.
   */
  branchName: string | null;
  /** The district the customer named, or null. */
  branchDistrict: string | null;
  /** The thana the customer named, or null. */
  branchThana: string | null;
  /** The steps that completed successfully. */
  completedSteps: string[];
  /** The step the journey failed at, or null. */
  failedAtStep: string | null;
  /** The phone, masked by the platform. */
  phoneMasked: string | null;
  /** The email, masked by the platform. */
  customerEmailMasked: string | null;
  /** The customer's questionnaire answers, as JSON, or null. */
  questionnaireAnswers: string | null;
  /** The NID verification's result, as JSON, or null. */
  nidResult: string | null;
  /**
   * The customer's particulars, as JSON, or null.
   *
   * <p><strong>WHY THESE FIVE ARE ON THE RECORD AND NOT READ LIVE.</strong> The record
   * module holds no privilege on the session's step results, so the facts were copied
   * onto the application at submission — the same reason the review model is on it.
   */
  customerInformation: string | null;
  /** The account type, as JSON, or null. */
  accountType: string | null;
  /** The account's money side, as JSON, or null. */
  accountInformation: string | null;
  /** The nominations, as JSON, or null. */
  nomineeInformation: string | null;
  /** The service choices, as JSON, or null. */
  serviceEnrollment: string | null;
  /**
   * The selfie step's result, as JSON, or null.
   *
   * <p><strong>WHY THIS IS ON THE RECORD AND NOT READ LIVE.</strong> The record module
   * holds no privilege on the session's step results, so the facts were copied onto the
   * application at submission — the same reason the review model is on it.
   */
  faceResult: string | null;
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

/**
 * THE STAFF ROLES, AND THE QUEUE EACH ONE WORKS.
 *
 * <p><strong>A MAKER WORKS THE MAKER QUEUE AND A CHECKER WORKS THE CHECKER QUEUE.</strong>
 * The two queues are two different JOBS — the first pair of eyes and the second pair — and
 * a reviewer's own staff role says which job they hold. So a maker's list is the maker
 * queue and a checker's list is the checker queue, and neither sees the other's work.
 *
 * <p><strong>AND THE ADMINS SEE BOTH QUEUES, DELIBERATELY.</strong> A tenant admin may
 * act on a case on behalf of a deactivated reviewer, so an admin's list is the union of
 * the two queues — the same carve-out the server's transition table makes.
 */
export const QUEUE_FOR_ROLE: Record<string, string> = {
  MAKER: 'PENDING_MAKER',
  CHECKER: 'PENDING_CHECKER',
};

/**
 * The statuses the given roles may work.
 *
 * <p><strong>THE ROLE LIST IS THE INPUT, AND A USER WITH NO ROLE GETS NOTHING.</strong> A
 * user who holds no queue role is not a reviewer and has no queue, so the list is empty
 * rather than "everything" — showing a checker the maker's cases because their role was
 * missing from the map would be the exact defect this is here to fix.
 *
 * @param roles the roles the server returned at login
 * @returns the statuses to ask for
 */
export function queuesForRoles(roles: string[]): string[] {
  const statuses: string[] = [];

  for (const role of roles) {
    const queue = QUEUE_FOR_ROLE[role];
    if (queue !== undefined && !statuses.includes(queue)) {
      statuses.push(queue);
    }
  }

  // THE TENANT ADMINISTRATOR SEES BOTH QUEUES. A tenant admin may act on a case on
  // behalf of a deactivated reviewer, so their list is the union of the two queues.
  //
  // NOT THE PLATFORM ADMINISTRATOR. The platform tier manages banks, not cases — a
  // bank's cases are judged by that bank's own staff — and the route itself refuses a
  // platform administrator, so granting them a queue here would be granting a queue to
  // somebody who can never open it.
  if (roles.includes('TENANT_ADMIN')) {
    for (const queue of REVIEW_QUEUE_STATUSES) {
      if (!statuses.includes(queue)) {
        statuses.push(queue);
      }
    }
  }

  return statuses;
}

/**
 * The risk grades a case can carry.
 *
 * <p><strong>EXACTLY THREE, AND THEY ARE THE CONTRACT'S THREE.</strong> The contract's
 * {@code RiskGrade} is {@code LOW}, {@code MEDIUM} and {@code HIGH}, and the database
 * refuses any other value. A fourth grade here would put a filter in front of a reviewer
 * that the server can never satisfy — the reviewer would pick it, get an empty list, and
 * read it as "there are no critical cases" rather than "that grade does not exist".
 *
 * <p>THE GRADES LIVE IN {@code ./riskApi}, ALONGSIDE THE SCORE THEY BELONG TO. The list
 * and the detail are two readers of one thing, and a grade in one place and a score in
 * another is a shape that can drift.
 */
export { RISK_GRADES } from './riskApi';

/**
 * THE STATUSES TO ASK FOR, GIVEN THE FILTERS AND THE REVIEWER'S ROLES.
 *
 * <p><strong>A NAMED QUEUE THE REVIEWER MAY NOT WORK IS NOT FETCHED AT ALL.</strong> The
 * filter is a request, and a request cannot widen an authority: a checker who asks for
 * the maker queue gets an empty list, not the maker's cases. Asking the server for a
 * queue the reviewer may not see and then hiding the rows would still have fetched them.
 *
 * <p><strong>AND THE DECIDED STATES ARE NOT QUEUES, SO EVERY REVIEWER MAY SEE THEM.</strong>
 * ACCEPTED and REJECTED are history — a case that is already decided — and every role may
 * look at the history of the tenant's cases. Only the two OPEN queues are worked.
 *
 * @param filters the filters
 * @param roles the reviewer's staff roles
 * @returns the statuses to ask the server for
 */
export function statusesToFetch(filters: ReviewFilters, roles: string[]): string[] {
  const allowed = queuesForRoles(roles);

  if (filters.status === null) {
    return allowed;
  }

  // A DECIDED STATE IS NOT A QUEUE — everybody may see it.
  const isQueue = (REVIEW_QUEUE_STATUSES as readonly string[]).includes(filters.status);
  if (!isQueue) {
    return [filters.status];
  }

  return allowed.includes(filters.status) ? [filters.status] : [];
}

/**
 * Lists the reviewer's cases.
 *
 * <p><strong>THE REVIEWER'S ROLE DECIDES WHICH QUEUE IS FETCHED.</strong> A maker asks
 * for the maker queue and a checker asks for the checker queue, so neither sees the
 * other's work. The API's list route takes exactly one status, so a queue that is not
 * one status is still two requests — and the merge de-duplicates on the record id,
 * because a case that sits in both queues would otherwise appear twice.
 *
 * <p><strong>AND THE ROLE CANNOT WIDEN THE LIST.</strong> When the reviewer has asked for
 * a named status, that status is used — but a reviewer may only see a queue their role
 * covers. A checker who put "PENDING_MAKER" into the filter gets an empty list rather
 * than the maker's queue, because the filter is a request and a request cannot widen an
 * authority. The decided states (ACCEPTED, REJECTED) are not queues and every reviewer
 * may see them, because a decided case is history and history belongs to everybody.
 *
 * @param filters the filters
 * @param roles the reviewer's staff roles
 * @returns the page of records
 */
export async function listRecords(
  filters: ReviewFilters,
  roles: string[] = [],
): Promise<ReviewRecordPage> {
  const statuses = statusesToFetch(filters, roles);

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
 * Fetches one of a case's photographs.
 *
 * <p><strong>WHY THIS IS A SEPARATE CALL AND NOT PART OF THE CASE.</strong> The case
 * carries the step's RESULT — the verdict and the image identifiers. The bytes are
 * served by their own route, because they live in the session schema and the case is
 * read from the record schema, and because a case list must not pull down three
 * photographs per row.
 *
 * @param id       the session id or the application id
 * @param stepType which step's photograph — 'NID_VERIFICATION' or 'FACE_VERIFICATION'
 * @param side     which side — 'FRONT', 'BACK' or 'SELFIE'
 * @returns the photograph's bytes
 */
export async function fetchCaseImage(
  id: string,
  stepType: string,
  side: string,
): Promise<Blob> {
  return apiRequestBytes({
    path:
      `/dashboard/v1/reviews/records/${encodeURIComponent(id)}` +
      `/images/${encodeURIComponent(stepType)}/${encodeURIComponent(side)}`,
    auth: 'staff',
    timeoutMs: 60_000,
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
