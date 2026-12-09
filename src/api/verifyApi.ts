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
  /** The OCR fields, after a document step. */
  ocrFields?: OcrFieldResponse[];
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
 * The response to {@code POST /verify/v1/resume}.
 */
export interface ResumeResponse {
  /** Whether a resume link was sent. */
  linkSent: boolean;
  /** Whether an OTP was sent instead. */
  otpSent: boolean;
  /** The LAST FOUR DIGITS of the phone, for the customer to confirm. */
  phoneLastDigits?: string;
  /** The resume token, when the tenant returns it in the response. */
  resumeToken?: string;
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
 */
export interface HandoffExchangeResponse {
  /** The session's id. */
  sessionId: string;
  /** The session token. The client stores it in memory and nowhere else. */
  sessionToken: string;
  /** The customer's own reference. */
  customerReference: string;
  /** The LAST FOUR DIGITS of the phone. */
  phoneLastDigits?: string;
}

/**
 * Reads the current session state.
 *
 * <p>This is the call that tells the app which steps exist, which are done, and what is
 * next. The step list comes from here and nowhere else — the frontend never hardcodes it.
 */
export async function getSessionState(
  options: Partial<Omit<RequestOptions, 'path' | 'method'>> = {},
): Promise<SessionStateResponse> {
  return apiRequest<SessionStateResponse>({
    ...options,
    path: '/verify/v1/session',
    method: 'GET',
    auth: 'session',
  });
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
  return apiRequest<StepSubmissionResponse>({
    ...options,
    path: `/verify/v1/steps/${encodeURIComponent(stepType)}`,
    method: 'POST',
    body: payload,
    auth: 'session',
  });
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
 * Resumes a session.
 *
 * <p>The customer gives a phone number, and the server sends a resume link. Or they give
 * an OTP they received, and the server resumes the session directly.
 */
export async function resumeSession(
  payload: { phone?: string; otp?: string; customerReference?: string },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<ResumeResponse> {
  return apiRequest<ResumeResponse>({
    ...options,
    path: '/verify/v1/resume',
    method: 'POST',
    body: payload,
    // The resume call is made BEFORE the customer has a session token — that is the point
    // of it. So it is the one call on this path that is unauthenticated.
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
    path: '/verify/v1/handoff',
    method: 'POST',
    body: payload,
    auth: 'none',
  });
}
