import { create } from 'zustand';

/**
 * The customer's session state.
 *
 * <p><strong>THE TOKEN NEVER LEAVES MEMORY.</strong> It is held in a module-level variable
 * that no store, no hook and no component ever reads directly. It is not in
 * {@code localStorage}, not in {@code sessionStorage}, not in a cookie, and not in the URL.
 *
 * <p>This is the one place in the frontend where a mistake creates a persistent
 * vulnerability, so the reasoning is spelled out rather than assumed.
 *
 * <p><strong>Why a page reload loses the session.</strong> Because the token is in memory,
 * a reload clears it. That is not a bug to work around — it is the security property. The
 * scenario it defends against is two people sharing one handset: without the reload
 * behaviour, the second person to open the app finds the first person's session still
 * signed in. With it, the session is gone and the second person resumes through their own
 * link or OTP. The cost is that a customer who reloads mid-journey has to resume — which
 * the resume link (task 8.4) is built for.
 *
 * <p><strong>Why the phone is LAST FOUR DIGITS ONLY.</strong> The full number is PII and it
 * is the customer's, not the bank's, to display. The last four are enough for a customer to
 * recognise "yes, that is my number" without the app holding or showing the whole thing.
 *
 * <p><strong>Why the token is not in the Zustand store at all.</strong> Zustand's state is
 * observable — anything with a reference to the store can read it, and a future
 * devtools extension or a state-serialising bug could write it somewhere durable. Keeping it
 * in a plain module variable means the only way to reach it is the {@link getSessionToken}
 * function, and the only way to move it is {@link clearSession}.
 */

/**
 * The token, held in a module-level variable.
 *
 * <p>Deliberately NOT part of the Zustand store. See the class javadoc.
 */
let sessionToken: string | null = null;

/**
 * The session state, as the UI sees it.
 *
 * <p>Note what is absent: the token. This is the shape that React components get, and it
 * carries everything they need to render — the session id, the current step, the customer's
 * reference, the last four digits of the phone — and nothing they could leak.
 */
export interface SessionState {
  /** The session id the server issued. */
  sessionId: string | null;
  /** The customer's own reference for the application. */
  customerReference: string | null;
  /** The current step's type, e.g. {@code PHONE_OTP}. */
  currentStep: string | null;
  /** The current step's position, zero-based. */
  currentStepIndex: number | null;
  /** The current step's type — the server's definition of what this step is. */
  stepType: string | null;
  /** The session's status, e.g. {@code IN_PROGRESS}. */
  status: string | null;
  /** When the session expires, as an ISO timestamp. */
  expiresAt: string | null;
  /** The LAST FOUR DIGITS of the phone number. Never the full number. */
  phoneLastDigits: string | null;
  /** The step types the customer has already completed. */
  completedStepTypes: string[];
  /**
   * The origins allowed to embed this flow, from the tenant's configuration.
   *
   * <p><strong>WHY THIS IS IN THE STORE AND NOT COMPUTED.</strong> It comes from the
   * server with the session, and it is the target origin of the status messages the app
   * posts to its parent. It is a list of ORIGINS — not PII — so it is safe to hold here,
   * unlike the token.
   *
   * <p>Empty until the server sends it (task 4.9). While it is empty, no status message
   * is posted to the parent — the journey still works, the bank just does not get told.
   */
  frameAncestors: string[];
}

/** The initial state — no session. */
const INITIAL_SESSION: SessionState = {
  sessionId: null,
  customerReference: null,
  currentStep: null,
  currentStepIndex: null,
  stepType: null,
  status: null,
  expiresAt: null,
  phoneLastDigits: null,
  completedStepTypes: [],
  frameAncestors: [],
};

/**
 * The Zustand store.
 *
 * <p>The token is set and cleared through {@link setSessionToken} and {@link clearSession},
 * which are the only functions that touch the module-level variable. The store's own actions
 * deliberately have no way to set the token — a component cannot put a token into the store,
 * so the token cannot leak into it.
 */
interface SessionStore extends SessionState {
  /** Records the session details. Does NOT set the token. */
  startSession: (session: Partial<SessionState>) => void;
  /** Moves to a step. */
  setCurrentStep: (step: {
    currentStep: string | null;
    currentStepIndex: number | null;
    stepType: string | null;
  }) => void;
  /** Marks a step type as completed. */
  markStepCompleted: (stepType: string) => void;
  /** Clears everything — state AND the token. */
  clear: () => void;
}

export const useSessionStore = create<SessionStore>((set) => ({
  ...INITIAL_SESSION,

  startSession: (session) =>
    set((state) => ({
      ...state,
      ...session,
      // The completed-step set is replaced, not merged: a resumed session starts from the
      // server's list, and merging would keep steps completed in a session that has since
      // been replaced by a different one.
      completedStepTypes: session.completedStepTypes ?? [],
      // The allowed origins are replaced for the same reason — they belong to the
      // session, and a resumed session may be against a different tenant's config.
      frameAncestors: session.frameAncestors ?? [],
    })),

  setCurrentStep: (step) => set((state) => ({ ...state, ...step })),

  markStepCompleted: (stepType) =>
    set((state) => ({
      ...state,
      completedStepTypes: state.completedStepTypes.includes(stepType)
        ? state.completedStepTypes
        : [...state.completedStepTypes, stepType],
    })),

  clear: () => {
    // The token is wiped FIRST, before the state. If anything throws between the two, the
    // state might be stale but the token is already gone — and the token is the part that
    // must not survive.
    sessionToken = null;
    set({ ...INITIAL_SESSION });
  },
}));

/**
 * Records the session token.
 *
 * <p>Called by the API client after a successful authenticate or resume, and by nothing
 * else. The token goes into the module-level variable and nowhere else.
 */
export function setSessionToken(token: string | null): void {
  sessionToken = token;
}

/**
 * The current session token, or null.
 *
 * <p>This is the ONLY way to read the token. It exists so the API client can attach the
 * {@code Authorization} header. It is deliberately not a hook and not part of the store, so
 * that React cannot subscribe to it — a component that re-rendered on a token change would
 * be a component that could accidentally put it in a dependency array, a log line, or a
 * devtools panel.
 */
export function getSessionToken(): string | null {
  return sessionToken;
}

/**
 * Clears the token.
 *
 * <p>Called on a 401, and by {@link useSessionStore.clear}. After this the token is gone
 * from memory and cannot be recovered.
 */
export function clearSessionToken(): void {
  sessionToken = null;
}

/**
 * Whether a session token is currently held.
 *
 * <p>Used by the API client to decide whether to attach an Authorization header at all, and
 * by the router to decide where to send an unauthenticated user. Deliberately returns a
 * boolean rather than the token, so a caller that only needs to know cannot read the value
 * by accident.
 */
export function hasSessionToken(): boolean {
  return sessionToken !== null;
}

/**
 * The phone number's last four digits.
 *
 * <p>A helper for the one place that receives a full number — the phone OTP step — and
 * must reduce it before it goes anywhere near the store.
 *
 * @param phoneNumber the full number, from the server's response
 * @returns the last four digits, or null if the number is absent or too short
 */
export function toPhoneLastDigits(phoneNumber: string | null | undefined): string | null {
  if (phoneNumber === null || phoneNumber === undefined) {
    return null;
  }

  const digits = phoneNumber.replace(/\D/g, '');
  if (digits.length < 4) {
    return null;
  }

  return digits.slice(-4);
}
