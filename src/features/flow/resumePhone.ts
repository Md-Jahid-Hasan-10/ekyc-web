/**
 * The pending resume phone number.
 *
 * <p><strong>WHY THE NUMBER IS HELD HERE AND NOT IN THE URL, A STORE, OR
 * {@code localStorage}.</strong> The resume path is two screens: the customer types their
 * number, and then types the code that was sent to it. The second screen needs the
 * number, and the number has to get there somehow. The three obvious carriers are all
 * wrong:
 *
 * <ul>
 *   <li><strong>The URL.</strong> A query string lands in the browser's history, in the
 *       referrer of any link the customer clicks next, and in any analytics the page
 *       loads. A full phone number is PII, and this app has a rule — see
 *       {@code sessionStore} — that the full number is never held anywhere but the one
 *       input that received it.</li>
 *   <li><strong>The Zustand store.</strong> The store is observable. Anything with a
 *       reference to it can read the number, and a state-serialising bug or a devtools
 *       extension could write it somewhere durable. That is the same argument the
 *       session token's own module-level variable makes, and the number is no different
 *       from the token in kind — it is the customer's own contact detail.</li>
 *   <li><strong>{@code localStorage}.</strong> The number outlives the tab. A customer
 *       who walked away from a shared machine leaves their phone number behind.</li>
 * </ul>
 *
 * <p>So it is a module-level variable, held in memory, exactly like the session token
 * and for the same reason. It is set when the code has been sent and read when the code
 * is verified, and it is cleared as soon as either of those ends.
 *
 * <p><strong>AND WHY A RELOAD FORGETS IT.</strong> A reload loses the number, so the
 * customer is asked for it again. That is the price of not writing PII to disk, and it
 * is a price the customer can pay: re-typing a number is a small annoyance, and a
 * leaked number in a URL bar is a permanent one.
 */

/**
 * The number the customer gave, waiting for the code that was sent to it.
 */
let pendingPhone: string | null = null;

/**
 * Remembers the number the code was sent to.
 *
 * @param phone the number the customer gave
 */
export function setPendingResumePhone(phone: string): void {
  pendingPhone = phone.trim();
}

/**
 * The number the code was sent to, or null if there is none.
 *
 * @returns the pending number, or null
 */
export function getPendingResumePhone(): string | null {
  return pendingPhone;
}

/**
 * Forgets the pending number.
 *
 * <p><strong>WHY THIS IS CALLED WHEN THE JOURNEY IS PICKED UP.</strong> The number has
 * done its work — the server has matched it to a journey and issued a token — and
 * holding it any longer only widens the window in which it can be read.
 */
export function clearPendingResumePhone(): void {
  pendingPhone = null;
}
