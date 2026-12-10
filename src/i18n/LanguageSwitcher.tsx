import { useTranslation } from './index';

/**
 * The language switcher.
 *
 * <p><strong>Why each option is labelled in its own language.</strong> A Bangla speaker
 * looking for the English option looks for the word "English" written in Bangla — that is
 * what every other Bangla-language site does, and a switcher labelled only in English is
 * invisible to exactly the people who most need it.
 *
 * <p><strong>Why it is a real {@code <select>}.</strong> A select is keyboard-navigable,
 * screen-reader-navigable and works on a slow Android phone with a screen reader, all without
 * a custom dropdown. A custom menu would be more code and less accessible.
 *
 * <p>The {@code lang} attribute is set per option, not just on the document. That is what
 * tells a screen reader to switch pronunciation when the user picks English.
 */
export function LanguageSwitcher() {
  const { locale, setLocale, locales, localeNames } = useTranslation();

  return (
    <label className="inline-flex shrink-0 items-center">
      <span className="sr-only">ভাষা / Language</span>
      <select
        value={locale}
        onChange={(event) => setLocale(event.target.value as typeof locale)}
        aria-label="ভাষা / Language"
        className="rounded-lg border border-ink-300 bg-white px-3 py-2 text-sm text-ink-800"
      >
        {locales.map((option) => (
          <option key={option} value={option} lang={option}>
            {localeNames[option]}
          </option>
        ))}
      </select>
    </label>
  );
}
