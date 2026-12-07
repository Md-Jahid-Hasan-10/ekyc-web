/**
 * Bangla numerals.
 *
 * <p><strong>Why the digits are substituted rather than left as they are.</strong> The
 * customers this app serves are in Bangladesh, and a Bangla reader expects
 * {@code ধাপ ২ এর ৫}, not {@code ধাপ 2 এর 5}. MASTER.md task 8.21 says "use Bangla
 * numerals where a Bangla reader expects them", and a number in running Bangla text is
 * one of the clearest signals that a document was written for a Bangla reader rather than
 * transliterated from English.
 *
 * <p><strong>Why this is a substitution and not {@code Intl.NumberFormat}.</strong>
 * {@code Intl} with the {@code bn} locale would do the same job, but it depends on the
 * runtime's ICU data being present and complete — a trimmed Node build, or a browser with
 * a small data file, silently falls back to Latin digits. A substitution table cannot
 * fail. It is also trivially testable, which matters because the failure mode of getting
 * this wrong is a customer reading {@code ধাপ 2 এর 5} and not knowing whether it is a
 * bug or the bank's own style.
 *
 * <p><strong>WHY SOME NUMBERS STAY IN LATIN DIGITS.</strong> Not every number a customer
 * sees is a piece of running text. A phone number is read out digit by digit and has to
 * match the SMS on the other handset; a customer reference is a code to be quoted to a
 * bank representative. Converting those to Bangla digits would make them harder to use,
 * not easier. So the conversion is applied where a number is part of a sentence, and
 * deliberately not applied where the number is an identifier.
 */

/** The Latin digits, in order. */
const LATIN_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** The Bangla digits, in the same order. */
const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

/**
 * Converts the Latin digits in a value to Bangla digits.
 *
 * <p>Every other character is left exactly as it is, so the function is safe to apply to a
 * whole string that mixes text and numbers. A value that already contains Bangla digits
 * comes back unchanged — the substitution is idempotent.
 *
 * @param value the text or number to convert
 * @returns the same text, with its Latin digits replaced by Bangla digits
 */
export function toBanglaDigits(value: string | number): string {
  const text = String(value);

  let result = '';
  for (const character of text) {
    const index = LATIN_DIGITS.indexOf(character);
    result += index === -1 ? character : (BANGLA_DIGITS[index] as string);
  }

  return result;
}
