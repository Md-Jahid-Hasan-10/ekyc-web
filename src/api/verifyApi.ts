import { apiRequest, type RequestOptions } from './client';

/**
 * The customer-facing hosted-flow API.
 *
 * <p>Every endpoint here lives under {@code /verify/v1/} and is authenticated with the
 * customer's SESSION token, not a staff token. The client distinguishes them, so a customer
 * token can never be sent to a staff endpoint or the other way round.
 *
 * <p><strong>Why there is one generic step endpoint.</strong> The server's step registry
 * decides what is legal — the prerequisites, the replay guard, the tenant's enabled steps.
 * So adding a step to the product adds no endpoint here, and the client never has to know
 * the full list of steps. It knows the endpoint and the step type the server told it about.
 */

/**
 * One step in the customer's journey, as the server describes it.
 */
export interface ServerStep {
  /** The step's type, e.g. {@code PHONE_OTP}. */
  type: string;
  /** The step's position, zero-based. */
  index: number;
  /** Whether the customer has already completed it. */
  completed: boolean;
  /** The step's configuration — what the UI needs to render it. */
  config?: Record<string, unknown>;
  /** The steps that must be completed before this one. */
  prerequisites?: string[];
}

/**
 * The response to {@code GET /verify/v1/session}.
 */
export interface SessionStateResponse {
  /** The session's id. */
  sessionId: string;
  /** The customer's own reference. */
  customerReference: string;
  /** The session's status. */
  status: string;
  /** The steps the tenant has enabled, in order. */
  enabledSteps: ServerStep[];
  /** The step types the customer has completed. */
  completedSteps: string[];
  /** The next step the customer should do, if any. */
  nextStep: ServerStep | null;
  /** How far through the journey the customer is. */
  progress: {
    /** How many steps are done. */
    completed: number;
    /** How many steps there are in total. */
    total: number;
  };
  /** When the session expires. */
  expiresAt?: string;
  /** The LAST FOUR DIGITS of the phone, when the tenant revealed it. */
  phoneLastDigits?: string;
  /** The record id, once the application exists. */
  recordId?: string;
  /** Which step the customer failed on, if the journey failed. */
  failedAtStep?: string | null;
  /**
   * The origins allowed to embed this flow, from the tenant's configuration.
   *
   * <p><strong>WHY THE CLIENT NEEDS THEM.</strong> The server uses them to set the
   * {@code frame-ancestors} CSP, which is what actually prevents a rogue site from
   * framing the flow. But the client needs them too — as the {@code targetOrigin} of the
   * status messages the app posts to its parent. A {@code postMessage} with {@code '*'}
   * would deliver the customer's progress to whatever window happens to be the parent,
   * so the message is addressed to an explicit origin or not sent at all.
   *
   * <p>Absent until the server's task 4.9 sends it. When it is absent, no status
   * message is posted — the journey works, the bank just does not get told.
   */
  frameAncestors?: string[];
}

/**
 * What the server may send where the client reads a {@link SessionStateResponse}.
 *
 * <p><strong>WHY THE CLIENT ACCEPTS TWO SHAPES.</strong> The server used to name the
 * step lists {@code enabled} and {@code completed}, and the step's own fields
 * {@code stepType} and {@code position}. The client reads {@code enabledSteps},
 * {@code completedSteps}, {@code type} and {@code index}. When the two disagree, every
 * field the client reads is {@code undefined} — and the customer sees an empty journey
 * with no error anywhere, which is the worst possible failure: a silent one.
 *
 * <p>So the client maps the server's answer onto its own shape AT THE BOUNDARY, and
 * accepts both vocabularies while doing it. The rest of the app — the hook, the store,
 * every step component — reads one shape and only one shape, so there is exactly one
 * place where the wire is interpreted.
 *
 * <p><strong>THE MAPPING IS NOT A LAYER OF DEFENSIVENESS FOR ITS OWN SAKE.</strong> It
 * is what makes a rename on either side a non-event for the customer's journey. The
 * server now sends the client's names, so the mapping is a straight copy; but a server
 * that has not been redeployed yet, a proxy that rewrites a field, or a future
 * vocabulary change all land here rather than in a blank screen.
 */
interface RawSessionState {
  sessionId?: unknown;
  customerReference?: unknown;
  status?: unknown;
  enabledSteps?: unknown;
  enabled?: unknown;
  completedSteps?: unknown;
  completed?: unknown;
  nextStep?: unknown;
  next?: unknown;
  progress?: unknown;
  expiresAt?: unknown;
  phoneLastDigits?: unknown;
  recordId?: unknown;
  failedAtStep?: unknown;
  frameAncestors?: unknown;
}

/**
 * Reads a value as a string, or undefined.
 */
function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/**
 * Reads a value as a list, or an empty list.
 */
function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Maps one step from the server's shape onto the client's.
 *
 * <p>The step's type is read from {@code type} or {@code stepType}, its position from
 * {@code index} or {@code position}, and whether it is done from {@code completed} or
 * from the status being one of the three that mean "finished".
 */
function normaliseStep(raw: unknown): ServerStep {
  const step = (raw ?? {}) as Record<string, unknown>;

  const type = asString(step.type) ?? asString(step.stepType) ?? '';

  const index =
    typeof step.index === 'number'
      ? step.index
      : typeof step.position === 'number'
        ? step.position
        : 0;

  // THE COMPLETION FLAG IS READ FROM THE FLAG OR FROM THE STATUS.
  //
  // The server sends a boolean when it sends the client's shape, and the five-value
  // status when it sends its own. Three of those statuses mean "done" — SUCCESS,
  // SKIPPED and NOT_APPLICABLE — and the customer must not be asked to do a step that
  // was skipped. So the status is read with the same rule the server's own
  // `isComplete()` uses.
  const status = asString(step.status);
  const completedFromStatus =
    status === 'SUCCESS' || status === 'SKIPPED' || status === 'NOT_APPLICABLE';

  const completed = typeof step.completed === 'boolean' ? step.completed : completedFromStatus;

  const config =
    step.config !== null && typeof step.config === 'object' && !Array.isArray(step.config)
      ? (step.config as Record<string, unknown>)
      : undefined;

  const prerequisites = asArray(step.prerequisites)
    .concat(asArray(step.dependsOn))
    .filter((value): value is string => typeof value === 'string');

  return { type, index, completed, config, prerequisites };
}

/**
 * Maps the server's session state onto the client's shape.
 *
 * @param raw the server's answer
 * @return the client's shape
 */
export function normaliseSessionState(raw: RawSessionState): SessionStateResponse {
  const enabledSteps = asArray(raw.enabledSteps ?? raw.enabled).map(normaliseStep);
  const completedSteps = asArray(raw.completedSteps ?? raw.completed).map((value) => {
    // The completed list is normally a list of step TYPES. A server that sends the
    // full step objects instead is also understood — the type is read out of each.
    const asType = asString(value);
    if (asType !== undefined) {
      return asType;
    }
    return normaliseStep(value).type;
  });

  const nextStepRaw = raw.nextStep ?? raw.next;
  const nextStep =
    nextStepRaw === null || nextStepRaw === undefined ? null : normaliseStep(nextStepRaw);

  const progressRaw = (raw.progress ?? {}) as Record<string, unknown>;
  const completedCount =
    typeof progressRaw.completed === 'number' ? progressRaw.completed : completedSteps.length;
  const totalCount =
    typeof progressRaw.total === 'number' ? progressRaw.total : enabledSteps.length;

  return {
    sessionId: asString(raw.sessionId) ?? '',
    customerReference: asString(raw.customerReference) ?? '',
    status: asString(raw.status) ?? 'IN_PROGRESS',
    enabledSteps,
    completedSteps,
    nextStep,
    progress: { completed: completedCount, total: totalCount },
    expiresAt: asString(raw.expiresAt),
    phoneLastDigits: asString(raw.phoneLastDigits),
    recordId: asString(raw.recordId),
    failedAtStep: asString(raw.failedAtStep) ?? null,
    frameAncestors: asArray(raw.frameAncestors).filter(
      (value): value is string => typeof value === 'string',
    ),
  };
}

/**
 * The response to a step submission.
 */
export interface StepSubmissionResponse {
  /** The step's type, echoed back. */
  stepType: string;
  /** Whether the step passed. */
  passed: boolean;
  /** The next step, if there is one. */
  nextStep: ServerStep | null;
  /** The steps that are now complete. */
  completedSteps: string[];
  /** The reason the step failed, when it did not pass. */
  failureReason?: string;
  /** The server's hint about what happens next. */
  nextStepHint?: string;
  /** Whether the step had already been completed — a replay, not a failure. */
  alreadyCompleted?: boolean;
  /**
   * The answers the platform holds, keyed by step type.
   *
   * <p><strong>WHY THIS IS HERE AND NOT ONLY ON THE RESUME PATH.</strong> The server
   * sends the saved answers with every step submission, because a step submission can
   * be a REVISIT — the customer went back and changed something. Without the saved data
   * the client would have to guess which answer the platform now holds, and a stale
   * local copy would be shown as the customer's own.
   */
  savedData?: Record<string, unknown>;
  /** The OCR fields, after a document step. */
  ocrFields?: OcrFieldResponse[];
  /**
   * The session this number's live journey already lives in.
   *
   * <p><strong>WHY THE SERVER SENDS THIS.</strong> One mobile number may have one KYC
   * per bank. When a customer arrives through a fresh dashboard link and proves a number
   * that already has an unfinished journey at this bank, the platform reuses that
   * journey rather than starting a second one — and the fresh link's session is marked
   * SUPERSEDED. This field is the id of the journey that holds the customer's answers,
   * so the client can move them there instead of continuing in an empty shell.
   *
   * <p>It is null for every step that is not a phone verification, and null when the
   * number has no other journey.
   */
  existingSessionId?: string | null;
  /**
   * The fresh credential for that live journey.
   *
   * <p><strong>WHY IT TRAVELS WITH THE SESSION'S ID.</strong> The customer proved the
   * number is theirs with the OTP code, so the platform can move them to the journey the
   * number is bound to. That journey carries ONE credential, and the old one is replaced —
   * so the customer is handed the fresh one, and they hold it for the rest of the
   * journey. It is null whenever {@link existingSessionId} is.
   */
  existingSessionToken?: string | null;
}

/**
 * One field the OCR read.
 */
export interface OcrFieldResponse {
  /** The field's name. */
  field: string;
  /** What the OCR read. */
  value: string;
  /** The OCR's confidence in the value, 0 to 1. */
  confidence: number;
  /** Whether the field is critical — a correction to it raises the risk. */
  critical: boolean;
}

/**
 * What the server may send where the client reads a {@link StepSubmissionResponse}.
 */
interface RawStepSubmission {
  stepType?: unknown;
  type?: unknown;
  status?: unknown;
  passed?: unknown;
  nextStep?: unknown;
  next?: unknown;
  completedSteps?: unknown;
  completed?: unknown;
  failureReason?: unknown;
  reasonCode?: unknown;
  nextStepHint?: unknown;
  alreadyCompleted?: unknown;
  ocrFields?: unknown;
  savedData?: unknown;
  existingSessionId?: unknown;
  existingSessionToken?: unknown;
}

/**
 * Maps the server's step-submission answer onto the client's shape.
 *
 * <p><strong>WHY `passed` IS READ FROM THE STATUS AS WELL.</strong> The server names the
 * outcome {@code status} with five values, and the client asks one question: did it
 * pass? Only {@code SUCCESS} means yes — a {@code SKIPPED} step was not attempted, and a
 * {@code FAILED} one was refused. So the status is read with the platform's own
 * predicate rather than with the client's broader "is it over" one.
 *
 * @param raw the server's answer
 * @return the client's shape
 */
export function normaliseStepSubmission(raw: RawStepSubmission): StepSubmissionResponse {
  const status = asString(raw.status);

  const passed =
    typeof raw.passed === 'boolean' ? raw.passed : status === 'SUCCESS';

  const nextStepRaw = raw.nextStep ?? raw.next;
  const nextStep =
    nextStepRaw === null || nextStepRaw === undefined ? null : normaliseStep(nextStepRaw);

  const completedSteps = asArray(raw.completedSteps ?? raw.completed).map((value) => {
    const asType = asString(value);
    if (asType !== undefined) {
      return asType;
    }
    return normaliseStep(value).type;
  });

  const ocrFields = asArray(raw.ocrFields)
    .filter((value): value is Record<string, unknown> => {
      return value !== null && typeof value === 'object' && !Array.isArray(value);
    })
    .map((field) => ({
      field: asString(field.field) ?? '',
      value: asString(field.value) ?? '',
      confidence: typeof field.confidence === 'number' ? field.confidence : 0,
      critical: field.critical === true,
    }));

  const savedDataRaw = raw.savedData;
  const savedData =
    savedDataRaw !== null &&
    typeof savedDataRaw === 'object' &&
    !Array.isArray(savedDataRaw)
      ? (savedDataRaw as Record<string, unknown>)
      : undefined;

  return {
    stepType: asString(raw.stepType) ?? asString(raw.type) ?? '',
    passed,
    nextStep,
    completedSteps,
    failureReason: asString(raw.failureReason) ?? asString(raw.reasonCode),
    nextStepHint: asString(raw.nextStepHint),
    alreadyCompleted: raw.alreadyCompleted === true,
    savedData,
    ocrFields,
    existingSessionId: asString(raw.existingSessionId) ?? null,
    existingSessionToken: asString(raw.existingSessionToken) ?? null,
  };
}

/**
 * One correction, as the customer sends it.
 *
 * <p><strong>WHY THE ORIGINAL IS SENT ALONGSIDE THE CORRECTION.</strong> Task 8.12
 * requires that the original OCR value is preserved and never overwritten, so the
 * server writes the correction into a SEPARATE column and leaves the original alone.
 * Sending the original here means the server's correction record says what was
 * corrected — "from X to Y" — rather than only what it became, which is what an
 * auditor asks for.
 *
 * <p>The client sending the original does not let it overwrite anything: the server's
 * trigger refuses any write to the original column regardless of what the request body
 * says. The field is here so the correction is recorded against the reading it
 * corrects, not so the client can replace it.
 */
export interface OcrCorrectionRequest {
  /** The field's name. */
  field: string;
  /** What the OCR read. */
  originalValue: string;
  /** What the customer says it said. */
  correctedValue: string;
}

/**
 * The response to {@code POST /verify/v1/resume/continue}.
 *
 * <p><strong>THE PROGRESS HERE IS THE SAME SHAPE AS THE SESSION ENDPOINT'S.</strong> The
 * client reads one vocabulary for the journey's progress, and it must not have to learn a
 * second one for the resumed case. So the progress object is the SAME record the session
 * endpoint returns — not a paraphrase of it.
 */
export interface ContinuationResponse {
  /** The fresh session token, shown exactly once. */
  sessionToken: string;
  /** The session the journey belongs to. */
  session: {
    /** The session's id. */
    sessionId: string;
    /** The customer's own reference. */
    customerReference: string;
    /** The session's status. */
    status: string;
    /** The step the customer is on, if any. */
    currentStep?: string | null;
    /** The step's index. */
    currentStepIndex?: number;
    /** The configuration version this session is pinned to. */
    configVersionId?: string;
    /** When the session's window closes. */
    expiresAt?: string;
    /** When the session was created. */
    createdAt?: string;
  };
  /** The journey's progress — the same shape as {@link SessionStateResponse}'s. */
  progress: {
    /** The session's id. */
    sessionId: string;
    /** The customer's own reference. */
    customerReference: string;
    /** The session's status. */
    status: string;
    /** The steps the tenant has enabled, in order. */
    enabledSteps: ServerStep[];
    /** The step types the customer has completed. */
    completedSteps: string[];
    /** The next step the customer should do, if any. */
    nextStep: ServerStep | null;
    /** How far through the journey the customer is. */
    progress: {
      /** How many steps are done. */
      completed: number;
      /** How many steps there are in total. */
      total: number;
    };
    /** When the session expires. */
    expiresAt?: string;
    /** Which step the customer failed on, if the journey failed. */
    failedAtStep?: string | null;
  };
  /**
   * The answers the customer has already given, keyed by step type.
   *
   * <p><strong>WHY THIS IS A LOOSE MAP AND NOT A TYPED RECORD.</strong> The saved data is
   * whatever the server recorded for the steps it read, and the client does not know which
   * steps those are — the tenant configures the journey. A typed shape would have to be
   * updated every time the server learns to carry another step's result, and the client
   * would have to know the answer's shape for a step it may never render.
   */
  savedData: Record<string, unknown>;
}

/**
 * The response to {@code POST /verify/v1/submit}.
 */
export interface SubmitResponse {
  /** The record id. */
  recordId: string;
  /** The session's status after submission. */
  status: string;
  /** The application id. */
  applicationId?: string;
}

/**
 * The handoff exchange — the customer's first contact with the flow.
 *
 * <p>The bank gives the customer a URL carrying a handoff code; the customer exchanges it
 * for a session token here.
 *
 * <p><strong>THE SERVER NESTS THE SESSION UNDER {@code session}.</strong> The response is
 * `{sessionToken, session: {sessionId, customerReference, status, currentStep, ...}}` — the
 * token is a SIBLING of the session, not a field of it. The token is what authorises the
 * customer; the session is what it authorises.
 */
export interface HandoffExchangeResponse {
  /** The session token. The client stores it in memory and nowhere else. */
  sessionToken: string;
  /** The session the token authorises. */
  session: {
    /** The session's id. */
    sessionId: string;
    /** The customer's own reference. */
    customerReference: string;
    /** The session's status. `IN_PROGRESS` for a fresh journey. */
    status: string;
    /** The step the session is on, if any. */
    currentStep?: string | null;
    /** The step's index. */
    currentStepIndex?: number;
    /** The configuration version this session is pinned to. */
    configVersionId?: string;
    /** When the session's window closes. */
    expiresAt?: string;
    /** When the session was created. */
    createdAt?: string;
  };
  /** The LAST FOUR DIGITS of the phone. */
  phoneLastDigits?: string;
}

/**
 * Reads the current session state.
 *
 * <p>This is the call that tells the app which steps exist, which are done, and what is
 * next. The step list comes from here and nowhere else — the frontend never hardcodes it.
 *
 * <p><strong>THE ANSWER IS MAPPED AT THIS BOUNDARY.</strong> The server's vocabulary
 * and the client's are not the same, and the mapping happens here so that nothing
 * downstream has to know about it. See {@link normaliseSessionState}.
 */
export async function getSessionState(
  options: Partial<Omit<RequestOptions, 'path' | 'method'>> = {},
): Promise<SessionStateResponse> {
  const raw = await apiRequest<RawSessionState>({
    ...options,
    path: '/verify/v1/session',
    method: 'GET',
    auth: 'session',
  });
  return normaliseSessionState(raw);
}

/**
 * Submits a step.
 *
 * <p><strong>Every step goes through this one function.</strong> The step type is in the
 * path, and the server's registry decides whether the submission is legal. The client does
 * not second-guess that — it cannot know the prerequisites, and a client-side check would
 * be a second, drifting copy of the server's rules.
 *
 * @param stepType the step's type, e.g. {@code PHONE_OTP}
 * @param payload the step's payload, shaped by that step's schema
 */
export async function submitStep(
  stepType: string,
  payload: Record<string, unknown> = {},
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<StepSubmissionResponse> {
  const raw = await apiRequest<RawStepSubmission>({
    ...options,
    path: `/verify/v1/steps/${encodeURIComponent(stepType)}`,
    method: 'POST',
    body: payload,
    auth: 'session',
  });
  return normaliseStepSubmission(raw);
}

/**
 * Submits the application for review.
 */
export async function submitApplication(
  options: Partial<Omit<RequestOptions, 'path' | 'method'>> = {},
): Promise<SubmitResponse> {
  return apiRequest<SubmitResponse>({
    ...options,
    path: '/verify/v1/submit',
    method: 'POST',
    body: {},
    auth: 'session',
  });
}

/**
 * A stored photograph's facts, as the server reports them.
 */
export interface StoredStepImage {
  /** The image's id. */
  id: string;
  /** The step it belongs to. */
  stepType: string;
  /** Which side — 'FRONT', 'BACK' or 'SELFIE'. */
  side: string;
  /** Its verified content type. */
  contentType: string;
  /** How many bytes it is. */
  byteSize: number;
  /** The SHA-256 of the bytes. */
  sha256: string;
}

/**
 * Uploads a photograph taken during a step.
 *
 * <p><strong>WHY THE BYTES GO UP AND THE STEP'S RESULT NAMES THEM.</strong> The result
 * says what happened — "the card was verified" — and the photograph is the evidence. If
 * the bytes were inside the result, then every read of that result would read a
 * photograph, and the result table is read on every list, every filter and every export.
 *
 * <p><strong>AND WHY THE SIDES ARE SEPARATE CALLS.</strong> A multipart request with two
 * parts would be one round trip instead of two, and the server would have to decide what
 * to do when one part arrived and the other did not. Two calls are simpler to reason
 * about: a failed front upload leaves the front absent, and the customer is told the
 * FRONT is missing — not that "the upload failed".
 *
 * <p><strong>AND WHY THE ORDER MATTERS.</strong> A photograph uploaded for a step the
 * customer then abandons is an orphan the platform cannot know about. So the photographs
 * are uploaded when the customer accepts them, and the step's result — submitted
 * afterwards — is what says the step was taken.
 *
 * @param stepType the step the photograph belongs to
 * @param side which side — 'FRONT', 'BACK' or 'SELFIE'
 * @param image the photograph
 * @returns the stored image's facts
 */
export async function uploadStepImage(
  stepType: string,
  side: string,
  image: Blob,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'rawBody'>> = {},
): Promise<StoredStepImage> {
  const form = new FormData();
  form.append('side', side);
  form.append('file', image, `${side.toLowerCase()}.png`);

  return apiRequest<StoredStepImage>({
    ...options,
    path: `/verify/v1/steps/${encodeURIComponent(stepType)}/images`,
    method: 'POST',
    rawBody: form,
    auth: 'session',
    // A photograph on a slow connection can take a while, and the default timeout is
    // thirty seconds.
    timeoutMs: 60_000,
  });
}

/**
 * What the server says after it sends a code.
 */
export interface OtpIssuedResponse {
  /** Which channel the code went to — {@code PHONE} or {@code EMAIL}. */
  channel: string;
  /** When the code stops being valid. */
  expiresAt: string;
  /** How long the code is valid for, in seconds. */
  ttlSeconds: number;
}

/**
 * The channel a code is sent to.
 *
 * <p><strong>THE CHANNEL IS IN THE PATH, NOT THE BODY.</strong> The server has a
 * separate route per channel, so the client sends to the route that matches the
 * contact it holds. The body carries only the contact.
 */
export type OtpIssueChannel = 'phone' | 'email';

/**
 * Asks the server to send a code to a contact.
 *
 * <p><strong>SENDING A CODE AND VERIFYING A CODE ARE TWO DIFFERENT CALLS, AND THE CLIENT
 * MUST NOT CONFLATE THEM.</strong> The step endpoint verifies a code — it refuses a
 * submission that carries no code, with {@code session.otp_code_required}. So a "Send
 * code" button that posted the contact detail through the step endpoint asked the server
 * to verify a code that had not been typed, and the customer was told "The code you
 * entered was not sent." The send goes here, to the route that owns it.
 *
 * @param channel which channel the contact belongs to
 * @param contact the phone number or the email address
 */
export async function requestOtp(
  channel: OtpIssueChannel,
  contact: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<OtpIssuedResponse> {
  const path = channel === 'phone' ? '/verify/v1/otp/phone' : '/verify/v1/otp/email';
  const body =
    channel === 'phone' ? { phoneNumber: contact } : { emailAddress: contact };

  const raw = await apiRequest<RawOtpIssued>({
    ...options,
    path,
    method: 'POST',
    body,
    auth: 'session',
  });

  return {
    channel: typeof raw.channel === 'string' ? raw.channel : channel.toUpperCase(),
    expiresAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : '',
    ttlSeconds: typeof raw.ttlSeconds === 'number' ? raw.ttlSeconds : 0,
  };
}

/**
 * What the server may send where the client reads an {@link OtpIssuedResponse}.
 */
interface RawOtpIssued {
  channel?: unknown;
  expiresAt?: unknown;
  ttlSeconds?: unknown;
}

/**
 * Asks for a continuation code.
 *
 * <p><strong>THIS IS THE ROUTE THAT PICKS A JOURNEY BACK UP.</strong> The customer gives a
 * phone number, receives a code, and comes back with the code. The platform finds the
 * journey that number is bound to — in EVERY status, because the journey being picked up
 * is by definition one the customer walked away from — and hands it back.
 *
 * <p><strong>THE RESPONSE SAYS NOTHING ABOUT THE NUMBER.</strong> No masked number, no
 * "we found your journey", no count. The customer is told a code was sent and how long it
 * is valid for — and that is the same for every number.
 */
export async function requestContinuationCode(
  payload: { phone: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<ResumeCodeIssuedResponse> {
  return apiRequest<ResumeCodeIssuedResponse>({
    ...options,
    path: '/verify/v1/resume/continue/code',
    method: 'POST',
    body: { phoneNumber: payload.phone.trim() },
    auth: 'none',
  });
}

/**
 * The response to a request for a continuation code.
 */
export interface ResumeCodeIssuedResponse {
  /** When the code stops working. */
  expiresAt: string;
  /** How many seconds the code is valid for. */
  ttlSeconds: number;
}

/**
 * Picks a journey back up, by a phone number the customer has proved they own.
 *
 * <p><strong>THIS IS THE "COME BACK LATER" BUTTON.</strong> The customer types their phone
 * number, receives a code, and comes back with the code. The platform finds the journey
 * that number is bound to and hands it back — with the completed steps, the saved answers
 * and the next step — so the customer continues rather than starting again.
 *
 * <p><strong>IT IS UNAUTHENTICATED, AND IT HAS TO BE.</strong> The customer who needs this
 * is the one who no longer has a session token: they cleared it, or they closed the tab
 * and it was never persisted. So the route is exempt from the session-token requirement on
 * the server, and the call carries no token here.
 *
 * <p><strong>AND IT IS REFUSED, CLEARLY, WHEN THE JOURNEY CANNOT BE PICKED UP.</strong> A
 * submitted application is not reopened — the server says so, and names the status. An
 * expired session is not resurrected — the server says that too. Those are errors, and the
 * caller shows the customer what they were told.
 */
export async function continueJourney(
  payload: { phone: string; code: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<ContinuationResponse> {
  return apiRequest<ContinuationResponse>({
    ...options,
    path: '/verify/v1/resume/continue',
    method: 'POST',
    body: {
      phoneNumber: payload.phone.trim(),
      code: payload.code.trim(),
    },
    auth: 'none',
  });
}

/**
 * Asks which banks a number has an application that could be picked up.
 *
 * <p><strong>IT IS BEHIND THE CODE, AND THAT IS THE POINT.</strong> The answer names the
 * banks a phone number is known to — so without the code it would be an oracle: anybody who
 * knew a customer's number could learn which banks that customer had applied to. The code
 * is the proof that the caller is the customer, and the route is unreachable without it.
 *
 * <p><strong>ONLY BANKS THE NUMBER HAS SOMETHING IN ARE NAMED.</strong> The list is built
 * from the journeys the number resolves to, so a bank the customer has nothing in was never
 * asked about.
 *
 * <p><strong>AND THE NAMES ARE DISPLAY NAMES ONLY.</strong> There is no status, no contact
 * address and no customer reference in the response — the customer is choosing a bank to
 * continue in, and nothing else about the bank or the application is offered.
 *
 * @param payload the number, and the code that proves it is theirs
 */
export async function requestContinuationChoices(
  payload: { phone: string; code: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<ResumeChoicesResponse> {
  return apiRequest<ResumeChoicesResponse>({
    ...options,
    path: '/verify/v1/resume/continue/choices',
    method: 'POST',
    body: {
      phoneNumber: payload.phone.trim(),
      code: payload.code.trim(),
    },
    auth: 'none',
  });
}

/**
 * The banks a number may continue an application in.
 */
export interface ResumeChoicesResponse {
  /** The banks, each with its id and its display name. */
  banks: ResumeBankChoice[];
}

/**
 * One bank, in the customer's choice list.
 *
 * <p><strong>THE ID IS WHAT THE CUSTOMER CHOOSES BY, AND THE NAME IS WHAT THEY READ.</strong>
 * Nothing else about the bank is offered — not its status, not its contact address, not how
 * many applications it holds.
 */
export interface ResumeBankChoice {
  /** The bank's id, sent back in the continuation call. */
  clientId: string;
  /** The bank's display name. */
  displayName: string;
}

/**
 * Continues a journey in a bank the customer chose.
 *
 * <p><strong>THE CHOSEN BANK NARROWS THE SEARCH AND CANNOT WIDEN IT.</strong> The customer
 * verified their number, was offered the banks they have an application in, and picked one.
 * So the continuation is made IN THAT BANK — and naming a bank the number has nothing in
 * reaches no journey at all.
 *
 * @param payload the number, the code, and the chosen bank
 */
export async function continueJourneyInBank(
  payload: { phone: string; code: string; clientId: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<ContinuationResponse> {
  return apiRequest<ContinuationResponse>({
    ...options,
    path: '/verify/v1/resume/continue/bank',
    method: 'POST',
    body: {
      phoneNumber: payload.phone.trim(),
      code: payload.code.trim(),
      clientId: payload.clientId,
    },
    auth: 'none',
  });
}

/**
 * Exchanges a handoff code for a session.
 *
 * <p>This is the first call of the journey, and the only one that RETURNS a session token.
 * The client stores the token in memory — see {@code sessionStore}.
 */
export async function exchangeHandoff(
  payload: { handoffCode: string; handoffUrl?: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body' | 'auth'>> = {},
): Promise<HandoffExchangeResponse> {
  return apiRequest<HandoffExchangeResponse>({
    ...options,
    path: '/api/v1/sessions/exchange',
    method: 'POST',
    body: payload,
    auth: 'none',
  });
}
