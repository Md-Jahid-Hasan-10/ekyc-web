import { ApiError } from '@/api/client';

/**
 * The server's code for "this address is already in use".
 *
 * <p><strong>ONE ADDRESS, ONE STAFF MEMBER, IN THE WHOLE SYSTEM.</strong> The API refuses
 * an address that any bank already holds, and it refuses with this code — a 409 whose
 * message says what to do and deliberately does NOT say who holds it, because naming the
 * owning bank would let one administrator enumerate the staff of every other bank, one
 * address at a time.
 *
 * <p>So the message that reaches the field is the same everywhere, and it is a LOCAL one:
 * the console's own sentence, not the server's. The server's sentence is English, and
 * these pages are in the customer's language.
 */
export const DUPLICATE_EMAIL_CODE = 'auth.duplicate_email';

/**
 * Is this failure the duplicate-address refusal?
 *
 * <p>Anything that is not an {@link ApiError} with this code is not this refusal — a
 * network failure, a 500, a validation error. Those are shown by the general error
 * notice, and pretending they were a duplicate address would send the admin looking for a
 * user who does not exist.
 *
 * @param error the failure to inspect
 * @returns true when the API refused because the address is taken
 */
export function isDuplicateEmailError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.is(DUPLICATE_EMAIL_CODE);
}
