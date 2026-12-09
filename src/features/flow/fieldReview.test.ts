import { describe, expect, it } from 'vitest';
import {
  LOW_CONFIDENCE_THRESHOLD,
  fieldKindFor,
  isCritical,
  labelKeyFor,
  needsReview,
  normalizeDigits,
  validateCorrection,
  type ReviewField,
} from './fieldReview';

/**
 * The field-review model's test.
 *
 * <p><strong>WHY THE RULES ARE TESTED HERE AND NOT ONLY THROUGH THE COMPONENT.</strong> A
 * rule tested only by rendering a form is slow, and — worse — a failing test tells you
 * that a customer could not submit, but not WHICH rule refused them. The interesting
 * cases are the ones at the edges: a date that parses but cannot be a date of birth, a
 * document number of the right shape but the wrong length, a date written in the
 * customer's own digits. Those are rules, and a rule deserves a test of its own.
 */

/**
 * A field, for the tests.
 */
function field(
  name: string,
  critical = false,
): ReviewField {
  return {
    field: name,
    ocrValue: '',
    confidence: 0.9,
    critical,
  };
}

describe('the field-review model — the confidence', () => {
  /**
   * <p><strong>WHY THE THRESHOLD IS THE WORKER'S.</strong> The worker's
   * {@code OcrField.LOW_CONFIDENCE_THRESHOLD} is 0.60, and the client using a different
   * number would ask the customer to check fields the pipeline considers settled, or
   * present fields the pipeline considers broken as fine. The threshold is a property
   * of the READING.
   */
  it('uses the same threshold as the OCR engine', () => {
    expect(LOW_CONFIDENCE_THRESHOLD).toBe(0.6);
  });

  it('flags a reading at or below the threshold', () => {
    expect(needsReview({ ...field('full_name'), confidence: 0.6 })).toBe(true);
    expect(needsReview({ ...field('full_name'), confidence: 0.59 })).toBe(true);
    expect(needsReview({ ...field('full_name'), confidence: 0 })).toBe(true);
  });

  it('does not flag a reading above the threshold', () => {
    expect(needsReview({ ...field('full_name'), confidence: 0.61 })).toBe(false);
    expect(needsReview({ ...field('full_name'), confidence: 0.95 })).toBe(false);
  });

  /**
   * <p><strong>WHY AN ABSENT CONFIDENCE IS FLAGGED.</strong> "The server did not say it
   * was sure" is not the same claim as "the server said it was sure", and only the
   * second may be presented as settled.
   */
  it('flags a field with no confidence at all', () => {
    expect(needsReview({ ...field('full_name'), confidence: null })).toBe(true);
  });
});

describe('the field-review model — the critical fields', () => {
  /**
   * <p><strong>WHY THE SERVER'S FLAG WINS.</strong> The server decides the criticality,
   * because the server is what flags the case and the server's set is what the risk
   * module reads.
   */
  it('trusts the server flag', () => {
    expect(isCritical({ ...field('full_name'), critical: true })).toBe(true);
    expect(isCritical({ ...field('address'), critical: false })).toBe(false);
  });

  /**
   * <p><strong>WHY THE CLIENT'S OWN LIST STANDS AS A BACKSTOP.</strong> If the server
   * sent one of the four critical fields WITHOUT the flag, the customer is better told
   * that the field is critical than not — the server will flag the case anyway, and a
   * customer who finds out later is worse off than one who is warned up front.
   */
  it('treats a known critical field as critical even without the server flag', () => {
    expect(isCritical({ ...field('full_name'), critical: false })).toBe(true);
    expect(isCritical({ ...field('date_of_birth'), critical: false })).toBe(true);
    expect(isCritical({ ...field('document_number'), critical: false })).toBe(true);
    expect(isCritical({ ...field('nationality'), critical: false })).toBe(true);
  });

  it('does not treat an unknown field as critical', () => {
    expect(isCritical({ ...field('some_new_field'), critical: false })).toBe(false);
  });
});

describe('the field-review model — the labels', () => {
  it('knows the four critical fields and the common non-critical ones', () => {
    expect(labelKeyFor('full_name')).toBe('flow.fieldReview.fullName');
    expect(labelKeyFor('date_of_birth')).toBe('flow.fieldReview.dateOfBirth');
    expect(labelKeyFor('document_number')).toBe('flow.fieldReview.documentNumber');
    expect(labelKeyFor('nationality')).toBe('flow.fieldReview.nationality');
    expect(labelKeyFor('address')).toBe('flow.fieldReview.address');
  });

  /**
   * <p><strong>WHY AN UNKNOWN FIELD HAS NO LABEL KEY.</strong> The client returns null
   * rather than a made-up key, so the caller falls back to the server's own field name.
   * A key that is not in the catalogue would render as the key itself, which is a
   * missing-translation bug rather than a graceful fallback.
   */
  it('returns null for a field it has never heard of', () => {
    expect(labelKeyFor('some_new_field')).toBeNull();
    expect(fieldKindFor('some_new_field')).toBeNull();
  });
});

describe('the field-review model — the empty correction', () => {
  it('refuses an empty value', () => {
    expect(validateCorrection(field('full_name'), '')).toEqual({
      valid: false,
      reason: 'EMPTY',
    });
    expect(validateCorrection(field('full_name'), '   ')).toEqual({
      valid: false,
      reason: 'EMPTY',
    });
  });

  it('accepts any non-empty text for a plain field', () => {
    expect(validateCorrection(field('full_name'), 'আব্দুল করিম')).toEqual({
      valid: true,
    });
  });
});

describe('the field-review model — the date of birth', () => {
  const dob = field('date_of_birth');

  /**
   * <p><strong>WHY THE THREE FORMATS ARE ACCEPTED.</strong> The platform stores the ISO
   * form, the document itself uses the day-first form, and the customer types what
   * they see. All three are the same date written differently, and a customer who did
   * nothing wrong must not be told their date of birth is invalid.
   */
  it('accepts the year-first form', () => {
    expect(validateCorrection(dob, '1990-01-15')).toEqual({ valid: true });
    expect(validateCorrection(dob, '1990.01.15')).toEqual({ valid: true });
    expect(validateCorrection(dob, '1990/01/15')).toEqual({ valid: true });
  });

  it('accepts the day-first form', () => {
    expect(validateCorrection(dob, '15.01.1990')).toEqual({ valid: true });
    expect(validateCorrection(dob, '15-01-1990')).toEqual({ valid: true });
    expect(validateCorrection(dob, '15/01/1990')).toEqual({ valid: true });
  });

  /**
   * <p><strong>WHY THE BANGLA DIGITS ARE NORMALISED.</strong> The document says the date
   * in Bangla, so the customer types it in Bangla. A platform that rejects that is
   * rejecting the customer for reading their own document.
   */
  it('accepts the date written in Bangla digits', () => {
    expect(validateCorrection(dob, '১৫.০১.১৯৯০')).toEqual({ valid: true });
    expect(validateCorrection(dob, '১৫-০১-১৯৯০')).toEqual({ valid: true });
  });

  /**
   * <p><strong>WHY THE BANGLA MONTH NAME IS ACCEPTED.</strong> That is how the date is
   * written on a Bangladeshi identity document: {@code ১৫ জানুয়ারি ১৯৯০}.
   */
  it('accepts the date written with a Bangla month name', () => {
    expect(validateCorrection(dob, '১৫ জানুয়ারি ১৯৯০')).toEqual({ valid: true });
    expect(validateCorrection(dob, '১৫ মার্চ ১৯৯০')).toEqual({ valid: true });
  });

  it('rejects a value that is not a date', () => {
    expect(validateCorrection(dob, 'আপনার মেয়াদ')).toEqual({
      valid: false,
      reason: 'INVALID_DATE',
    });
    expect(validateCorrection(dob, '15')).toEqual({
      valid: false,
      reason: 'INVALID_DATE',
    });
  });

  /**
   * <p><strong>WHY THE 31ST OF FEBRUARY IS REJECTED.</strong> The Date constructor
   * silently rolls it over to the 2nd or 3rd of March, so a naive parse would accept
   * it as a valid date. The customer wrote a date that does not exist, and it is
   * usually the OCR's misreading that produced it.
   */
  it('rejects a date that does not exist', () => {
    expect(validateCorrection(dob, '31.02.1990')).toEqual({
      valid: false,
      reason: 'INVALID_DATE',
    });
    expect(validateCorrection(dob, '32.01.1990')).toEqual({
      valid: false,
      reason: 'INVALID_DATE',
    });
  });

  /**
   * <p><strong>WHY A YEAR OUTSIDE THE RANGE IS REJECTED.</strong> A date that parses
   * but cannot be a date of birth is the OCR's misread digit, and it is exactly the
   * case the plausibility rule exists for.
   */
  it('rejects a year nobody alive was born in', () => {
    expect(validateCorrection(dob, '01.01.1890')).toEqual({
      valid: false,
      reason: 'IMPLAUSIBLE_DATE',
    });
  });

  it('rejects a date in the future', () => {
    const future = new Date().getFullYear() + 1;
    expect(validateCorrection(dob, `01.01.${future}`)).toEqual({
      valid: false,
      reason: 'IMPLAUSIBLE_DATE',
    });
  });

  /**
   * <p><strong>WHY A FIELD THE CLIENT DOES NOT KNOW IS VALIDATED FOR EMPTINESS ONLY.</strong>
   * Guessing at a format for an unfamiliar field would reject valid corrections. The
   * platform does not know the bank's numbering scheme for a field it has never seen,
   * and inventing one would refuse corrections the customer made correctly.
   */
  it('validates an unknown field for emptiness only', () => {
    expect(validateCorrection(field('some_new_field'), 'anything at all')).toEqual({
      valid: true,
    });
    expect(validateCorrection(field('some_new_field'), '')).toEqual({
      valid: false,
      reason: 'EMPTY',
    });
  });
});

describe('the field-review model — the document number', () => {
  const number = field('document_number');

  it('accepts a number of letters and digits', () => {
    expect(validateCorrection(number, '1234567890')).toEqual({ valid: true });
    expect(validateCorrection(number, 'AB1234567')).toEqual({ valid: true });
  });

  /**
   * <p><strong>WHY A VERY SHORT VALUE IS REFUSED.</strong> A one or two character value
   * is not a document number, it is a piece of one — and a customer correcting a
   * number whose second half was missed should be told to check the whole number
   * rather than to submit a fragment.
   */
  it('refuses a value that is obviously a fragment', () => {
    expect(validateCorrection(number, '12')).toEqual({
      valid: false,
      reason: 'INVALID_DOCUMENT_NUMBER',
    });
  });

  it('refuses a value with characters a document number does not have', () => {
    expect(validateCorrection(number, '1234#5678')).toEqual({
      valid: false,
      reason: 'INVALID_DOCUMENT_NUMBER',
    });
  });
});

describe('the field-review model — the digits', () => {
  it('turns Bangla digits into Latin ones', () => {
    expect(normalizeDigits('১৫.০১.১৯৯০')).toBe('15.01.1990');
    expect(normalizeDigits('123')).toBe('123');
    expect(normalizeDigits('abc')).toBe('abc');
  });
});
