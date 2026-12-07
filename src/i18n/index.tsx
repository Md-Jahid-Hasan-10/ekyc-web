import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_LOCALE, LOCALES, LOCALE_NAMES, type Locale, type MessageTree } from './locales/types';
import { bn } from './locales/bn';
import { en } from './locales/en';
import { toBanglaDigits } from './numerals';

export { DEFAULT_LOCALE, LOCALES, LOCALE_NAMES };
export type { Locale, MessageTree };

/**
 * The catalogues, keyed by locale.
 *
 * <p><strong>WHY THE IMPORTS ARE STATIC AND NOT A DIRECTORY SCAN.</strong> A glob
 * ({@code import.meta.glob}) would pick up a new locale directory without anyone
 * remembering to register it here — and then the i18n check script, which reads the
 * catalogues out of the source, would not know about it either. The two facts that have
 * to agree (the runtime's catalogue and the script's view of it) are kept in step by
 * both naming the same two files explicitly.
 */
const CATALOGUES: Record<Locale, MessageTree> = { bn, en };

/**
 * The values a translation may interpolate.
 *
 * <p>A value is a string or a number. A number is allowed so a step count or a countdown does
 * not have to be stringified at the call site.
 */
export type TranslationParams = Record<string, string | number>;

/**
 * Resolves a dotted key against a catalogue.
 *
 * <p>The key is split on {@code .} and walked one segment at a time. The tree is not a
 * uniform two levels — {@code auth.login.title} is three — so the walk has to be as deep as
 * the key says it is.
 *
 * <p>A missing namespace or a missing key inside it resolves to {@code undefined}, and the
 * caller decides what to do about that — which is why the return type is a plain
 * string-or-undefined rather than a string that silently pretends to be right.
 */
function resolve(tree: MessageTree, key: string): string | undefined {
  const segments = key.split('.');

  let current: string | MessageTree | undefined = tree;
  for (const segment of segments) {
    if (current === undefined || typeof current === 'string') {
      return undefined;
    }
    current = current[segment];
  }

  return typeof current === 'string' ? current : undefined;
}

/**
 * Substitutes {@code {placeholder}} tokens in a template.
 *
 * <p><strong>Why an unknown placeholder is left visible rather than blanked.</strong> If a
 * translation references {@code {phone}} and the caller supplies no {@code phone}, the
 * rendered string shows the literal {@code {phone}}. That is ugly, but it is a visible bug
 * that a tester or a native speaker will notice immediately. Blanking it would produce a
 * sentence that reads correctly and says nothing — the phone number simply missing from a
 * message that tells the customer a code was sent to it. A wrong number and no number are
 * both wrong, but only one of them is findable.
 */
export function interpolate(template: string, params?: TranslationParams): string {
  if (params === undefined) {
    return template;
  }

  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

/**
 * Translates a key.
 *
 * <p><strong>The fallback order.</strong> The requested locale, then the default locale
 * (Bangla), then the key itself. Falling back to the KEY rather than to English is
 * deliberate: if a string is missing everywhere, the key is a far better thing to show than
 * an English sentence, because the key identifies exactly which string is missing and the
 * i18n check script can find it.
 *
 * <p><strong>Why a missing translation is not a thrown error.</strong> A customer-facing app
 * must not white-screen because one string is absent from one locale. The missing string is
 * a defect, and the i18n check script (task 6.9) is what turns it into a failed build — not
 * a runtime crash in front of a customer.
 */
export function translate(
  locale: Locale,
  key: string,
  params?: TranslationParams,
): string {
  const resolved = resolve(CATALOGUES[locale], key);
  if (resolved !== undefined) {
    return interpolate(resolved, params);
  }

  const fallback = resolve(CATALOGUES[DEFAULT_LOCALE], key);
  if (fallback !== undefined) {
    return interpolate(fallback, params);
  }

  return key;
}

/**
 * The i18n context value.
 */
export interface I18nContextValue {
  /** The locale currently in use. */
  locale: Locale;
  /** Translates a key in the current locale. */
  t: (key: string, params?: TranslationParams) => string;
  /**
   * Writes a number the way the current locale writes numbers.
   *
   * <p><strong>WHY THIS IS ON THE CONTEXT RATHER THAN A FREE FUNCTION.</strong> The
   * digits a number is written in depend on the LOCALE, not on the call site. A
   * component that called {@code toBanglaDigits} directly would have to remember to
   * check the locale first, and every call site that forgot would show Bangla digits to
   * an English reader. Putting it here means the conversion is right by construction:
   * the same call site produces {@code ধাপ ৩ এর ৫} in Bangla and {@code Step 3 of 5} in
   * English, with no condition at the call site at all.
   */
  numeral: (value: string | number) => string;
  /** Switches the locale. */
  setLocale: (locale: Locale) => void;
  /** Every locale, in switcher order. */
  locales: readonly Locale[];
  /** The display name of each locale, in that locale. */
  localeNames: Record<Locale, string>;
}

const I18nContext = createContext<I18nContextValue | null>(null);

/**
 * Provides the translation function and the locale to the tree.
 */
export function I18nProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: ReactNode;
  initialLocale?: Locale;
}) {
  const [locale, setLocale] = useState<Locale>(initialLocale);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      t: (key, params) => translate(locale, key, params),
      numeral: (number) => (locale === 'bn' ? toBanglaDigits(number) : String(number)),
      setLocale,
      locales: LOCALES,
      localeNames: LOCALE_NAMES,
    }),
    [locale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/**
 * Reads the translation function.
 *
 * <p>Throws if used outside the provider, because a missing provider means the component
 * would silently render the raw key — which looks like a missing translation rather than a
 * missing provider, and sends the next person looking in the wrong place.
 */
export function useTranslation(): I18nContextValue {
  const value = useContext(I18nContext);
  if (value === null) {
    throw new Error('useTranslation must be used inside an <I18nProvider>');
  }
  return value;
}
