import {
  clearSessionToken,
  getSessionToken,
  setSessionToken,
} from '@/stores/sessionStore';
import {
  clearStoredRefreshToken,
  writeStoredEmail,
  writeStoredRefreshToken,
} from '@/stores/staffSessionStorage';

/**
 * The HTTP client.
 *
 * <p>Every call to the backend goes through {@link apiRequest}. It unwraps the
 * {@code ApiResponse} envelope, so no caller ever has to look at {@code data} and
 * {@code error} itself, and it attaches the correlation ID that makes a customer's
 * complaint traceable from the browser to the API log, to the worker's log, and to the
 * audit row.
 *
 * <p><strong>The envelope contract.</strong> The API returns
 * {@code {data, error, requestId}} — exactly one of {@code data} or {@code error} is
 * present, never both and never neither. On success this returns {@code data}; on failure
 * it throws an {@link ApiError} carrying the envelope's {@code code}, {@code message} and
 * {@code details}. The code is the stable machine-readable identifier a caller branches
 * on; the message is for humans and may change.
 */

/**
 * The error half of the envelope, as the API sends it.
 */
export interface ApiErrorBody {
  /** The stable machine-readable error identifier, e.g. {@code auth.invalid_credentials}. */
  code: string;
  /** The human-readable description. May change; never branch on it. */
  message: string;
  /** The structured specifics. Optional — an error with nothing to add carries an empty map. */
  details?: Record<string, unknown>;
}

/**
 * The envelope every response uses.
 */
export interface ApiEnvelope<T> {
  /** The payload, present only on success. */
  data?: T;
  /** The error, present only on failure. */
  error?: ApiErrorBody;
  /** The correlation id for this request. Never null. */
  requestId: string;
}

/**
 * The typed error every failed request throws.
 */
export class ApiError extends Error {
  /** The stable machine-readable identifier. Branch on THIS, not on the message. */
  readonly code: string;

  /** The structured specifics the API sent. */
  readonly details: Record<string, unknown>;

  /** The correlation id, so a customer can quote it and support can trace it. */
  readonly requestId: string;

  /** The HTTP status, when the failure was an HTTP-level one. */
  readonly status: number | null;

  constructor(
    code: string,
    message: string,
    details: Record<string, unknown> = {},
    requestId = '',
    status: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.status = status;

    // Restoring the prototype chain. Without this, `instanceof ApiError` is false for any
    // ApiError created by a subclassed Error — which is every ApiError, once the code is
    // compiled down to ES5, which is what `target: ES2020` avoids but a consumer's build
    // might not. A caller doing `catch (e) { if (e instanceof ApiError) ... }` would
    // silently take the wrong branch.
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  /** Whether this error is a specific code. */
  is(code: string): boolean {
    return this.code === code;
  }
}

/**
 * The error thrown when the request never reached the server.
 */
export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
    Object.setPrototypeOf(this, NetworkError.prototype);
  }
}

/**
 * The error thrown when the request took too long.
 */
export class TimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TimeoutError';
    Object.setPrototypeOf(this, TimeoutError.prototype);
  }
}

/**
 * How long a request may take before it is abandoned.
 *
 * <p>The default is generous because two of this app's calls are genuinely slow: the OCR
 * call and the liveness call both do real work on the server. A customer on a slow phone
 * with a slow connection is exactly the case the timeout has to survive.
 *
 * <p><strong>Why a timeout is better than hanging.</strong> A fetch with no timeout waits
 * forever. On a flaky mobile connection that is a spinner that never resolves, and the
 * customer has no way to tell the difference between "the server is thinking" and "the
 * request is dead". A timeout turns an infinite wait into an error the UI can show and the
 * customer can retry.
 */
export const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * The error codes the client raises itself, as opposed to codes the API sent.
 *
 * <p>These are distinguishable from an API error because the API never sends them — the
 * client raised them. A caller that wants to treat "the network is down" differently from
 * "the server said no" can branch on these.
 */
export const CLIENT_ERROR_CODES = {
  network: 'client.network_error',
  timeout: 'client.timeout',
  malformed: 'client.malformed_response',
  unauthorized: 'client.unauthorized',
} as const;

/**
 * Which token the request should use.
 *
 * <p>The app is dual-mode: a staff user in the reviewer app and a customer in the hosted
 * flow. They authenticate differently and carry different tokens, and a request made in
 * one context must not send the other's token.
 */
export type AuthContext =
  /** The customer's hosted-flow session token. */
  | 'session'
  /** The staff access token. */
  | 'staff'
  /** No token — the request is unauthenticated. */
  | 'none';

/**
 * The staff access token, held in memory for the same reason the session token is.
 *
 * <p>Kept separate from the session token so the two can never be sent interchangeably.
 */
let staffAccessToken: string | null = null;

/**
 * The staff refresh token, held in memory beside the access token.
 *
 * <p><strong>WHY IT IS HELD AT ALL.</strong> The server's sign-out route revokes a REFRESH
 * token, not an access token — a JWT cannot be revoked, so the only thing a sign-out can
 * actually destroy is the refresh token that mints new access tokens. Without this the
 * sign-out would clear the browser's copy of the access token and leave the refresh token
 * alive on the server, so anyone who had it could mint a new access token and carry on
 * working. The access token would also live out its remaining lifetime, which is 15
 * minutes — long enough for a person who walked away from a shared branch machine to still
 * be signed in.
 *
 * <p><strong>AND WHY IT IS ALSO WRITTEN TO STORAGE.</strong> A refresh token that lives only
 * in memory is a refresh token that a page reload destroys — and that is exactly the
 * "refreshing the browser logs me out" bug this session was asked to fix. The memory copy
 * remains the fast path; {@link staffSessionStorage} is the durable one, and the two are
 * written together by {@link setStaffRefreshToken}. The access token is deliberately NOT
 * persisted: it is short-lived, the server cannot revoke it, and a new one can always be
 * minted from the refresh token.
 *
 * <p><strong>THE CUSTOMER'S SESSION TOKEN IS A DIFFERENT CREDENTIAL AND A DIFFERENT RULE.</strong>
 * It is the customer's PII and it stays in memory only — see {@code sessionStore}.
 */
let staffRefreshToken: string | null = null;

/** Records the staff access token. */
export function setStaffAccessToken(token: string | null): void {
  staffAccessToken = token;
}

/** The staff access token, or null. */
export function getStaffAccessToken(): string | null {
  return staffAccessToken;
}

/**
 * Records the signed-in staff user's address, durably.
 *
 * <p><strong>WHY THE ADDRESS IS STORED AT ALL.</strong> The server's refresh response
 * carries the new tokens and the roles, but not the address — and the address is what the
 * staff store holds so the shell can show who is signed in. The refresh route does not
 * repeat it, so the client keeps its own copy from sign-in. It is a display value, not a
 * secret.
 */
export function setStaffEmail(email: string | null): void {
  writeStoredEmail(email);
}

/**
 * Records the staff refresh token, in memory AND in durable storage.
 *
 * <p><strong>BOTH WRITES HAPPEN, AND THE DURABLE ONE IS WHAT SURVIVES A RELOAD.</strong>
 * The memory copy is the fast path every request reads; the stored copy is what lets the
 * app mint a new access token after the browser has thrown the memory away.
 *
 * <p>Passing {@code null} clears both, so there is exactly one way to end a session and it
 * cannot leave a half-persisted credential behind.
 */
export function setStaffRefreshToken(token: string | null): void {
  staffRefreshToken = token;
  writeStoredRefreshToken(token);
}

/** The staff refresh token, or null. */
export function getStaffRefreshToken(): string | null {
  return staffRefreshToken;
}

/**
 * What to do when the server rejects the token.
 *
 * <p><strong>Why the customer flow and the staff app behave differently on a 401.</strong> A
 * staff user's 401 means "sign in again" — there is no other way for them to proceed. A
 * customer's 401 means their session expired, and the answer is the RESUME path: a link or
 * an OTP sent to their phone. Sending a customer to a login page they have no credentials
 * for is a dead end, and a dead end in the middle of a KYC journey is a failed customer.
 *
 * <p>This is why the client takes a context rather than assuming one behaviour.
 */
export type UnauthorizedHandler = (context: AuthContext) => void;

/**
 * The handler called on a 401.
 *
 * <p>Set by the app shell. It is a module-level hook rather than a parameter on every call
 * because every call site would otherwise have to thread it through.
 */
let onUnauthorized: UnauthorizedHandler | null = null;

/** Registers the 401 handler. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

/**
 * The options for one request.
 */
export interface RequestOptions {
  /** The HTTP method. Defaults to GET. */
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** The request body. Serialised as JSON. */
  body?: unknown;
  /**
   * A body that is sent AS-IS rather than serialised.
   *
   * <p><strong>WHY THIS EXISTS, AND WHY IT IS NOT THE ONLY WAY.</strong> A photograph is
   * a {@code FormData}, and the browser has to set the {@code Content-Type} itself — the
   * boundary is part of the header. So a caller that wants to upload a photograph cannot
   * use {@link body}, which stringifies and labels the request {@code application/json}.
   *
   * <p>So exactly one of {@code body} and {@code rawBody} may be given. When
   * {@code rawBody} is present, no {@code Content-Type} is set — the browser sets it,
   * with its boundary, and a hand-written one would not match.
   */
  rawBody?: BodyInit;
  /** Which token to attach. Defaults to 'none'. */
  auth?: AuthContext;
  /** The request's path, relative to the API root, e.g. {@code /api/v1/sessions}. */
  path: string;
  /** The query string parameters. */
  query?: Record<string, string | number | boolean | undefined>;
  /** Extra headers. These are merged over the defaults. */
  headers?: Record<string, string>;
  /** How long to wait, in milliseconds. */
  timeoutMs?: number;
  /** The correlation id to send. One is generated if this is absent. */
  correlationId?: string;
  /**
   * Whether a 401 should raise the unauthorized handler.
   *
   * <p>The refresh call itself sets this to false, so a failed refresh does not recurse
   * into another refresh.
   */
  skipUnauthorizedHandler?: boolean;
  /** How many times a 429 may be retried. Defaults to 1. */
  maxRetries?: number;
}

/**
 * Generates a correlation id.
 *
 * <p>A UUID is 36 characters, which fits inside the API's 64-character cap on the inbound
 * header — so the server accepts it and uses it as-is, rather than regenerating it and
 * breaking the trace.
 */
function newCorrelationId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }

  // Fallback for a browser without crypto.randomUUID. The shape is still a UUID, which
  // matters only for readability in a log — the server treats it as an opaque string.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = (Math.random() * 16) | 0;
    const value = character === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

/**
 * Builds the request URL, with the query string.
 */
function buildUrl(path: string, query: RequestOptions['query']): string {
  if (query === undefined) {
    return path;
  }

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      search.append(key, String(value));
    }
  }

  const queryString = search.toString();
  return queryString.length === 0 ? path : `${path}?${queryString}`;
}

/**
 * Reads the token for a context.
 */
function tokenFor(context: AuthContext): string | null {
  switch (context) {
    case 'session':
      return getSessionToken();
    case 'staff':
      return staffAccessToken;
    case 'none':
      return null;
  }
}

/**
 * Reads the {@code Retry-After} header.
 *
 * <p>The header is either a number of seconds or an HTTP date. The numeric form is what
 * this API sends; the date form is handled anyway because a proxy may rewrite it, and
 * parsing it wrong would mean retrying immediately against a server that asked for a
 * wait.
 *
 * @returns the delay in milliseconds, or null when the header is absent or unparseable
 */
export function parseRetryAfter(headerValue: string | null): number | null {
  if (headerValue === null) {
    return null;
  }

  const seconds = Number(headerValue);
  if (!Number.isNaN(seconds) && seconds >= 0) {
    return seconds * 1000;
  }

  const date = Date.parse(headerValue);
  if (Number.isNaN(date)) {
    return null;
  }

  return Math.max(0, date - Date.now());
}

/**
 * Waits for a while.
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Performs one HTTP request, with the timeout applied.
 */
async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  // A browser's AbortSignal.timeout() is not available everywhere the app runs, and
  // AbortController is. The controller is also what lets the timeout be CLEARED once the
  // response arrives — otherwise a fast response leaves a timer running that will later
  // abort an already-finished request.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new TimeoutError(`the request timed out after ${timeoutMs}ms`);
    }
    throw new NetworkError(
      error instanceof Error ? error.message : 'the request could not be sent',
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Makes an API call, unwraps the envelope, and returns the payload.
 *
 * <p>On success it returns the envelope's {@code data}. On failure it throws an
 * {@link ApiError}.
 *
 * @throws {ApiError} when the API returned an error envelope, or the response was not a
 *         well-formed envelope
 * @throws {NetworkError} when the request never reached the server
 * @throws {TimeoutError} when the request took too long
 */
export async function apiRequest<T>(options: RequestOptions): Promise<T> {
  const {
    method = 'GET',
    body,
    rawBody,
    auth = 'none',
    path,
    query,
    headers: extraHeaders,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    skipUnauthorizedHandler = false,
    maxRetries = 1,
  } = options;

  const correlationId = options.correlationId ?? newCorrelationId();
  const url = buildUrl(path, query);

  const headers: Record<string, string> = {
    'X-Correlation-Id': correlationId,
    ...extraHeaders,
  };

  if (body !== undefined && rawBody !== undefined) {
    // TWO BODIES IS A CALLER BUG, AND SENDING ONE OF THEM SILENTLY WOULD HIDE IT.
    throw new Error('A request may carry a body or a rawBody, not both.');
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const token = tokenFor(auth);
  if (token !== null) {
    // THE TWO TOKENS GO IN TWO DIFFERENT HEADERS, AND THE HEADER IS THE POINT.
    //
    // A STAFF JWT IS A BEARER TOKEN and goes in `Authorization: Bearer`. The API's
    // `JwtAuthenticationFilter` reads it there and refuses a session token on a staff
    // route.
    //
    // A CUSTOMER SESSION TOKEN IS NOT A BEARER TOKEN, and it goes in `X-Session-Token`.
    // The API's filter reads the customer credential from THAT header and nowhere else —
    // it never reads a session token out of `Authorization`, because a staff JWT and a
    // customer session must not be interchangeable.
    //
    // Sending the session token as `Authorization: Bearer` produced HTTP 401 on every
    // customer route, with a valid token and a valid session: the API simply was not
    // looking there. Found by RUNNING it — see the integration report of 09 Dec 2026.
    if (auth === 'staff') {
      headers['Authorization'] = `Bearer ${token}`;
    } else {
      headers['X-Session-Token'] = token;
    }
  }

  const init: RequestInit = {
    method,
    headers,
    // The session token lives in memory, so it cannot ride on a cookie. Without this,
    // the browser would attach its own cookies, and the API's tenant selection could be
    // driven by a cookie the app never set.
    credentials: 'omit',
  };

  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }

  if (rawBody !== undefined) {
    // THE CONTENT-TYPE IS NOT SET HERE, AND THAT IS DELIBERATE.
    //
    // A FormData body carries its own boundary, and the boundary is part of the
    // Content-Type header — so the browser has to write the header itself. A
    // hand-written 'multipart/form-data' without a boundary would be unparseable by
    // the server, and that failure is much harder to read than this comment.
    init.body = rawBody;
  }

  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const response = await fetchWithTimeout(url, init, timeoutMs);

    if (response.status === 429 && attempt < maxRetries) {
      const retryAfter = parseRetryAfter(response.headers.get('Retry-After'));
      // A missing or unparseable Retry-After means "retry soon" — a short fixed wait is
      // better than hammering the server with no wait at all.
      await delay(retryAfter ?? 1000);
      attempt++;
      continue;
    }

    // The correlation id the server echoed back is the one to report. It is the same
    // value we sent, but reading it from the response means a server that REPLACED it —
    // because ours was too long, or malformed — is reported faithfully.
    const echoedCorrelationId = response.headers.get('X-Correlation-Id');
    const responseCorrelationId = echoedCorrelationId ?? correlationId;

    if (response.status === 401 && !skipUnauthorizedHandler) {
      // The token is rejected. Clear it BEFORE the handler runs, so the handler cannot
      // read a token the server has already refused.
      if (auth === 'session') {
        clearSessionToken();
      } else if (auth === 'staff') {
        staffAccessToken = null;
        // THE REFRESH TOKEN SURVIVES A 401 — AND THAT IS THE POINT OF THIS CHANGE.
        //
        // A 401 on a STAFF request means the ACCESS token was refused. The access
        // token lives for fifteen minutes, so the overwhelmingly common cause is that
        // it simply expired while the reviewer was reading a case. The refresh token
        // is a different credential, a seven-day one, and it is exactly what the app
        // uses to mint a replacement access token.
        //
        // Wiping it here — which is what this code used to do — meant that an expired
        // access token DESTROYED the seven-day session as well. The reviewer was
        // signed out, not refreshed, and had to type their password again. That is
        // the "refreshing the browser logs me out" bug, arriving by a different road.
        //
        // So the refresh token stays, and {@link restoreStaffSession} is what turns a
        // refused access token into a fresh one. The refresh token is only destroyed
        // when the REFRESH itself is refused — that is the server saying this session
        // is genuinely over.
      }
      // AND ONLY FOR A REQUEST THAT CARRIED A TOKEN.
      //
      // An UNAUTHENTICATED request can be refused with a 401 for a reason that has
      // nothing to do with an expired session: a wrong password, a stale invitation
      // code. There is no token to clear and nobody to sign in again.
      //
      // This mattered on the sign-up page. `POST /api/v1/auth/accept-invite` is on
      // the API-key exempt list, so it carries no credential — but a refused
      // invitation answers 401, and the handler's fallback branch treated every
      // non-customer 401 as a staff 401. So a bank administrator who typed a stale
      // invitation code was silently NAVIGATED AWAY from the sign-up page to the
      // login page, and never saw the message telling them their code was wrong.
      //
      // The error still propagates — the page catches it and shows it. Only the
      // navigation is suppressed, because there is no session to end.
      if (auth !== 'none') {
        onUnauthorized?.(auth);
      }
    }

    let envelope: ApiEnvelope<T>;
    try {
      envelope = (await response.json()) as ApiEnvelope<T>;
    } catch {
      throw new ApiError(
        CLIENT_ERROR_CODES.malformed,
        'the server returned a response that was not a valid envelope',
        {},
        responseCorrelationId,
        response.status,
      );
    }

    if (envelope.error !== undefined && envelope.error !== null) {
      throw new ApiError(
        envelope.error.code,
        envelope.error.message,
        envelope.error.details ?? {},
        // The ECHOED header wins over the envelope's requestId. The header is what the
        // server actually put on the wire for THIS request; the envelope's requestId is
        // a body field that a proxy or an error handler may have written independently.
        // The header is what a support engineer correlates against in the API log, so it
        // is the one that must reach the customer.
        echoedCorrelationId ?? envelope.requestId ?? responseCorrelationId,
        response.status,
      );
    }

    if (envelope.data === undefined) {
      throw new ApiError(
        CLIENT_ERROR_CODES.malformed,
        'the server returned an envelope with neither data nor an error',
        {},
        echoedCorrelationId ?? envelope.requestId ?? responseCorrelationId,
        response.status,
      );
    }

    return envelope.data;
  }
}

/**
 * Makes an API call and returns the RESPONSE BODY AS BYTES.
 *
 * <p><strong>WHY THIS EXISTS, AND WHY IT IS NOT A FLAG ON {@link apiRequest}.strong> The
 * one route in the platform that answers with the bytes themselves is the photograph
 * route — an identity card and a selfie. The response is not an envelope: it is a JPEG or
 * a PNG, with its own {@code Content-Type}. So it cannot go through the envelope
 * unwrapper, and the unwrapper would throw a "malformed response" error on a perfectly
 * good photograph.
 *
 * <p><strong>AND WHY THE ERROR PATH STILL READS AN ENVELOPE.</strong> A failure is still
 * an envelope — the platform's errors all are — so a refusal comes back as an
 * {@link ApiError} with the same code and message every other call would give.
 *
 * @throws {ApiError} when the API returned an error envelope
 * @throws {NetworkError} when the request never reached the server
 * @throws {TimeoutError} when the request took too long
 */
export async function apiRequestBytes(options: RequestOptions): Promise<Blob> {
  const {
    method = 'GET',
    auth = 'none',
    path,
    query,
    headers: extraHeaders,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = options;

  const correlationId = options.correlationId ?? newCorrelationId();
  const url = buildUrl(path, query);

  const headers: Record<string, string> = {
    'X-Correlation-Id': correlationId,
    ...extraHeaders,
  };

  const token = tokenFor(auth);
  if (token !== null) {
    if (auth === 'staff') {
      headers['Authorization'] = `Bearer ${token}`;
    } else {
      headers['X-Session-Token'] = token;
    }
  }

  const init: RequestInit = {
    method,
    headers,
    credentials: 'omit',
  };

  const response = await fetchWithTimeout(url, init, timeoutMs);

  const echoedCorrelationId = response.headers.get('X-Correlation-Id');

  if (!response.ok) {
    // A REFUSAL IS AN ENVELOPE, EVEN ON A BYTES ROUTE. So the error is read the same way
    // every other error is read, and the caller gets the same ApiError shape.
    let envelope: ApiEnvelope<never> | null = null;
    try {
      envelope = (await response.json()) as ApiEnvelope<never>;
    } catch {
      envelope = null;
    }

    if (envelope?.error !== undefined && envelope.error !== null) {
      throw new ApiError(
        envelope.error.code,
        envelope.error.message,
        envelope.error.details ?? {},
        echoedCorrelationId ?? envelope.requestId ?? correlationId,
        response.status,
      );
    }

    throw new ApiError(
      CLIENT_ERROR_CODES.malformed,
      'the server returned a response that was not a valid envelope',
      {},
      echoedCorrelationId ?? correlationId,
      response.status,
    );
  }

  return await response.blob();
}

/**
 * Records a token from an authentication response.
 *
 * <p>Both token kinds go to their own place: the session token to the session store's
 * module-level variable, the staff token to this module's. Neither is ever written to
 * persistent storage.
 */
export function storeToken(kind: 'session' | 'staff', token: string): void {
  if (kind === 'session') {
    setSessionToken(token);
  } else {
    setStaffAccessToken(token);
  }
}

/**
 * Clears both tokens.
 *
 * <p><strong>THIS IS THE EXPLICIT SIGN-OUT PATH, AND IT REMOVES THE STORED REFRESH TOKEN
 * TOO.</strong> A sign-out that cleared the memory copy but left the durable one behind
 * would sign the user out of the tab and straight back in on the next reload — which is
 * not a sign-out at all.
 */
export function clearTokens(): void {
  clearSessionToken();
  staffAccessToken = null;
  staffRefreshToken = null;
  clearStoredRefreshToken();
}
