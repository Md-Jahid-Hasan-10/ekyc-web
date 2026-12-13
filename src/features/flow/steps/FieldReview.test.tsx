import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { FieldReview, type FieldCorrectionPayload } from './FieldReview';
import type { ReviewField } from '../fieldReview';

/**
 * The field-review test.
 *
 * <p><strong>WHY THESE THREE CASES ARE THE ONES THAT MATTER.</strong> Task 8.18 names
 * them: "a low-confidence field is flagged, a critical correction shows the High-risk
 * notice, and the corrected value is sent while the original is preserved." Each is a
 * promise to the customer, and each fails in a different way.
 *
 * <p><strong>WHY THE CONFIDENCE IS NEVER SHOWN AS A NUMBER.</strong> The spec forbids it
 * outright — "do NOT show the customer a confidence score as a raw number". A test that
 * only asserted the presence of a warning would pass against an implementation that
 * also printed {@code 0.42}, so the test asserts the NUMBER IS ABSENT as well as the
 * message being present. A number in front of the customer is not a warning; it is a
 * number.
 *
 * <p><strong>WHY THE ORIGINAL IS ASSERTED IN THE PAYLOAD AND NOT ONLY ON SCREEN.</strong>
 * The screen showing the original is a promise about the UI. The payload carrying it is
 * a promise about the RECORD, and the record is what an auditor reads. A component that
 * showed the original beautifully and then sent a bare "field to new value" map would
 * satisfy the first and break the second, and the server would have nothing to say
 * about what the correction replaced.
 */

/** The fields the review is given in most of the tests. */
const FIELDS: ReviewField[] = [
  {
    field: 'full_name',
    ocrValue: 'আব্দুল করিম',
    confidence: 0.95,
    critical: true,
  },
  {
    field: 'date_of_birth',
    ocrValue: '১৫.০১.১৯৯০',
    confidence: 0.4,
    critical: true,
  },
  {
    field: 'address',
    ocrValue: 'ঢাকা',
    confidence: 0.9,
    critical: false,
  },
];

/**
 * The mock the review's submit handler is called through.
 *
 * <p><strong>WHY THE TYPE IS WRITTEN OUT RATHER THAN INFERRED.</strong> A parameter
 * defaulted to {@code vi.fn()} keeps the INFERRED type of the default, which is the
 * plain function type and not the mock's — so the test could not read
 * {@code mock.calls}. The mock's own type is named here instead.
 */
type SubmitMock = Mock<(corrections: FieldCorrectionPayload[]) => void>;

/** Renders the review inside the provider it needs. */
function renderReview(
  fields: ReviewField[] = FIELDS,
  onSubmit: SubmitMock = vi.fn<(corrections: FieldCorrectionPayload[]) => void>(),
) {
  const result = render(
    <I18nProvider initialLocale="bn">
      <FieldReview fields={fields} onSubmit={onSubmit} />
    </I18nProvider>,
  );
  return { ...result, onSubmit };
}

/** The input for a field. */
function inputFor(field: string): HTMLInputElement {
  const element = document.getElementById(`ocr-${field}`);
  if (element === null) {
    throw new Error(`no input for the field ${field}`);
  }
  return element as HTMLInputElement;
}

describe('the field review', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * <p><strong>WHY THE LOW-CONFIDENCE FIELD IS FLAGGED WITH A SENTENCE.</strong> The
   * customer has to be able to ACT on what they are told. "We could not read this
   * clearly" tells them to look at the document; "0.42" tells them nothing they can
   * use. The number is also not shown, because the spec forbids it and because a
   * number in front of a customer reads as a score they are being judged on.
   */
  it('flags a low-confidence field in words, and never as a number', () => {
    renderReview();

    // The date of birth was read at 0.4 — below the 0.6 threshold — so it is flagged.
    const flagged = document.querySelector('[data-low-confidence="true"]');
    expect(flagged).not.toBeNull();
    expect(flagged?.textContent).toContain('পরিষ্কারভাবে পড়া যায়নি');

    // The name was read at 0.95, so it is NOT flagged. A flag on every field is a flag
    // the customer learns to ignore, and then the one that matters is ignored too.
    const nameField = document.querySelector('[data-field="full_name"]');
    expect(nameField?.querySelector('[data-low-confidence="true"]')).toBeNull();

    // And no confidence number reaches the customer.
    expect(document.body.textContent).not.toContain('0.4');
    expect(document.body.textContent).not.toContain('0.6');
    expect(document.body.textContent).not.toContain('0.95');
  });

  /**
   * <p><strong>WHY A FIELD WITH NO CONFIDENCE IS FLAGGED.</strong> The server sends a
   * confidence with the fields it measured. A field with none is a field the server
   * could not measure — and "the server did not say it was sure" is not the same claim
   * as "the server said it was sure". Only the second may be presented as settled.
   */
  it('flags a field the server sent no confidence for', () => {
    renderReview([
      {
        field: 'full_name',
        ocrValue: 'আব্দুল করিম',
        confidence: null,
        critical: true,
      },
    ]);

    expect(document.querySelector('[data-low-confidence="true"]')).not.toBeNull();
  });

  /**
   * <p><strong>WHY THE NOTICE APPEARS ONLY WHEN THE CUSTOMER ACTUALLY CORRECTS.</strong> A
   * notice shown before the customer has touched anything is a notice about a
   * possibility, and the customer cannot act on it. It appears the moment the
   * correction happens, so it explains the thing the customer is doing RIGHT NOW.
   */
  it('shows the High-risk notice only once a critical field is corrected', async () => {
    const user = userEvent.setup();
    renderReview();

    expect(document.querySelector('[data-high-risk-notice="true"]')).toBeNull();
    expect(document.querySelector('[data-high-risk-summary="true"]')).toBeNull();

    await user.clear(inputFor('full_name'));
    await user.type(inputFor('full_name'), 'আব্দুল করিম খান');

    // The name is a critical field, so a correction to it flags the case High risk
    // (scenario #15) and the customer is told plainly rather than surprised later.
    expect(document.querySelector('[data-high-risk-notice="true"]')).not.toBeNull();
    expect(document.querySelector('[data-high-risk-summary="true"]')).not.toBeNull();
  });

  /**
   * <p><strong>WHY A CORRECTION TO A NON-CRITICAL FIELD RAISES NO NOTICE.</strong> Only
   * the four critical fields raise the risk. A customer correcting their address is
   * doing something ordinary, and warning them about a high-risk flag they will not
   * receive would train them to ignore the warning that matters.
   */
  it('shows no High-risk notice for a correction to a non-critical field', async () => {
    const user = userEvent.setup();
    renderReview();

    await user.clear(inputFor('address'));
    await user.type(inputFor('address'), 'চট্টগ্রাম');

    expect(document.querySelector('[data-high-risk-notice="true"]')).toBeNull();
    expect(document.querySelector('[data-high-risk-summary="true"]')).toBeNull();
  });

  /**
   * <p><strong>WHY THE ORIGINAL IS SENT WITH THE CORRECTION.</strong> Task 8.12's server
   * keeps the original OCR value in its own column and never overwrites it, and task
   * 8.18 says the client must not pretend the original was overwritten. So the payload
   * carries the field, the original the OCR read, and the value the customer typed. A
   * bare map of field to new value would say "this is now the value" and say nothing
   * about what it replaced — and the server's correction record would have nothing to
   * record the correction AGAINST.
   */
  it('sends the corrected value WITH the original, so the original is preserved', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderReview();

    await user.clear(inputFor('full_name'));
    await user.type(inputFor('full_name'), 'আব্দুল করিম খান');
    await user.click(screen.getByRole('button', { name: 'সংশোধনগুলো জমা দিন' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    const corrections = onSubmit.mock.calls[0]?.[0] as FieldCorrectionPayload[];

    expect(corrections).toEqual([
      {
        field: 'full_name',
        originalValue: 'আব্দুল করিম',
        correctedValue: 'আব্দুল করিম খান',
      },
    ]);
  });

  /**
   * <p><strong>WHY ONLY THE FIELDS THE CUSTOMER CHANGED ARE SENT.</strong> A field the
   * customer left alone is not a correction. Sending every field would mark every field
   * as corrected on the server, and a correction to a critical field raises the case's
   * risk — so submitting an untouched journey would flag every customer whose OCR read
   * well, which is a wrong risk grade and a false record of corrections.
   */
  it('sends only the fields the customer actually changed', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderReview();

    await user.clear(inputFor('address'));
    await user.type(inputFor('address'), 'চট্টগ্রাম');
    await user.click(screen.getByRole('button', { name: 'সংশোধনগুলো জমা দিন' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    const corrections = onSubmit.mock.calls[0]?.[0] as FieldCorrectionPayload[];

    expect(corrections).toHaveLength(1);
    expect(corrections[0]?.field).toBe('address');
  });

  /**
   * <p><strong>WHY THE ORIGINAL IS SHOWN BESIDE THE FIELD WHILE THE CUSTOMER EDITS
   * IT.</strong> The customer needs to check their correction against what the document
   * says. That means both values are on screen at the same time, and the original is
   * not replaced by the correction in the view — because the platform does not
   * overwrite it, and a customer who "corrected" a field and then saw the original
   * still displayed would reasonably think the correction had been lost.
   */
  it('shows the original alongside the field being edited', () => {
    renderReview();

    // The selector names the ATTRIBUTE'S VALUE, not merely its presence: an element
    // carrying the attribute with some other value is not the original-value note, and
    // a test that selected on presence alone would pass against a component that had
    // stopped showing the original.
    const original = document.querySelector(
      '[data-field="full_name"] [data-original-value="true"]',
    );
    expect(original?.textContent).toContain('আব্দুল করিম');

    // And the input holds the reading, so the customer starts from what was read.
    expect(inputFor('full_name').value).toBe('আব্দুল করিম');
  });

  /**
   * <p><strong>WHY AN EMPTY CORRECTION IS REFUSED.</strong> A blank field is not a
   * correction, it is the removal of a value, and the platform's record of what the
   * document said would be replaced by nothing. The message says what to do, because a
   * message that only names the problem gives the customer nothing to act on.
   */
  it('refuses an empty correction', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderReview();

    await user.clear(inputFor('full_name'));
    await user.click(screen.getByRole('button', { name: 'সংশোধনগুলো জমা দিন' }));

    await waitFor(() => {
      expect(document.querySelector('[id="ocr-full_name-error"]')).not.toBeNull();
    });

    // The message says what to do, not only what went wrong.
    expect(
      document.querySelector('[id="ocr-full_name-error"]')?.textContent,
    ).toContain('খালি রাখা যাবে না');

    expect(onSubmit).not.toHaveBeenCalled();
  });

  /**
   * <p><strong>WHY A DATE OF BIRTH MUST BE PLAUSIBLE, NOT JUST PARSEABLE.</strong> A
   * date in 1890 parses perfectly and cannot be a date of birth. The rule catches the
   * OCR's mistakes — a misread digit usually produces a date that EXISTS — and the
   * message tells the customer to write the date as it appears on the document.
   */
  it('refuses an implausible date of birth', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderReview();

    await user.clear(inputFor('date_of_birth'));
    await user.type(inputFor('date_of_birth'), '1890.01.15');
    await user.click(screen.getByRole('button', { name: 'সংশোধনগুলো জমা দিন' }));

    await waitFor(() => {
      expect(document.querySelector('[id="ocr-date_of_birth-error"]')).not.toBeNull();
    });

    expect(onSubmit).not.toHaveBeenCalled();
  });

  /**
   * <p><strong>WHY A DATE OF BIRTH THE CUSTOMER TYPED IN BANGLA DIGITS IS ACCEPTED.</strong>
   * The document says the date in Bangla, so the customer types it in Bangla, and a
   * platform that rejects that is rejecting the customer for reading their own
   * document. The digits are normalised before the date is parsed.
   *
   * <p>The date typed is DIFFERENT from the one the OCR read — a correction of the
   * same value is not a correction, and the platform must not record it as one.
   */
  it('accepts a date of birth typed in Bangla digits', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderReview();

    await user.clear(inputFor('date_of_birth'));
    await user.type(inputFor('date_of_birth'), '১৬.০১.১৯৯০');
    await user.click(screen.getByRole('button', { name: 'সংশোধনগুলো জমা দিন' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    const corrections = onSubmit.mock.calls[0]?.[0] as FieldCorrectionPayload[];
    expect(corrections[0]?.correctedValue).toBe('১৬.০১.১৯৯০');
  });

  /**
   * <p><strong>WHY A FIELD THE CUSTOMER DID NOT TOUCH IS NEVER VALIDATED.</strong> The
   * OCR's own reading is not the customer's correction, and the platform does not get
   * to reject a customer's document because the ENGINE produced something odd. A field
   * the engine could not read at all must not block the customer from submitting the
   * fields they did correct.
   */
  it('does not validate a field the customer left alone', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderReview([
      {
        field: 'date_of_birth',
        ocrValue: 'আপনার মেয়াদ',
        confidence: 0.2,
        critical: true,
      },
      {
        field: 'address',
        ocrValue: 'ঢাকা',
        confidence: 0.9,
        critical: false,
      },
    ]);

    await user.clear(inputFor('address'));
    await user.type(inputFor('address'), 'চট্টগ্রাম');
    await user.click(screen.getByRole('button', { name: 'সংশোধনগুলো জমা দিন' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    const corrections = onSubmit.mock.calls[0]?.[0] as FieldCorrectionPayload[];
    expect(corrections).toHaveLength(1);
    expect(corrections[0]?.field).toBe('address');
  });

  /**
   * <p><strong>WHY THE SUBMIT BUTTON IS DISABLED UNTIL SOMETHING CHANGED.</strong> A
   * customer who has corrected nothing has nothing to submit, and a button that looks
   * live and does nothing is a dead end. The button is also the only one — there is no
   * second button that submits the same corrections, because a customer would not know
   * which one their corrections went with.
   */
  it('disables the submit button until the customer corrects something', async () => {
    const user = userEvent.setup();
    renderReview();

    const button = screen.getByRole('button', { name: 'সংশোধনগুলো জমা দিন' });
    expect(button).toBeDisabled();

    await user.clear(inputFor('address'));
    await user.type(inputFor('address'), 'চট্টগ্রাম');

    expect(button).not.toBeDisabled();
  });

  /**
   * <p><strong>WHY A CRITICAL FIELD IS MARKED BEFORE THE CUSTOMER TOUCHES IT.</strong>
   * The mark is what tells the customer that this field matters BEFORE they decide
   * whether to correct it. A mark that appeared only after the correction would be an
   * explanation of a decision the customer has already made.
   */
  it('marks the critical fields', () => {
    renderReview();

    const nameField = document.querySelector('[data-field="full_name"]');
    expect(nameField?.getAttribute('data-critical')).toBe('true');
    expect(nameField?.querySelector('[data-critical-marker="true"]')).not.toBeNull();

    const addressField = document.querySelector('[data-field="address"]');
    expect(addressField?.getAttribute('data-critical')).toBe('false');
    expect(addressField?.querySelector('[data-critical-marker="true"]')).toBeNull();
  });
});
