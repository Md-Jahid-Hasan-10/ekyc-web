/**
 * The parent messaging.
 *
 * <p><strong>WHY THE APP POSTS STATUS TO ITS PARENT.</strong> When the bank embeds the
 * flow in an iframe, the bank may want to know how the customer is doing — the PRD §4.3
 * says "the bank may postMessage status". The hosted-redirect mode has no parent to tell,
 * so this is a no-op there.
 *
 * <p><strong>WHY THE TARGET ORIGIN IS NEVER '*'.</strong> The HLD is explicit:
 * "postMessage to the parent uses an explicit targetOrigin from the tenant's allow-list.
 * Never '*' for a bank integration." A {@code postMessage} with {@code '*'} delivers its
 * payload to WHATEVER window happens to be the parent — and the payload here carries the
 * customer's progress and their reference. If the bank embeds our app in a page that
 * later embeds something else, or if the page is navigated, the '*' would hand the
 * customer's data to a document we never vetted. The target origin is the tenant's own
 * origin, so the message goes to the bank and nowhere else.
 *
 * <p><strong>WHY NO ORIGIN MEANS NO MESSAGE.</strong> The allowed origins come from the
 * tenant's configuration, and the client fetches them with the session. Until the server
 * sends them — task 4.9's {@code frameAncestors} — there is no origin to address, and
 * the message is NOT sent. Sending it with '*' would be the tempting shortcut, and it is
 * exactly the thing the HLD forbids.
 *
 * <p><strong>WHY THE PAYLOAD CARRIES NO PII.</strong> The parent is told WHICH step the
 * customer is on and whether the journey is done. It is never told the customer's
 * reference, their phone number, their document, or any OCR field. A bank that embeds the
 * flow has no business holding the customer's identity data — the server holds that, with
 * the audit trail around it — and the status message is the one thing that crosses the
 * frame boundary, so it is the one thing that has to be minimal.
 */

/**
 * The status the app reports to its parent.
 */
export type FlowStatus =
  | { readonly type: 'step'; readonly stepType: string; readonly index: number }
  | { readonly type: 'completed' }
  | { readonly type: 'failed'; readonly stepType: string; readonly reason?: string };

/**
 * The message envelope.
 *
 * <p><strong>WHY THE PAYLOAD IS WRAPPED.</strong> A bare object on {@code postMessage} is
 * indistinguishable from any other message the bank might receive on the same channel —
 * a bank with several widgets, or a page with an analytics library, has messages flying
 * around. A namespaced type says "this is from the eKYC flow" and nothing else on the
 * channel can be mistaken for it.
 */
export interface FlowStatusMessage {
  /** The namespace. Every message this app posts carries it. */
  readonly channel: 'ekyc-flow';
  /** The status itself. */
  readonly status: FlowStatus;
}

/**
 * The channel name.
 */
export const FLOW_MESSAGE_CHANNEL = 'ekyc-flow';

/**
 * Posts a status to the parent window.
 *
 * @param status the status to report
 * @param allowedOrigins the tenant's allowed origins, from the session bootstrap
 * @param parent the parent window — null when there is no parent
 * @returns whether a message was sent
 */
export function postStatusToParent(
  status: FlowStatus,
  allowedOrigins: readonly string[],
  parent: Window | null = typeof window === 'undefined' ? null : window.parent,
): boolean {
  // No parent means the hosted-redirect mode. There is nobody to tell.
  if (parent === null || parent === window) {
    return false;
  }

  // No allowed origin means the server has not sent the tenant's list yet. The message
  // is not sent — sending it with '*' would be the shortcut the HLD forbids.
  if (allowedOrigins.length === 0) {
    return false;
  }

  const message: FlowStatusMessage = {
    channel: FLOW_MESSAGE_CHANNEL,
    status,
  };

  // The message is posted ONCE PER ALLOWED ORIGIN, each addressed exactly. A frame's
  // parent is a single window, but the tenant may have several origins — a mobile app's
  // webview and the bank's website, say — and only one of them is the actual parent.
  // Posting to the wrong one is harmless (the browser delivers only to a window whose
  // origin matches the target), and posting with '*' is not.
  for (const origin of allowedOrigins) {
    try {
      parent.postMessage(message, origin);
    } catch {
      // A postMessage to an invalid targetOrigin throws — a malformed origin in the
      // tenant's list, for instance. One bad origin must not stop the others, and it
      // must never crash the customer's journey over a status message.
      continue;
    }
  }

  return true;
}
