/**
 * The shared vocabulary of the five account-opening steps.
 *
 * <p><strong>WHY THESE FIVE STEPS SHARE ONE MODULE AND NOT FIVE COPIES.</strong>
 * {@code CUSTOMER_INFORMATION}, {@code ACCOUNT_TYPE}, {@code ACCOUNT_INFORMATION},
 * {@code NOMINEE_INFORMATION} and {@code SERVICE_ENROLLMENT} are all the same shape: the
 * bank configures a set of fields, the client renders them, the customer fills them in and
 * the server checks them. Five copies of that would be five places to fix a bug in the
 * prefill rule, the saved-answer rule or the field-error rule — and the copies would
 * drift, which is how a step ends up prefilling from the NID result while its four
 * siblings do not.
 *
 * <p><strong>WHY THE FIELD LIST COMES FROM THE SERVER AND NOT FROM THE CLIENT.</strong>
 * The fields are the BANK's. A bank that asks for a profession but not a spouse's name
 * must not be made to ask for both, and a bank that adds a field must not need a client
 * release to collect it. The client's job is to render what it is given.
 *
 * <p><strong>WHY THE CONFIG IS PARSED DEFENSIVELY.</strong> The config arrives from the
 * database as JSON, and a bank's own configuration can be incomplete — a tenant that
 * enabled {@code CUSTOMER_INFORMATION} without sending a field list is a tenant whose
 * customers would see an empty form. So every reader has a defined fallback, and a
 * fallback that is an empty list rather than a crash. A malformed configuration must not
 * white-screen a customer who is halfway through a journey.
 */

import type { Locale } from '@/i18n';
import { translate } from '@/i18n';

/**
 * The kinds of control a configured field can be rendered as.
 *
 * <p><strong>WHY THE CLIENT HAS ITS OWN NAMES AND DOES NOT REUSE THE SERVER'S.</strong>
 * The server's questionnaire vocabulary ({@code SINGLE_CHOICE}, {@code MULTI_CHOICE})
 * describes how a QUESTIONNAIRE's options work. These fields describe a form input, and
 * a form input is a different thing — a date, a number, an email. The names are the
 * client's own, and the mapping from the server's config to these happens in
 * {@link readField}.
 */
export type FieldKind =
  | 'TEXT'
  | 'DATE'
  | 'NUMBER'
  | 'EMAIL'
  | 'BOOLEAN'
  | 'SINGLE_SELECT'
  | 'DROPDOWN';

/**
 * One option of a select field.
 */
export interface FieldOption {
  /** The value that is submitted. */
  value: string;
  /** The label in the customer's language. */
  label: string;
}

/**
 * One configured field.
 */
export interface ConfiguredField {
  /** The field's name — the key in the submitted payload. */
  name: string;
  /** The label in the customer's language. */
  label: string;
  /** Whether the customer must fill it in. */
  required: boolean;
  /** The control to render it as. */
  kind: FieldKind;
  /** The options, for a select field. */
  options: FieldOption[];
  /**
   * The text on the dropdown's empty option.
   *
   * <p><strong>THE EMPTY OPTION IS NOT OPTIONAL IN A DROPDOWN.</strong> A select with no
   * empty option opens on the FIRST option, and a customer who did not mean to choose
   * anything would submit the first answer in the bank's list without reading it. So the
   * empty option says "choose one" and is selected until the customer does.
   */
  placeholderLabel: string;
  /**
   * The name of the field this one is prefilled from, in the NID result.
   *
   * <p><strong>WHY THIS IS A NAME AND NOT A PATH.</strong> The NID result is a flat map
   * of the fields the identity check read, so a name is enough. A path would imply a
   * nested structure the platform does not have.
   */
  prefilledFrom: string | null;
}

/**
 * The shape of the answers a step's form holds.
 */
export type FormValues = Record<string, string | number | boolean | undefined>;

/**
 * Reads a string out of a configuration map.
 *
 * @param config the configuration
 * @param key    the key to read
 * @returns the value, or null when it is absent or not a string
 */
function readString(config: Record<string, unknown>, key: string): string | null {
  const value = config[key];
  return typeof value === 'string' && value !== '' ? value : null;
}

/**
 * The kinds of control the configuration may name, and what each becomes.
 *
 * <p><strong>WHY AN UNKNOWN KIND BECOMES TEXT AND NOT AN ERROR.</strong> A bank that
 * configures a kind the client has not heard of — a field type added next year — would
 * otherwise break the journey for every customer of that bank. A text input collects the
 * value well enough that the customer's journey continues, and the server's own
 * validation still decides whether the value is acceptable.
 */
const FIELD_KINDS: Record<string, FieldKind> = {
  TEXT: 'TEXT',
  STRING: 'TEXT',
  DATE: 'DATE',
  NUMBER: 'NUMBER',
  EMAIL: 'EMAIL',
  BOOLEAN: 'BOOLEAN',
  SINGLE_SELECT: 'SINGLE_SELECT',
  SINGLE_CHOICE: 'SINGLE_SELECT',
  DROPDOWN: 'DROPDOWN',
};

/**
 * The field that answers each customer-answered risk factor.
 *
 * <p><strong>THE PLATFORM'S THREE QUESTIONS, AND THE FIELDS THEY ARE ANSWERED BY.</strong>
 * The bank edits its risk matrix in the console, and the option's LABEL there is the one
 * the reviewer reads. But the customer answers the same question on their phone, in their
 * own language, and a Bangla screen showing an English answer is a question a Bangla
 * customer cannot answer confidently.
 *
 * <p><strong>AND THE OPTION'S CODE IS THE KEY, NOT ITS TEXT.</strong> A bank may rename
 * an option, and the platform must not show a stale name for an answer the bank has
 * changed. So the customer's label is looked up by the option's CODE, and the bank's own
 * label is what the customer sees when the code is not one the platform knows — the
 * bank's text is never lost, it is the fallback.
 */
const RISK_OPTION_NAMESPACE_BY_FIELD: Record<string, string> = {
  profession: 'riskOptions.profession',
  monthlyIncome: 'riskOptions.monthlyIncome',
  sourceOfFunds: 'riskOptions.sourceOfFunds',
};

/**
 * Reads one configured field.
 *
 * @param raw    the field as the configuration holds it
 * @param locale the customer's language
 * @returns the field, or null when it has no name
 */
function readField(raw: unknown, locale: Locale): ConfiguredField | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const name = readString(record, 'name');
  if (name === null) {
    return null;
  }

  const kindName = readString(record, 'type') ?? 'TEXT';
  const kind = FIELD_KINDS[kindName.toUpperCase()] ?? 'TEXT';

  const options: FieldOption[] = [];
  const rawOptions = record['options'];
  if (Array.isArray(rawOptions)) {
    for (const entry of rawOptions) {
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
        continue;
      }
      const option = entry as Record<string, unknown>;
      const value = readString(option, 'value');
      if (value === null) {
        continue;
      }
      options.push({
        value,
        label: readOptionLabel(name, option, locale),
      });
    }
  }

  return {
    name,
    label: readLocalised(record, locale) ?? name,
    required: record['required'] === true,
    kind,
    options,
    placeholderLabel: readString(record, 'placeholderLabel') ?? '',
    prefilledFrom: readString(record, 'prefilledFrom'),
  };
}

/**
 * The label a dropdown option is shown with.
 *
 * <p><strong>THE PLATFORM'S OWN WORDING FOR AN ANSWER THE PLATFORM KNOWS.</strong> The
 * three customer-answered questions have a fixed set of answers, and the platform knows
 * what each one is called in the customer's language. So the customer's label is looked
 * up by the option's CODE.
 *
 * <p><strong>AND THE BANK'S OWN LABEL IS THE FALLBACK.</strong> A bank that added an
 * option of its own wrote a label for it, and that label is what its customer reads —
 * the platform must not replace it with the option's code.
 *
 * @param fieldName the field the option belongs to
 * @param option    the option, as the configuration holds it
 * @param locale    the customer's language
 * @returns the label
 */
function readOptionLabel(
  fieldName: string,
  option: Record<string, unknown>,
  locale: Locale,
): string {
  const namespace = RISK_OPTION_NAMESPACE_BY_FIELD[fieldName];
  const value = readString(option, 'value');

  if (namespace !== undefined && value !== null) {
    const localised = translate(locale, `${namespace}.${value}`);
    // A MISSING TRANSLATION RETURNS THE KEY, AND A KEY IS NOT A LABEL.
    if (localised !== `${namespace}.${value}`) {
      return localised;
    }
  }

  return readLocalised(option, locale) ?? value ?? '';
}

/**
 * Reads the configured field list.
 *
 * @param config the step's configuration
 * @param locale the customer's language
 * @returns the fields, in the bank's order
 */
export function readFields(
  config: Record<string, unknown> | undefined,
  locale: Locale = 'en',
): ConfiguredField[] {
  if (config === undefined) {
    return [];
  }

  const raw = config['fields'];
  if (!Array.isArray(raw)) {
    return [];
  }

  const fields: ConfiguredField[] = [];
  for (const entry of raw) {
    const field = readField(entry, locale);
    if (field !== null) {
      fields.push(field);
    }
  }
  return fields;
}

/**
 * Reads a list of string options out of the configuration.
 *
 * @param config the step's configuration
 * @param key    the key to read
 * @returns the options, in the bank's order
 */
export function readOptions(
  config: Record<string, unknown> | undefined,
  key: string,
): string[] {
  if (config === undefined) {
    return [];
  }

  const raw = config[key];
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw.filter((entry): entry is string => typeof entry === 'string');
}

/**
 * The account types the PLATFORM offers, when the bank names none.
 *
 * <p><strong>WHY THESE ARE THE SAME FIVE THE SERVER ACCEPTS.</strong> The server's
 * validator falls back to this exact set when the step's configuration names no account
 * types — so a customer may answer with any of them. A client that rendered nothing
 * would be showing the customer a step they cannot answer, on a step the server would
 * have accepted an answer for. The two lists must not drift, because one is what the
 * customer is offered and the other is what the server will take.
 *
 * <p><strong>AND THE ORDER IS THE ORDER THEY ARE OFFERED IN.</strong> A bank that
 * configures its own list decides its own order; a bank that names none gets the
 * platform's, in the platform's order.
 */
export const DEFAULT_ACCOUNT_TYPES = [
  'SAVINGS',
  'CURRENT',
  'STUDENT',
  'FIXED_DEPOSIT',
  'DPS',
] as const;

/**
 * The Bangla names of the platform's default account types.
 *
 * <p><strong>WHY THE PLATFORM CARRIES NAMES FOR ITS OWN DEFAULTS.</strong> The tenant
 * that configured no labels still needs its customers to read a label rather than an
 * identifier. These are the same words the bank that DID configure labels sends, so a
 * customer who changes bank mid-journey sees no difference.
 */
const DEFAULT_ACCOUNT_TYPE_LABELS_BN: Record<string, string> = {
  SAVINGS: 'সঞ্চয়',
  CURRENT: 'চলতি',
  STUDENT: 'শিক্ষার্থী',
  FIXED_DEPOSIT: 'ফিক্সড ডিপোজিট',
  DPS: 'ডিপিএস',
};

/**
 * The English names of the platform's default account types.
 */
const DEFAULT_ACCOUNT_TYPE_LABELS_EN: Record<string, string> = {
  SAVINGS: 'Savings',
  CURRENT: 'Current',
  STUDENT: 'Student',
  FIXED_DEPOSIT: 'Fixed deposit',
  DPS: 'DPS',
};

/**
 * The account types the bank offers.
 *
 * <p><strong>WHY AN EMPTY CONFIGURATION DOES NOT MEAN AN EMPTY LIST.</strong> A tenant
 * onboarded through the platform's default journey has a published configuration that
 * names no account types — and the step then rendered its legend and NO options at all.
 * The customer was asked a question with no answers, on a step the server was perfectly
 * willing to accept an answer for. So an empty configuration falls back to the
 * platform's default list, which is the same list the server falls back to.
 *
 * <p><strong>AND A BANK THAT WANTS FEWER TYPES SAYS SO.</strong> The fallback is for the
 * tenant that said nothing. A tenant that names two types gets two.
 *
 * @param config the step's configuration
 * @returns the account types, in the bank's order
 */
export function readAccountTypes(config: Record<string, unknown> | undefined): string[] {
  const configured = readOptions(config, 'accountTypes');
  if (configured.length > 0) {
    return configured;
  }
  return [...DEFAULT_ACCOUNT_TYPES];
}

/**
 * The label for an account type.
 *
 * <p><strong>WHY THE LABEL IS LOOKED UP AND NOT GENERATED.</strong> "SAVINGS" rendered
 * raw is an internal identifier on a customer-facing screen. The bank sent a label for
 * each type in the same configuration, so it is used — and the raw value is the
 * fallback, because a type with no label is still better shown than not shown at all.
 *
 * <p><strong>AND WHY THE LABELS COME IN BOTH LANGUAGES.</strong> The bank writes
 * {@code labels} for Bangla and {@code labelsEn} for English, the way the rest of the
 * platform's configuration is written. An English customer shown "সঞ্চয়" is being shown
 * a language they did not choose.
 *
 * @param config the step's configuration
 * @param value  the account type
 * @param locale the customer's language
 * @returns the label
 */
export function accountTypeLabel(
  config: Record<string, unknown> | undefined,
  value: string,
  locale: Locale = 'en',
): string {
  const key = locale === 'bn' ? 'labels' : 'labelsEn';
  const fallbackKey = locale === 'bn' ? 'labelsEn' : 'labels';

  for (const candidate of [key, fallbackKey]) {
    const labels = config?.[candidate];
    if (labels !== null && typeof labels === 'object' && !Array.isArray(labels)) {
      const label = (labels as Record<string, unknown>)[value];
      if (typeof label === 'string' && label !== '') {
        return label;
      }
    }
  }

  // THE BANK NAMED NO LABEL, AND THE RAW VALUE IS NOT A LABEL.
  //
  // "SAVINGS" is an internal identifier. A customer reads a label, and a customer shown
  // "FIXED_DEPOSIT" is being shown the bank's plumbing. So the platform's own labels
  // are used — the same words the bank that DID configure labels sends.
  const fallback = locale === 'bn' ? DEFAULT_ACCOUNT_TYPE_LABELS_BN : DEFAULT_ACCOUNT_TYPE_LABELS_EN;
  return fallback[value] ?? value;
}

/**
 * The names of the services the customer can enrol in.
 *
 * @param config the step's configuration
 * @returns the services, in the bank's order
 */
export interface ConfiguredService {
  /** The service's name — the key in the submitted payload. */
  name: string;
  /** The label in the customer's language. */
  label: string;
}

/**
 * THE PLATFORM'S THREE SERVICES, AND THEIR LABELS.
 *
 * <p><strong>EXACTLY THREE, AND THESE ARE THE SAME THREE THE SERVER ACCEPTS.</strong>
 * Internet banking, a debit card and a cheque. The terms checkbox and the mobile
 * banking, SMS banking and e-statement services were removed from this step, so they
 * are not offered — and the server does not ask for them either.
 *
 * <p><strong>AND THE LABELS ARE THE CUSTOMER'S, NOT THE FIELD NAMES.</strong> A customer
 * reads "Internet banking", not "internetBanking". A radio group labelled with the
 * field's own name is the platform's plumbing shown to a person, and a customer who
 * cannot read the question cannot answer it.
 */
const DEFAULT_SERVICES: ReadonlyArray<{ name: string; label: string; labelEn: string }> = [
  { name: 'internetBanking', label: 'ইন্টারনেট ব্যাংকিং', labelEn: 'Internet banking' },
  { name: 'debitCard', label: 'ডেবিট কার্ড', labelEn: 'Debit card' },
  { name: 'cheque', label: 'চেক', labelEn: 'Cheque' },
];

/**
 * The platform's currencies, in the order they are offered.
 *
 * <p><strong>BDT FIRST, AND THE SECOND IS USD.</strong> A Bangladesh bank opens its
 * accounts in taka, and a remittance account is opened in dollars often enough to be
 * worth offering.
 *
 * <p><strong>AND THIS IS THE SAME LIST THE SERVER ACCEPTS.</strong> The client must not
 * offer a currency the server would refuse, and the server must not refuse a currency
 * the client offered — so the list is the same one on both sides.
 */
export const DEFAULT_CURRENCIES = ['BDT', 'USD'] as const;

/**
 * The platform's three services, as the form shows them.
 *
 * @param locale the customer's language
 * @returns the services
 */
function defaultServices(locale: Locale): ConfiguredService[] {
  return DEFAULT_SERVICES.map((service) => ({
    name: service.name,
    label: locale === 'bn' ? service.label : service.labelEn,
  }));
}

/**
 * Reads the currency list.
 *
 * <p><strong>AN EMPTY CONFIGURATION DOES NOT MEAN AN EMPTY LIST.</strong> A dropdown with
 * no options opens onto nothing, and the customer cannot choose an account's currency
 * at all. So the platform's own list stands when the bank named none — and the bank's
 * list replaces it when the bank named some.
 *
 * @param config the step's configuration
 * @returns the currencies, in the bank's order
 */
export function readCurrencies(config: Record<string, unknown> | undefined): string[] {
  const configured = readOptions(config, 'currencies');
  if (configured.length > 0) {
    return configured;
  }
  return [...DEFAULT_CURRENCIES];
}

/**
 * Reads the service list.
 *
 * <p><strong>AN EMPTY CONFIGURATION DOES NOT MEAN AN EMPTY LIST EITHER.</strong> The step
 * asks three questions and the server demands three answers, so a step that renders no
 * radio group is a step the customer cannot complete — and the server would have
 * accepted every one of the three. So the platform's own three stand when the bank
 * named none.
 *
 * <p><strong>AND THE BANK'S OWN LIST WINS WHEN IT NAMES ONE.</strong> A bank that
 * configures its own services gets its own services.
 *
 * @param config the step's configuration
 * @param locale the customer's language
 * @returns the services, in the bank's order
 */
export function readServices(
  config: Record<string, unknown> | undefined,
  locale: Locale = 'en',
): ConfiguredService[] {
  if (config === undefined) {
    return defaultServices(locale);
  }

  const raw = config['services'];
  if (!Array.isArray(raw)) {
    return defaultServices(locale);
  }

  const services: ConfiguredService[] = [];
  for (const entry of raw) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const name = readString(record, 'name');
    if (name === null) {
      continue;
    }
    services.push({
      name,
      label: readLocalised(record, locale) ?? name,
    });
  }

  if (services.length === 0) {
    return defaultServices(locale);
  }

  return services;
}

/**
 * THE BANK'S LABEL, IN THE CUSTOMER'S LANGUAGE.
 *
 * <p><strong>WHY THE LANGUAGE IS CHOSEN HERE AND NOT BY THE BANK.</strong> The bank's
 * configuration carries a label per language — {@code label} for Bangla and
 * {@code labelEn} for English, the way the rest of the platform's configuration is
 * written. Reading the Bangla one for an English customer would put Bangla on an
 * English screen, and the customer reads a language they did not choose.
 *
 * <p><strong>AND WHY THE RAW NAME IS THE LAST RESORT.</strong> A service with no label
 * in any language is still a service the customer can be shown — and the name is what
 * the bank calls it.
 *
 * @param record the configuration entry
 * @param locale the customer's language
 * @returns the label, or null when there is none
 */
function readLocalised(
  record: Record<string, unknown>,
  locale: Locale,
): string | null {
  const localised = locale === 'bn' ? 'label' : 'labelEn';
  const fallback = locale === 'bn' ? 'labelEn' : 'label';

  return readString(record, localised) ?? readString(record, fallback);
}

/**
 * One nominee, as the form holds them.
 */
export interface Nominee {
  /** The nominee's full name. */
  fullName: string;
  /** Their relationship to the customer. */
  relationship: string;
  /** Their date of birth. */
  dateOfBirth: string;
  /** Their NID or birth certificate number. */
  nidOrBirthCertificateNo: string;
  /** Their address. */
  address: string;
  /** Their share of the balance, as a whole number of per cent. */
  sharePercentage: string;
  /** Their guardian's name — required only for a nominee under eighteen. */
  guardianName: string;
  /** Their guardian's relationship. */
  guardianRelationship: string;
}

/**
 * A nominee with nothing filled in.
 *
 * @returns an empty nominee
 */
export function emptyNominee(): Nominee {
  return {
    fullName: '',
    relationship: '',
    dateOfBirth: '',
    nidOrBirthCertificateNo: '',
    address: '',
    sharePercentage: '',
    guardianName: '',
    guardianRelationship: '',
  };
}

/**
 * Reads the nominees out of a saved answer.
 *
 * <p><strong>WHY A MALFORMED LIST IS AN EMPTY LIST AND NOT AN ERROR.</strong> The saved
 * answer was written by this platform, but a row that cannot be read must not take the
 * customer's journey down — they would lose the form because a reviewer would not see
 * their nominees. An empty list is the honest answer: we do not know who they nominated.
 *
 * @param raw the saved answer
 * @returns the nominees, or an empty list
 */
export function readNominees(raw: unknown): Nominee[] {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return [];
  }

  const list = (raw as Record<string, unknown>)['nominees'];
  if (!Array.isArray(list)) {
    return [];
  }

  const nominees: Nominee[] = [];
  for (const entry of list) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      continue;
    }
    const record = entry as Record<string, unknown>;
    nominees.push({
      fullName: readString(record, 'fullName') ?? '',
      relationship: readString(record, 'relationship') ?? '',
      dateOfBirth: readString(record, 'dateOfBirth') ?? '',
      nidOrBirthCertificateNo: readString(record, 'nidOrBirthCertificateNo') ?? '',
      address: readString(record, 'address') ?? '',
      sharePercentage:
        record['sharePercentage'] === undefined || record['sharePercentage'] === null
          ? ''
          : String(record['sharePercentage']),
      guardianName: readString(record, 'guardianName') ?? '',
      guardianRelationship: readString(record, 'guardianRelationship') ?? '',
    });
  }
  return nominees;
}

/**
 * The total of the shares, as a number.
 *
 * <p><strong>WHY A SHARE THAT IS NOT A NUMBER COUNTS AS ZERO.</strong> A share of
 * "abc" is a share the customer has not filled in properly, and the running total the
 * customer sees must not become NaN — a NaN total reads as a broken screen, and it hides
 * the real problem, which is that one field is wrong.
 *
 * @param nominees the nominees
 * @returns the total of the shares
 */
export function totalShare(nominees: Nominee[]): number {
  let total = 0;
  for (const nominee of nominees) {
    const parsed = Number(nominee.sharePercentage);
    if (Number.isFinite(parsed)) {
      total += parsed;
    }
  }
  return total;
}

/**
 * Whether a date of birth is before a given age, on today's date.
 *
 * <p><strong>WHY THE AGE IS COMPUTED HERE AND NOT BY THE SERVER ALONE.</strong> The
 * server decides whether the nomination is acceptable — that is the authority. But the
 * customer is told about the guardian requirement while they are filling the form in, not
 * after they have submitted it and been refused. So the client computes the same thing
 * the server will, to show the guardian fields when they are needed.
 *
 * @param dateOfBirth the date of birth, as {@code YYYY-MM-DD}
 * @param age         the age at which the person is treated as an adult
 * @param today       today's date, for the test to fix it
 * @returns whether the person is under the age
 */
export function isUnderAge(dateOfBirth: string, age: number, today: Date): boolean {
  const parts = dateOfBirth.split('-');
  if (parts.length !== 3) {
    return false;
  }

  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return false;
  }

  const birthday = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(birthday.getTime())) {
    return false;
  }

  let ageNow = today.getUTCFullYear() - year;
  const beforeBirthday =
    today.getUTCMonth() < month - 1 ||
    (today.getUTCMonth() === month - 1 && today.getUTCDate() < day);
  if (beforeBirthday) {
    ageNow -= 1;
  }

  return ageNow < age;
}

/**
 * The field-level errors the server refused with.
 *
 * <p><strong>WHY THE SERVER'S FIELD MAP IS USED AND NOT THE CLIENT'S OWN VALIDATION.</strong>
 * The client's rules are a convenience — they stop an obviously incomplete form from
 * being sent. The server's rules are the ones that decide. So the server's field map is
 * shown on the server's terms, and the client's own rules never override it.
 *
 * @param details the error's details
 * @returns the field name to its message
 */
export function readFieldErrors(details: Record<string, unknown> | undefined): Record<string, string> {
  if (details === undefined) {
    return {};
  }

  const fields = details['fields'];
  if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) {
    return {};
  }

  const errors: Record<string, string> = {};
  for (const [name, message] of Object.entries(fields as Record<string, unknown>)) {
    if (typeof message === 'string' && message !== '') {
      errors[name] = message;
    }
  }
  return errors;
}
