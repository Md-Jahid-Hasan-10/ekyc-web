/**
 * The field-review model — what the OCR read, and what the customer says it said.
 *
 * <p><strong>WHY THIS IS A SEPARATE MODULE AND NOT PART OF THE COMPONENT.</strong> The
 * rules that decide what a field is, whether it is critical, and whether a correction is
 * valid are RULES, not rendering. If they lived inside the component, the only way to
 * test them would be to render the component and poke at it, and the interesting cases —
 * a date of birth that parses but is not plausible, a document number that is the right
 * shape but not the right length — would be tested through a UI, which is slow and hides
 * the reason a case failed.
 *
 * <p><strong>WHY THE CRITICAL FIELDS ARE NAMED HERE.</strong> MASTER.md task 8.18 names
 * them: "CRITICAL fields (name, date of birth, document number, nationality) are marked
 * as such — correcting one flags the case High risk (scenario #15)". The worker's
 * {@code OcrCriticality} names the same four, by the same names, and the server decides
 * the criticality. The list here is not a second authority over WHICH fields are
 * critical — the server's {@code critical} flag is — it is the client's answer to a
 * different question: <em>which of these field names does this client know how to label
 * and validate?</em> A field the server calls critical but the client has never heard of
 * is still critical, and still raises the risk; the client simply cannot invent a label
 * for it.
 *
 * <p><strong>WHY THE FIELD NAMES ARE THE WORKER'S SNAKE_CASE.</strong> The OCR engine
 * reads {@code full_name}, {@code date_of_birth}, {@code document_number} and
 * {@code nationality}. Those are the names that arrive from the server, so they are the
 * names this module recognises. The client's own camelCase is a different vocabulary, and
 * a translation layer between them would be a place for the two to disagree.
 */

/**
 * The confidence below which a field is shown as needing the customer's eye.
 *
 * <p><strong>WHY 0.60, AND WHY IT IS THE SAME NUMBER THE WORKER USES.</strong> The
 * worker's {@code OcrField.LOW_CONFIDENCE_THRESHOLD} is 0.60, and the reason it is
 * chosen there is stated there: it sits below the point where a character-level reading
 * is usually right and above the point where the reading is usually noise. If the client
 * used a different threshold, the customer would be asked to check fields the pipeline
 * considers fine, or fields the pipeline considers broken would be presented as settled.
 * The threshold is a property of the READING, not of the screen that shows it.
 *
 * <p>The comparison is {@code <=}, not {@code <}, for the same reason the worker's is:
 * a reading exactly at the threshold is not a reading the pipeline trusts.
 */
export const LOW_CONFIDENCE_THRESHOLD = 0.6;

/**
 * The fields the client knows the names of, and what it knows about each.
 *
 * <p><strong>WHY THE CRITICAL SET IS HERE AND NOT ONLY IN THE WORKER.</strong> The
 * worker's set is the authority on which corrections raise the risk, and the server
 * sends the {@code critical} flag with every field. But the client must SHOW that a
 * field is critical BEFORE the customer corrects it — the notice has to be on screen
 * while they are typing, not after they have submitted. So the client needs the set
 * too, and it needs it to be the same set.
 */
export interface FieldKind {
  /** The label's translation key. */
  readonly labelKey: string;
  /** Whether a correction to this field raises the case's risk. */
  readonly critical: boolean;
  /** How a corrected value for this field is validated. */
  readonly format: FieldFormat;
}

/**
 * How a corrected value is validated.
 */
export type FieldFormat =
  /** Any non-empty text. */
  | 'TEXT'
  /** A date of birth — it must parse and it must be plausible. */
  | 'DATE_OF_BIRTH'
  /** A document number — it must match the expected shape. */
  | 'DOCUMENT_NUMBER';

/**
 * The fields the client recognises, by the name the OCR engine reads them under.
 *
 * <p><strong>WHY THE FOUR CRITICAL FIELDS ARE HERE AND NOT DERIVED FROM THE NAME.</strong>
 * They could be derived — a name containing "name" is critical — and that would be
 * wrong the moment the bank adds a field. The list is explicit because the consequence
 * of being wrong is asymmetric: a field wrongly marked critical tells the customer their
 * application will be reviewed manually, which is alarming; a field wrongly NOT marked
 * critical tells the customer nothing, and the server still flags the case and the
 * customer finds out later. So the client's list errs towards marking.
 */
const FIELD_KINDS: Record<string, FieldKind> = {
  full_name: {
    labelKey: 'flow.fieldReview.fullName',
    critical: true,
    format: 'TEXT',
  },
  date_of_birth: {
    labelKey: 'flow.fieldReview.dateOfBirth',
    critical: true,
    format: 'DATE_OF_BIRTH',
  },
  document_number: {
    labelKey: 'flow.fieldReview.documentNumber',
    critical: true,
    format: 'DOCUMENT_NUMBER',
  },
  nationality: {
    labelKey: 'flow.fieldReview.nationality',
    critical: true,
    format: 'TEXT',
  },
  // Non-critical fields the client knows how to label. The engine's extractor reads
  // these too, and a customer who is shown a raw field name reads "sex" as an intrusion
  // and "expiry_date" as a mystery.
  father_name: {
    labelKey: 'flow.fieldReview.fatherName',
    critical: false,
    format: 'TEXT',
  },
  mother_name: {
    labelKey: 'flow.fieldReview.motherName',
    critical: false,
    format: 'TEXT',
  },
  date_of_expiry: {
    labelKey: 'flow.fieldReview.dateOfExpiry',
    critical: false,
    format: 'TEXT',
  },
  address: {
    labelKey: 'flow.fieldReview.address',
    critical: false,
    format: 'TEXT',
  },
};

/**
 * One field the OCR read, in the shape the review renders it.
 *
 * <p><strong>WHY THIS IS THE ONE SHAPE.</strong> The flow store holds these fields, the
 * review renders them and the server sends them, so a second type with the same fields
 * would be a second thing to keep in step — and the drift would show up as a field the
 * customer cannot correct.
 */
export type ReviewField = {
  /** The field's name, as the OCR engine reads it. */
  readonly field: string;
  /** What the OCR read. Never modified. */
  readonly ocrValue: string;
  /**
   * The OCR's confidence, from 0 to 1.
   *
   * <p>Null when the server did not send one. A field with no confidence is treated
   * as NEEDING REVIEW, because "the server did not tell us it was sure" and "the server
   * told us it was sure" are different states and only the second one may be presented
   * as settled.
   */
  readonly confidence: number | null;
  /** Whether a correction to this field raises the case's risk. */
  readonly critical: boolean;
};

/**
 * The kind of a field, if the client knows it.
 *
 * @param field the field's name
 * @returns the kind, or null for a field the client has never heard of
 */
export function fieldKindFor(field: string): FieldKind | null {
  return FIELD_KINDS[field] ?? null;
}

/**
 * The translation key for a field's label.
 *
 * <p>A field the client does not know falls back to the server's own name, so the
 * customer sees something rather than a blank line. The raw name is not pretty, but it
 * is the server's word for the thing, and inventing a label for a field the client does
 * not understand would be worse.
 *
 * @param field the field's name
 * @returns the translation key, or null when the client does not know the field
 */
export function labelKeyFor(field: string): string | null {
  return fieldKindFor(field)?.labelKey ?? null;
}

/**
 * Whether a field's reading is one the customer should look at.
 *
 * <p><strong>WHY THE ABSENT CONFIDENCE COUNTS AS LOW.</strong> The server sends a
 * confidence with every field it has a confidence for. A field with none is a field the
 * server could not measure — an unreadable field, or a field read by an engine that
 * does not report one. Either way the platform is not asserting it read that field
 * confidently, so the customer is asked.
 *
 * @param field the field
 * @returns whether the field needs the customer's eye
 */
export function needsReview(field: ReviewField): boolean {
  if (field.confidence === null) {
    return true;
  }
  return field.confidence <= LOW_CONFIDENCE_THRESHOLD;
}

/**
 * Whether a field is one whose correction raises the case's risk.
 *
 * <p><strong>WHY THE SERVER'S FLAG WINS.</strong> The server decides the criticality,
 * because the server is what flags the case and the server's set is what the risk
 * module reads. The client's list is used only to label and validate. So this returns
 * the server's flag, and the client's list does not get to contradict it.
 *
 * <p>The one thing the client adds is the case the server cannot: a field the server
 * has never heard of, but whose name the client recognises as one of the four critical
 * ones, is still treated as critical by the client. That can only happen if the server
 * sent the field without the flag, and in that case the customer is better told.
 *
 * @param field the field
 * @returns whether correcting the field raises the risk
 */
export function isCritical(field: ReviewField): boolean {
  if (field.critical) {
    return true;
  }
  return fieldKindFor(field.field)?.critical === true;
}

/**
 * The outcome of validating a corrected value.
 */
export type ValidationOutcome =
  | { readonly valid: true }
  | { readonly valid: false; readonly reason: 'EMPTY' | 'INVALID_DATE' | 'IMPLAUSIBLE_DATE' | 'INVALID_DOCUMENT_NUMBER' };

/**
 * The earliest year a date of birth may be.
 *
 * <p>A person who can hold a phone, hold a document up to a camera and answer a
 * questionnaire cannot have been born before this. It is a sanity bound, not a real
 * check — the point is to reject the years the OCR produced by misreading a digit.
 */
const EARLIEST_BIRTH_YEAR = 1900;

/**
 * The latest year a date of birth may be.
 *
 * <p>A date of birth in the future is a misread date, and a customer cannot correct it
 * to a future date either.
 */
const LATEST_BIRTH_YEAR = new Date().getFullYear();

/**
 * Validates a corrected value for a field.
 *
 * <p><strong>WHY THE VALIDATION IS ABOUT THE FIELD AND NOT ABOUT THE WHOLE FORM.</strong>
 * Each field has its own rule, and the rules are different kinds of rule. A date of
 * birth that parses is not necessarily right — 1890 parses — so the date rule has two
 * stages, and the second stage is the one that catches the OCR's mistakes. A document
 * number's rule is a SHAPE rule, not a plausibility rule: the platform does not know the
 * bank's numbering scheme, and inventing one would reject valid numbers.
 *
 * <p><strong>WHY THE EMPTY CHECK COMES FIRST.</strong> An empty value would otherwise
 * fail the date rule and the document-number rule too, and the customer would be told
 * their date of birth is invalid when they had simply cleared the box. The remedy the
 * message gives must be the one they can act on.
 *
 * @param field the field being corrected
 * @param value the corrected value
 * @returns whether the value is acceptable, and if not, why
 */
export function validateCorrection(field: ReviewField, value: string): ValidationOutcome {
  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return { valid: false, reason: 'EMPTY' };
  }

  const kind = fieldKindFor(field.field);

  // A field the client does not know is validated only for emptiness. Guessing at a
  // format for an unfamiliar field would reject valid corrections.
  if (kind === null) {
    return { valid: true };
  }

  switch (kind.format) {
    case 'TEXT':
      return { valid: true };

    case 'DATE_OF_BIRTH':
      return validateDateOfBirth(trimmed);

    case 'DOCUMENT_NUMBER':
      return validateDocumentNumber(trimmed);

    default:
      return { valid: true };
  }
}

/**
 * The date formats a date of birth may be written in.
 *
 * <p><strong>WHY THE LIST IS EXPLICIT.</strong> The OCR reads TEXT, and the text on a
 * Bangladeshi identity document is written in at least three shapes: the ISO form the
 * platform stores ({@code 1990-01-15}), the day-first form the document itself uses
 * ({@code 15.01.1990}), and the Bangla form ({@code ১৫ জানুয়ারি ১৯৯০}). The customer
 * correcting the field will most likely type what they see on the document, so all
 * three have to be accepted — and the accepted forms are checked in an order that
 * cannot mistake one for another.
 *
 * <p>The separators matter too: {@code 15.01.1990} and {@code 15/01/1990} and
 * {@code 15-01-1990} are the same date written three ways, and a customer who uses the
 * wrong separator has done nothing wrong and must not be told they have.
 */
const DATE_PATTERNS: readonly { readonly pattern: RegExp; readonly order: 'ymd' | 'dmy' }[] = [
  { pattern: /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/, order: 'ymd' },
  { pattern: /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/, order: 'dmy' },
];

/**
 * The Bangla digits, and what they are in Latin digits.
 */
const BANGLA_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

/**
 * Turns Bangla digits into Latin ones.
 *
 * <p><strong>WHY THIS IS HERE AND NOT ONLY IN THE NUMERALS MODULE.</strong> The
 * numerals module converts a number for DISPLAY, in the current locale. This converts a
 * string the CUSTOMER TYPED, in any locale, so that it can be parsed. A customer who
 * types their date of birth in Bangla digits has typed something perfectly valid, and
 * the platform must read it.
 *
 * @param value the text
 * @returns the text with any Bangla digits replaced by Latin ones
 */
export function normalizeDigits(value: string): string {
  let result = '';
  for (const character of value) {
    result += BANGLA_DIGITS[character] ?? character;
  }
  return result;
}

/**
 * The Bangla month names, in the order a Bangladeshi document writes them.
 *
 * <p>Written out because the Bangladeshi calendar's months are named, and the document
 * says {@code ১৫ জানুয়ারি ১৯৯০}. The names are matched case-insensitively and with any
 * internal whitespace collapsed, because a customer typing on a phone keyboard will
 * produce a variety of spacings.
 */
const BANGLA_MONTHS: readonly { readonly name: string; readonly month: number }[] = [
  { name: 'জানুয়ারি', month: 1 },
  { name: 'ফেব্রুয়ারি', month: 2 },
  { name: 'মার্চ', month: 3 },
  { name: 'এপ্রিল', month: 4 },
  { name: 'মে', month: 5 },
  { name: 'জুন', month: 6 },
  { name: 'জুলাই', month: 7 },
  { name: 'আগস্ট', month: 8 },
  { name: 'সেপ্টেম্বর', month: 9 },
  { name: 'অক্টোবর', month: 10 },
  { name: 'নভেম্বর', month: 11 },
  { name: 'ডিসেম্বর', month: 12 },
];

/**
 * Parses a date of birth written in one of the accepted formats.
 *
 * @param value the text, already normalised to Latin digits
 * @returns the date, or null when the text is not a date
 */
function parseDateOfBirth(value: string): Date | null {
  for (const { pattern, order } of DATE_PATTERNS) {
    const match = pattern.exec(value);
    if (match === null) {
      continue;
    }

    const [, firstText, secondText, thirdText] = match;
    if (firstText === undefined || secondText === undefined || thirdText === undefined) {
      continue;
    }

    const first = Number(firstText);
    const second = Number(secondText);
    const third = Number(thirdText);

    /*
     * The three capture groups are read INTO their roles, not into year, month and
     * day by position. In {@code ymd} the groups ARE year, month, day; in {@code dmy}
     * they are day, month, year — so the middle group is the month in BOTH orders and
     * the first and third swap. Reading them by position is the bug this comment
     * exists for: it turns 15.01.1990 into the 15th month of 1990, which is not a
     * date, and then reports the customer's perfectly ordinary date of birth as
     * unreadable.
     */
    const year = order === 'ymd' ? first : third;
    const month = second;
    const day = order === 'ymd' ? third : first;

    // The Date constructor with an explicit month and day is checked afterwards, because
    // `new Date(1990, 1, 30)` silently becomes the 2nd of March — which is a date the
    // customer did not write, and which would then pass a plausibility check.
    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }

    return date;
  }

  return parseBanglaDate(value);
}

/**
 * Parses a date of birth written with a Bangla month name.
 *
 * @param value the text, already normalised to Latin digits
 * @returns the date, or null when the text is not a date
 */
function parseBanglaDate(value: string): Date | null {
  const match = /^(\d{1,2})\s*([^\d]+?)\s*(\d{4})$/.exec(value);
  if (match === null) {
    return null;
  }

  const [, dayText, monthName, yearText] = match;
  if (dayText === undefined || monthName === undefined || yearText === undefined) {
    return null;
  }

  const day = Number(dayText);
  const year = Number(yearText);
  const monthText = monthName.replace(/\s+/g, '').toLowerCase();

  const month = BANGLA_MONTHS.find(
    (candidate) => candidate.name.replace(/\s+/g, '').toLowerCase() === monthText,
  );

  if (month === undefined) {
    return null;
  }

  const date = new Date(year, month.month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month.month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

/**
 * Validates a date of birth.
 *
 * <p>Two stages, and both are needed. The first rejects a value that is not a date at
 * all. The second rejects a date that IS a date but cannot be a date of birth — the
 * 31st of February, a year in the future, a year before anyone alive was born. The
 * second stage is the one that catches the OCR's mistakes, because a misread digit
 * usually produces a date that exists.
 *
 * @param value the corrected value, trimmed
 * @returns the outcome
 */
function validateDateOfBirth(value: string): ValidationOutcome {
  const normalized = normalizeDigits(value);

  const date = parseDateOfBirth(normalized);
  if (date === null) {
    return { valid: false, reason: 'INVALID_DATE' };
  }

  const year = date.getFullYear();
  if (year < EARLIEST_BIRTH_YEAR || year > LATEST_BIRTH_YEAR) {
    return { valid: false, reason: 'IMPLAUSIBLE_DATE' };
  }

  // A date of birth in the future within the accepted year range — today is the 1st
  // and the customer wrote the 15th. The month and day have to be compared, not just
  // the year, or a date three weeks ahead passes.
  const today = new Date();
  if (date.getTime() > today.getTime()) {
    return { valid: false, reason: 'IMPLAUSIBLE_DATE' };
  }

  return { valid: true };
}

/**
 * The validation rules for one field's correction, in react-hook-form's shape.
 *
 * <p><strong>WHY THE VALIDATOR IS A FUNCTION AND NOT A SET OF BUILT-IN RULES.</strong> The
 * rules differ per field and per reason, and the reasons carry their own messages. A
 * {@code required} rule plus a {@code pattern} rule would produce the same message for
 * every failure of a field, and the customer's remedy differs: an empty date of birth
 * needs typing, an impossible one needs re-reading the document, and a malformed
 * document number needs the whole number.
 *
 * <p><strong>WHY THE VALIDATOR DECIDES FOR ITSELF WHETHER THE FIELD WAS CORRECTED.</strong>
 * An earlier version took the form's dirty flag as an argument and skipped validation
 * when the field was not dirty. That was broken, and it was broken in a way that only
 * showed up when the customer ACTUALLY corrected something: the flag is read at render
 * time, and the rules were registered before the customer's keystroke turned the flag
 * on — so the very first keystroke in a field was validated against no rules at all,
 * and the error appeared only on the SECOND keystroke. A customer who cleared a field
 * and typed a replacement would be shown no error for the value they had just typed.
 *
 * <p>So the validator asks the question itself: does this value differ from what was
 * read? That IS the definition of a correction, it is available at validation time, and
 * it does not depend on a render having happened first.
 *
 * <p><strong>WHY AN UNCHANGED FIELD IS NOT VALIDATED AT ALL.</strong> The OCR's own
 * reading is not the customer's correction, and the platform does not get to reject a
 * customer's document because the ENGINE produced something odd. A field the customer
 * left alone passes validation whatever it contains. This matters for a field the
 * engine could not read at all — an empty reading is not the customer's mistake, and it
 * must not block them from submitting the fields they did correct.
 *
 * @param field the field
 * @param t the translation function
 * @returns react-hook-form's rules
 */
export function correctionRules(
  field: ReviewField,
  t: (key: string, params?: Record<string, string | number>) => string,
): Record<string, unknown> {
  return {
    validate: (value: unknown) => {
      if (typeof value !== 'string') {
        return t('flow.fieldReview.errorEmpty');
      }

      // The field was not corrected — the reading stands, whatever it says.
      if (value.trim() === field.ocrValue.trim()) {
        return true;
      }

      const outcome = validateCorrection(field, value);

      if (outcome.valid) {
        return true;
      }

      switch (outcome.reason) {
        case 'EMPTY':
          return t('flow.fieldReview.errorEmpty');
        case 'INVALID_DATE':
          return t('flow.fieldReview.errorInvalidDate');
        case 'IMPLAUSIBLE_DATE':
          return t('flow.fieldReview.errorImplausibleDate');
        case 'INVALID_DOCUMENT_NUMBER':
          return t('flow.fieldReview.errorInvalidDocumentNumber');
        default:
          return t('flow.fieldReview.errorEmpty');
      }
    },
  };
}

/**
 * The document number's shape.
 *
 * <p><strong>WHY THE LENGTH IS A RANGE AND NOT A FIXED LENGTH.</strong> The platform
 * does not know the bank's numbering scheme, and a Bangladeshi NID is 10 digits, 13
 * digits or 17 digits depending on the form it was issued on, while other banks use
 * alphanumeric numbers. So the rule is the one thing every one of them shares: it is
 * made of letters and digits, and it is not so short that it is obviously a fragment
 * of a longer number.
 *
 * <p><strong>WHY THE MINIMUM IS 4.</strong> A one or two character value is not a
 * document number; it is a piece of one — and a customer correcting a number whose
 * second half was missed should be told to check the whole number rather than to
 * submit {@code 42}.
 */
const DOCUMENT_NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\-/ ]{3,31}$/;

/**
 * Validates a document number.
 *
 * @param value the corrected value, trimmed
 * @returns the outcome
 */
function validateDocumentNumber(value: string): ValidationOutcome {
  if (!DOCUMENT_NUMBER_PATTERN.test(value)) {
    return { valid: false, reason: 'INVALID_DOCUMENT_NUMBER' };
  }
  return { valid: true };
}
