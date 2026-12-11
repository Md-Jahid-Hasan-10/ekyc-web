import { getSessionState, type SessionStateResponse } from '@/api/verifyApi';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';

/**
 * The one implementation of "read the server's session and write both stores".
 *
 * <p><strong>WHY THIS IS A SEPARATE MODULE AND NOT A HOOK.</strong> Two different
 * places needed it: the session hook, which loads the session on mount and on a refresh,
 * and the step hook, which needs it when the server answers "this step has already been
 * completed" — a resume signal, not a failure. If the step hook re-implemented the
 * store writes, there would be two implementations of the same reconciliation, and they
 * would drift: one would learn about a field the other did not, and the step list would
 * be written two slightly different ways. So the reconciliation lives here, and both
 * callers use it.
 *
 * <p><strong>WHY THE POINTER DOES NOT ALWAYS FOLLOW THE SERVER.</strong> The server's
 * next step changes when a step COMPLETES. It does not change when the customer merely
 * looks at a different screen. A customer who pressed Back is looking at step 0 while
 * the server's next step is step 1 — and a refresh that returns the same next step must
 * leave that customer where they are. If the pointer followed the server on every load,
 * the next refresh would throw them forward again, which is the same defect as the one
 * this change fixes, wearing a different hat.
 *
 * <p>So the pointer moves when the server's next step has CHANGED, or when the customer
 * has just completed a step (which is the response path's job — see {@code useStep}).
 */

/**
 * The result of a sync.
 */
export interface FlowSyncResult {
  /** The server's session state. */
  state: SessionStateResponse;
  /**
   * The next step the server named, if any.
   *
   * <p>This is what the caller navigates to. It is null when the server named no next
   * step — which means the journey is finished and the customer may submit.
   */
  nextStep: SessionStateResponse['nextStep'];
}

/**
 * Writes the server's session state into both stores.
 *
 * <p><strong>THE COMPLETED FLAGS ARE RECONCILED, NOT TAKEN AS SENT.</strong> The server
 * sends the journey twice: as {@code enabledSteps} (each with a {@code completed} flag)
 * and as {@code completedSteps} (the types the customer has finished). The second is
 * unambiguous — a list of types, nothing to interpret. The first carries a boolean per
 * step, and a server that sets the list but forgets the flag would leave the client
 * believing the customer had completed nothing. So {@code completedSteps} is the
 * authority, and the per-step flag is derived from it. Neither source is discarded: the
 * union cannot lose information, and it cannot invent a completion the server did not
 * report.
 */
export function applySessionState(state: SessionStateResponse): FlowSyncResult {
  const startSession = useSessionStore.getState().startSession;
  const setSteps = useFlowStore.getState().setSteps;
  const setServerNextIndex = useFlowStore.getState().setServerNextIndex;
  const setViewingIndex = useFlowStore.getState().setViewingIndex;

  startSession({
    sessionId: state.sessionId,
    customerReference: state.customerReference,
    currentStep: state.nextStep?.type ?? null,
    currentStepIndex: state.nextStep?.index ?? null,
    stepType: state.nextStep?.type ?? null,
    status: state.status,
    expiresAt: state.expiresAt ?? null,
    phoneLastDigits: state.phoneLastDigits ?? null,
    completedStepTypes: state.completedSteps,
    // The tenant's allowed origins. These are the target origin of the status
    // messages the app posts to its parent — see parentMessaging.
    frameAncestors: state.frameAncestors ?? [],
  });

  const completedTypes = new Set(state.completedSteps);
  const steps = state.enabledSteps.map((step) => ({
    ...step,
    completed: step.completed || completedTypes.has(step.type),
  }));

  setSteps(steps, state.sessionId);

  // THE POINTER MOVES ONLY WHEN THE SERVER'S NEXT STEP HAS CHANGED.
  //
  // The server's next index is compared against the one the client last saw. If they
  // are the same, the server has not moved the customer anywhere, and a customer who
  // pressed Back must stay where they put themselves.
  const previousServerIndex = useFlowStore.getState().serverNextIndex;
  const serverIndex = state.nextStep?.index ?? null;

  if (serverIndex !== null) {
    setServerNextIndex(serverIndex);

    if (serverIndex !== previousServerIndex) {
      setViewingIndex(serverIndex);
    }
  } else {
    setServerNextIndex(null);
  }

  return { state, nextStep: state.nextStep };
}

/**
 * Reads the server's session and writes both stores.
 *
 * <p>The one round trip the resume signal needs.
 */
export async function syncFromServer(): Promise<FlowSyncResult> {
  const state = await getSessionState();
  return applySessionState(state);
}
