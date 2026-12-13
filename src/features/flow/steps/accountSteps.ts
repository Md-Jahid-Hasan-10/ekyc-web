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
        label: readLocalised(option, locale) ?? value,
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
 * The account types the bank offers.
 *
 * @param config the step's configuration
 * @returns the account types, in the bank's order
 */
export function readAccountTypes(config: Record<string, unknown> | undefined): string[] {
  return readOptions(config, 'accountTypes');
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
  return value;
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
 * Reads the service list.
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
    return [];
  }

  const raw = config['services'];
  if (!Array.isArray(raw)) {
    return [];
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
 * The terms-and-conditions box.
 *
 * @param config the step's configuration
 * @param locale the customer's language
 * @returns the label for the terms, or null when there is no terms box
 */
export function readTermsLabel(
  config: Record<string, unknown> | undefined,
  locale: Locale = 'en',
): string | null {
  if (config === undefined) {
    return null;
  }

  const raw = config['termsAccepted'];
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  return readLocalised(record, locale);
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
