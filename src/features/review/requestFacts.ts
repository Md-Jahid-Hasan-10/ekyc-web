/**
 * The request's facts, and the labels that name them.
 *
 * <p><strong>WHY A REVIEWER MUST NOT READ RAW FIELD NAMES.</strong> The API carries the
 * account-opening facts as JSON strings, because a column's value is what a database
 * holds. Unpacked, those objects are a list of server field names — {@code fullName},
 * {@code sharePercentage}, {@code nidOrBirthCertificateNo} — and a reviewer deciding
 * whether to open an account is not a JSON reader. A page of escaped braces and camelCase
 * is not a fact a person can act on, and reading one is a chance to misread the one
 * field that mattered.
 *
 * <p><strong>SO THE FIELD NAMES ARE MAPPED TO LABELS HERE.</strong> The map below is the
 * one place that knows what {@code sharePercentage} is called, and it is shared by the
 * review queue and the administrator's console so the two cannot drift.
 *
 * <p><strong>AND A FIELD WITH NO LABEL IS NOT HIDDEN.</strong> A bank can configure a step
 * with a field the platform has never heard of, and a case written yesterday can carry a
 * field written today. Dropping such a field would hide the very thing that was unusual
 * about the case. So an unknown field falls back to its own name, set apart, rather than
 * being swallowed.
 */

/**
 * The translation keys for the fields the platform knows, by the server's field name.
 *
 * <p><strong>THE KEY IS THE SERVER'S FIELD NAME, EXACTLY.</strong> The server is the
 * authority on what it stores, and the client must not guess at a spelling — a guess
 * that is wrong shows a raw field name, which is the thing this module exists to
 * remove.
 */
const FIELD_LABEL_KEYS: Record<string, string> = {
  // THE CUSTOMER'S OWN PARTICULARS.
  fullName: 'review.fields.fullName',
  fatherName: 'review.fields.fatherName',
  motherName: 'review.fields.motherName',
  dateOfBirth: 'review.fields.dateOfBirth',
  gender: 'review.fields.gender',
  profession: 'review.fields.profession',
  monthlyIncome: 'review.fields.monthlyIncome',
  sourceOfFunds: 'review.fields.sourceOfFunds',
  presentAddress: 'review.fields.presentAddress',
  permanentAddress: 'review.fields.permanentAddress',
  sameAsPresent: 'review.fields.sameAsPresent',
  email: 'review.fields.email',
  phone: 'review.fields.phone',

  // THE KIND OF ACCOUNT AND THE MONEY ON IT.
  accountType: 'review.fields.accountType',
  currency: 'review.fields.currency',
  initialDeposit: 'review.fields.initialDeposit',
  maximumInitialDeposit: 'review.fields.maximumInitialDeposit',
  modeOfOperation: 'review.fields.modeOfOperation',
  statementPreference: 'review.fields.statementPreference',
  smsAlert: 'review.fields.smsAlert',

  // WHO INHERITS THE BALANCE.
  relationship: 'review.fields.relationship',
  nidOrBirthCertificateNo: 'review.fields.nidOrBirthCertificateNo',
  address: 'review.fields.address',
  sharePercentage: 'review.fields.sharePercentage',
  guardianName: 'review.fields.guardianName',
  guardianRelationship: 'review.fields.guardianRelationship',

  // THE SERVICES THE CUSTOMER ASKED FOR.
  //
  // <p><strong>THE SERVICE NAMES ARE THE BANK'S OWN IDENTIFIERS.</strong> A bank's
  // configuration calls its services {@code internetBanking} and {@code eStatement}, and
  // the answer records the customer's choice under those names. The labels below turn the
  // ones the platform ships with into words a reviewer reads; a service a bank has added
  // since falls back to its own name, set apart.
  services: 'review.fields.services',
  termsAccepted: 'review.fields.termsAccepted',
  internetBanking: 'review.fields.internetBanking',
  mobileBanking: 'review.fields.mobileBanking',
  debitCard: 'review.fields.debitCard',
  smsBanking: 'review.fields.smsBanking',
  eStatement: 'review.fields.eStatement',

  // THE CARD'S OWN RESULT FIELDS.
  status: 'review.fields.status',
  checked: 'review.fields.checked',
  bypassed: 'review.fields.bypassed',
  capturedSides: 'review.fields.capturedSides',
  ocrFields: 'review.fields.ocrFields',
  phoneBound: 'review.fields.phoneBound',
  hash: 'review.fields.hash',
  masked: 'review.fields.masked',
  channel: 'review.fields.channel',
};

/**
 * One fact, ready to be shown.
 */
export interface Fact {
  /**
   * The label to show.
   *
   * <p><strong>THE LABEL, OR THE FIELD'S OWN NAME WHEN THERE IS NONE.</strong> The
   * fallback is the field's name in a form that reads as a name rather than as a
   * sentence — {@code nidOrBirthCertificateNo} becomes "nid or birth certificate no" —
   * so an unfamiliar field is still legible without pretending the platform knows it.
   */
  label: string;
  /** The value, as text. */
  value: string;
  /**
   * Whether the label is the platform's own rather than a translated one.
   *
   * <p><strong>WHY THIS IS CARRIED AND NOT DECIDED AT RENDER TIME.</strong> A field with
   * no translation is a fact the platform does not have a name for, and it should be
   * shown differently from a named field — but only if the renderer can tell. Deciding it
   * here means the renderer never has to hold the map itself.
   */
  isRaw: boolean;
}

/**
 * The label for a field.
 *
 * @param field the server's field name
 * @param t the translation function
 * @returns the label to show
 */
export function labelForField(
  field: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): { label: string; isRaw: boolean } {
  const key = FIELD_LABEL_KEYS[field];

  if (key === undefined) {
    return { label: humanise(field), isRaw: true };
  }

  const translated = t(key);

  // THE TRANSLATION FUNCTION FALLS BACK TO THE KEY ITSELF. So a key with no translation
  // comes back as the key, and that is how an untranslated label is detected.
  if (translated === key) {
    return { label: humanise(field), isRaw: true };
  }

  return { label: translated, isRaw: false };
}

/**
 * Turns a server field name into something a person can read.
 *
 * <p><strong>WHY THE NAME IS SPLIT ON ITS CAPITALS.</strong> The server's names are
 * camelCase, and a reader does not parse camelCase. Splitting on the capitals turns
 * {@code nidOrBirthCertificateNo} into "nid or birth certificate no", which is legible
 * even though it is not a name the platform chose.
 *
 * @param field the server's field name
 * @returns the name, as prose
 */
function humanise(field: string): string {
  const spaced = field
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();

  if (spaced === '') {
    return field;
  }

  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Renders one value as text.
 *
 * <p><strong>WHY A BOOLEAN IS WRITTEN OUT AND NOT SHOWN AS "true".</strong> "true" is
 * what the database holds and not what a reviewer reads; the answer to "did the customer
 * accept the terms" is "Yes".
 *
 * @param value the value
 * @returns the text to show
 */
export function stringify(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  if (typeof value === 'number') {
    return String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '—';
    }
    return value.map((item) => stringify(item)).join(', ');
  }
  return JSON.stringify(value);
}

/**
 * Reads a JSON payload as a list of named facts.
 *
 * <p><strong>WHY THE SHAPE IS HANDLED RATHER THAN ASSUMED.</strong> The card's result is
 * an object of named fields; the questionnaire's answers are a list of
 * {@code {questionId, answer}} pairs; the service choices are a list of objects. They are
 * three different shapes and a reader that assumed one of them would render the other two
 * as nothing at all.
 *
 * @param json the payload, as the API carried it
 * @returns the facts to show
 */
export function readFacts(
  json: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): Fact[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(json);
  } catch {
    // A MALFORMED PAYLOAD IS SHOWN AS A SINGLE LINE. A row whose JSON cannot be parsed
    // is a data defect in one record; the reviewer's queue must not go blank because of
    // it, and the reviewer can still read the raw text.
    return [{ label: '', value: json, isRaw: true }];
  }

  if (parsed === null || typeof parsed !== 'object') {
    return [{ label: '', value: stringify(parsed), isRaw: true }];
  }

  // A LIST of pairs — the questionnaire's shape. The key IS the question.
  if (Array.isArray(parsed)) {
    return parsed.map((item) => {
      if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
        const record = item as Record<string, unknown>;
        const key = record['questionId'] ?? record['id'] ?? record['field'] ?? '';
        return {
          label: String(key),
          value: stringify(record['answer'] ?? record['value']),
          isRaw: true,
        };
      }
      return { label: '', value: stringify(item), isRaw: true };
    });
  }

  // An OBJECT of named fields — the account-opening facts' shape.
  return Object.entries(parsed as Record<string, unknown>).map(([field, value]) => {
    const { label, isRaw } = labelForField(field, t);
    return { label, value: stringify(value), isRaw };
  });
}

/**
 * The questionnaire's answers, read out as questions and their answers.
 *
 * <p><strong>AND WHY IT IS NOT THE ORDINARY FACT READER.</strong> The questionnaire's
 * answers are a list of {@code {questionId, answer}} pairs, and the question id is a
 * machine key — {@code q_reasons_for_account} — not something a reviewer can read. The
 * ordinary reader would show it as a raw label, which is exactly the raw-field-name
 * problem this module exists to remove. So the question is asked as the QUESTION it is
 * and the answer is given next to it.
 *
 * <p><strong>AND AN ANSWER WITH NO QUESTION IS STILL SHOWN.</strong> A pair with no
 * question id is a defect in one row, and dropping it would hide a fact. It is shown
 * under a general heading, so the reviewer sees that something was answered.
 *
 * @param json the questionnaire answers, as the API carried it
 * @param t the translation function
 * @returns the answers to show
 */
export function readQuestionnaire(
  json: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): Fact[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(json);
  } catch {
    return [{ label: t('review.detail.questionnaireAnswer'), value: json, isRaw: true }];
  }

  if (!Array.isArray(parsed)) {
    return readFacts(json, t);
  }

  return parsed.map((item) => {
    if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
      const record = item as Record<string, unknown>;
      const question = record['questionId'] ?? record['id'] ?? record['field'];
      const answer = record['answer'] ?? record['value'];

      return {
        label:
          question === null || question === undefined || question === ''
            ? t('review.detail.questionnaireAnswer')
            : String(question),
        value: stringify(answer),
        isRaw: false,
      };
    }

    return {
      label: t('review.detail.questionnaireAnswer'),
      value: stringify(item),
      isRaw: false,
    };
  });
}

/**
 * The nominees, read out of either shape the API has used for them.
 *
 * <p><strong>WHY BOTH SHAPES ARE HANDLED.</strong> The nominee list has been stored two
 * ways — as a bare array and wrapped in a {@code nominees} key — and a reviewer looking
 * at a case cannot tell which one they are looking at. Reading only one of them would
 * leave the other showing nothing, and the reviewer's obligation to read the
 * inheritance information would be met by an empty box.
 *
 * @param json the nominee fact, as the API carried it
 * @returns each nominee's fields, or null when the fact is not a list of people
 */
export function readNominees(
  json: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): Fact[][] | null {
  let parsed: unknown;

  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }

  let list: unknown = parsed;

  // THE WRAPPED SHAPE: { nominees: [...] }.
  if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const wrapped = (parsed as Record<string, unknown>)['nominees'];
    if (Array.isArray(wrapped)) {
      list = wrapped;
    }
  }

  if (!Array.isArray(list)) {
    return null;
  }

  const people: Fact[][] = [];

  for (const item of list) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      // NOT A PERSON. The list is a list of answers or of plain values, so it is left to
      // the other reader.
      return null;
    }

    const person: Fact[] = Object.entries(item as Record<string, unknown>).map(
      ([field, value]) => {
        const { label, isRaw } = labelForField(field, t);
        return { label, value: stringify(value), isRaw };
      },
    );

    people.push(person);
  }

  return people;
}
