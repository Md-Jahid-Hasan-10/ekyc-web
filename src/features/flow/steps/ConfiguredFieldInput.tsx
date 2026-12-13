import { Controller, useForm } from 'react-hook-form';

import { useTranslation } from '@/i18n';
import type { ConfiguredField, FormValues } from './accountSteps';

/**
 * The props a configured field needs.
 */
interface ConfiguredFieldProps {
  /** The field to render. */
  field: ConfiguredField;
  /** The form the field belongs to. */
  control: ReturnType<typeof useForm<FormValues>>['control'];
  /** The form's errors. */
  errors: ReturnType<typeof useForm<FormValues>>['formState']['errors'];
  /**
   * The server's own message for this field, if it refused the payload.
   *
   * <p><strong>WHY THE SERVER'S MESSAGE WINS OVER THE CLIENT'S.</strong> The server's
   * rules are the ones that decide, and the bank's customers are the ones who read them.
   * The client's own rule is the convenience that stops an obviously incomplete form
   * from being sent; once the server has spoken, its message is the one shown.
   */
  serverError: string | undefined;
  /** Whether the field must be filled in. */
  required: boolean;
  /** The message shown when a required field is left empty. */
  requiredMessage: string;
  /** The message shown when the value is the wrong shape. */
  invalidMessage: string;
  /** The label for the "yes" option of a boolean. */
  yesLabel: string;
  /** The label for the "no" option of a boolean. */
  noLabel: string;
  /** Called when the "same as present" style checkbox is toggled. */
  onBooleanChange?: (name: string, value: boolean) => void;
}

/**
 * One configured field, rendered according to its kind.
 *
 * <p><strong>WHY THE CONTROL IS CHOSEN FROM THE FIELD'S KIND AND NOT FROM ITS NAME.</strong>
 * A field called {@code dateOfBirth} might be a date, might be a text a customer types
 * the date into, and might be something the bank has changed. The bank says which it is,
 * in the same configuration that says what the field is — so the client renders that
 * rather than guessing from the name.
 *
 * <p><strong>WHY THE ERROR IS BELOW THE CONTROL AND NOT ONLY ABOVE.</strong> The step
 * shell's error area carries the step-level failure, and it is announced. A field-level
 * error belongs to its field, so it is rendered next to that field, where the customer
 * is looking when they read it.
 */
export function ConfiguredFieldInput({
  field,
  control,
  errors,
  serverError,
  required,
  requiredMessage,
  invalidMessage,
  yesLabel,
  noLabel,
  onBooleanChange,
}: ConfiguredFieldProps) {
  const { t } = useTranslation();

  const error = errors[field.name];
  const message = serverError ?? (error?.message as string | undefined);

  /**
   * The text on the dropdown's empty option.
   *
   * <p><strong>THE CUSTOMER'S OWN LANGUAGE, ALWAYS.</strong> A dropdown whose empty
   * option said "Choose one" in English would ask a Bangla-speaking customer to read
   * English to choose an answer from a Bangla list.
   */
  const placeholderLabel = field.placeholderLabel || t('flow.account.chooseOne');

  const label = (
    <label className="field__label" htmlFor={`field-${field.name}`}>
      {field.label}
      {required ? <span aria-hidden="true"> *</span> : null}
    </label>
  );

  return (
    <div className="field" data-field-name={field.name}>
      {field.kind === 'DROPDOWN' ? (
        <>
          {label}
          <Controller
            name={field.name}
            control={control}
            rules={{
              required: required ? requiredMessage : false,
              validate: (value: unknown) =>
                required && (value === undefined || value === null || value === '')
                  ? requiredMessage
                  : true,
            }}
            render={({ field: controlled }) => (
              <select
                id={`field-${field.name}`}
                name={controlled.name}
                className="field__control"
                aria-invalid={message !== undefined}
                value={
                  controlled.value === undefined || controlled.value === null
                    ? ''
                    : String(controlled.value)
                }
                onChange={(event) => controlled.onChange(event.target.value)}
                onBlur={controlled.onBlur}
                ref={controlled.ref}
              >
                <option value="">{placeholderLabel}</option>
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          />
        </>
      ) : field.kind === 'SINGLE_SELECT' ? (
        <fieldset className="field">
          <legend className="field__label">
            {field.label}
            {required ? <span aria-hidden="true"> *</span> : null}
          </legend>

          <Controller
            name={field.name}
            control={control}
            rules={{
              required: required ? requiredMessage : false,
              validate: (value: unknown) =>
                required && (value === undefined || value === null || value === '')
                  ? requiredMessage
                  : true,
            }}
            render={({ field: controlled }) => (
              <div className="flex flex-col gap-2">
                {field.options.map((option) => (
                  <label className="field__radio" key={option.value}>
                    <input
                      id={`field-${field.name}-${option.value}`}
                      name={controlled.name}
                      type="radio"
                      value={option.value}
                      checked={controlled.value === option.value}
                      onChange={() => controlled.onChange(option.value)}
                      onBlur={controlled.onBlur}
                      ref={option === field.options[0] ? controlled.ref : undefined}
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            )}
          />
        </fieldset>
      ) : field.kind === 'BOOLEAN' ? (
        <>
          {label}
          <Controller
            name={field.name}
            control={control}
            rules={{
              validate: (value: unknown) =>
                required && value !== true && value !== false ? requiredMessage : true,
            }}
            render={({ field: controlled }) => (
              <div className="flex flex-col gap-2">
                <label className="field__radio">
                  <input
                    id={`field-${field.name}`}
                    name={controlled.name}
                    type="radio"
                    value="true"
                    checked={controlled.value === true}
                    onChange={() => {
                      controlled.onChange(true);
                      onBooleanChange?.(field.name, true);
                    }}
                    onBlur={controlled.onBlur}
                    ref={controlled.ref}
                  />
                  {yesLabel}
                </label>
                <label className="field__radio">
                  <input
                    id={`field-${field.name}-no`}
                    name={controlled.name}
                    type="radio"
                    value="false"
                    checked={controlled.value === false}
                    onChange={() => {
                      controlled.onChange(false);
                      onBooleanChange?.(field.name, false);
                    }}
                  />
                  {noLabel}
                </label>
              </div>
            )}
          />
        </>
      ) : (
        <>
          {label}
          <Controller
            name={field.name}
            control={control}
            rules={{
              required: required ? requiredMessage : false,
              validate: (value: unknown) => {
                if (value === undefined || value === null || value === '') {
                  return required ? requiredMessage : true;
                }
                if (field.kind === 'EMAIL' && !isEmail(String(value))) {
                  return invalidMessage;
                }
                if (field.kind === 'NUMBER' && !Number.isFinite(Number(value))) {
                  return invalidMessage;
                }
                return true;
              },
            }}
            render={({ field: controlled }) => (
              <input
                id={`field-${field.name}`}
                name={controlled.name}
                type={inputType(field)}
                inputMode={inputMode(field)}
                className="field__control"
                aria-invalid={message !== undefined}
                value={
                  controlled.value === undefined || controlled.value === null
                    ? ''
                    : String(controlled.value)
                }
                onChange={(event) => controlled.onChange(event.target.value)}
                onBlur={controlled.onBlur}
                ref={controlled.ref}
              />
            )}
          />
        </>
      )}

      {message !== undefined ? (
        <p className="field__error" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The HTML input type for a field.
 *
 * @param field the field
 * @returns the input type
 */
function inputType(field: ConfiguredField): string {
  switch (field.kind) {
    case 'DATE':
      return 'date';
    case 'EMAIL':
      return 'email';
    case 'NUMBER':
      return 'number';
    default:
      return 'text';
  }
}

/**
 * The input mode for a field — the on-screen keyboard a phone shows.
 *
 * @param field the field
 * @returns the input mode
 */
function inputMode(field: ConfiguredField): 'email' | 'decimal' | undefined {
  switch (field.kind) {
    case 'EMAIL':
      return 'email';
    case 'NUMBER':
      return 'decimal';
    default:
      return undefined;
  }
}

/**
 * Whether a value looks like an email address.
 *
 * <p><strong>WHY THE CLIENT CHECKS THIS AT ALL.</strong> The server checks it too, and
 * the server's check is the one that decides. But the client catching it here saves the
 * customer a round trip on a slow mobile connection, and the rule is the obvious one:
 * something, an at sign, something, a dot, something.
 *
 * @param value the value
 * @returns whether it looks like an email address
 */
function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
