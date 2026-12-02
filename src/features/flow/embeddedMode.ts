/**
 * The embedding mode.
 *
 * <p><strong>WHY THE APP HAS TWO MODES.</strong> The PRD §4.3: "The same application
 * serves both. It detects framing at runtime and adapts layout and parent messaging." A
 * bank either REDIRECTS the customer to the hosted app, or EMBEDS it in an iframe on the
 * bank's own page. The bank picks — the customer does not, and does not need to know.
 *
 * <p><strong>WHY THE DETECTION IS AT RUNTIME.</strong> The server cannot tell the client
 * which mode it is in, because by the time the client runs, the page is already loaded
 * inside whatever frame the bank put it in. The browser already knows, and the answer is
 * a comparison of two window references.
 *
 * <p><strong>WHY THE EMBEDDED CASE IS THE DANGEROUS ONE.</strong> In a redirect, the app
 * owns the whole window and may navigate it freely. In an iframe, the app owns only its
 * own frame — navigating {@code window.top} would take the BANK'S PAGE AWAY, which the
 * customer did not ask for and the bank certainly did not intend. The bank's page is the
 * customer's context; our app is a panel inside it.
 *
 * <p>So the rule is: inside a frame, navigate the FRAME. Outside one, navigate the
 * window. Everything that moves the customer goes through this module.
 */

/**
 * Whether the app is running inside a frame.
 *
 * <p><strong>WHY THE COMPARISON IS {@code self !== top} AND NOT A LOOK AT THE PARENT.</strong>
 * Comparing {@code window.parent} would be true for a frame, but {@code window.top} is
 * the frame that has no parent — so {@code self !== top} is true exactly when the
 * document is inside SOME frame, however deeply nested. The PRD says to detect framing
 * at runtime with this comparison, and it is the right one: a nested frame is still a
 * frame, and the top-level check catches both.
 *
 * <p><strong>WHY THE CROSS-ORIGIN CASE IS HANDLED.</strong> Reading {@code window.top}
 * is allowed across origins — the browser permits the REFERENCE even when it forbids
 * reading the other document's properties. What is forbidden is touching
 * {@code window.top.document}, and this function never does.
 *
 * @param self the window to test — the app's own window
 * @param top the topmost window
 * @returns whether the app is inside a frame
 */
export function isEmbeddedFrame(
  self: Window | null = typeof window === 'undefined' ? null : window,
  top: Window | null = typeof window === 'undefined' ? null : window.top,
): boolean {
  if (self === null || top === null) {
    return false;
  }

  // A cross-origin top is still a DIFFERENT window, and the reference comparison is
  // what matters. No property of the other window is read.
  return self !== top;
}

/**
 * Where the app should navigate.
 *
 * <p><strong>WHY THIS EXISTS RATHER THAN A BOOLEAN.</strong> The caller wants to say
 * "take the customer to the next screen", and the right target depends on the mode. A
 * boolean would push that decision back into every call site, and every call site would
 * have to remember the rule. This returns the window to navigate, so the rule is
 * written once.
 *
 * @param self the app's own window
 * @param top the topmost window
 * @returns the window to navigate
 */
export function navigationTarget(
  self: Window | null = typeof window === 'undefined' ? null : window,
  top: Window | null = typeof window === 'undefined' ? null : window.top,
): Window | null {
  if (isEmbeddedFrame(self, top)) {
    // Inside a frame, the app navigates its OWN frame. The bank's page stays where it
    // is — the customer keeps the context the bank gave them.
    return self;
  }

  return top ?? self;
}
