/**
 * The shared types and constants of the message catalogues.
 *
 * <p><strong>Why these live apart from the catalogues themselves.</strong> Each locale's
 * catalogue is its own directory — {@code locales/bn/} and {@code locales/en/} — and each
 * one needs this type to annotate its export. If the type lived in one of them, the other
 * would have to import from its sibling, which makes the sibling a dependency of the
 * catalogue rather than of the module that assembles them.
 *
 * <p><strong>Why the catalogue is a recursive tree and not a flat map of dotted keys.</strong>
 * A flat map would make the missing-key check trivial, but it makes the translator's view
 * unreadable. One level of nesting — {@code auth.login.title} — keeps the catalogues
 * readable while still grouping related strings. The tree is genuinely recursive and the
 * depth is not uniform: most namespaces are one level deep ({@code app.title}), but the auth
 * and flow namespaces nest further ({@code auth.login.title}, {@code flow.otp.description}).
 * A two-level type would force those to be flattened into {@code auth.loginTitle}, which
 * reads worse in the catalogue and makes the grouping harder to see.
 *
 * <p>Keys are addressed as dotted paths — {@code auth.login.title} — and the translation
 * function resolves them by walking the tree one segment at a time.
 */

/**
 * A message catalogue.
 *
 * <p>Most namespaces are one level deep, but the tree is recursive and the depth is not
 * uniform, so a group is a nested tree rather than a fixed shape.
 */
export type MessageTree = {
  [key: string]: string | MessageTree;
};

/** The locale codes this app ships. */
export type Locale = 'bn' | 'en';

/**
 * The locale the app starts in. English.
 *
 * <p><strong>WHY ENGLISH AND NOT BANGLA.</strong> The customers this app serves read
 * Bangla, and the Bangla catalogue is complete — but the app opens in English because
 * English is the language the BANK's own people read it in, and the first screen a user
 * sees is the screen that teaches them what the app is. A staff member signing in, or a
 * customer handed the bank's link by a branch officer, lands on a header they can read
 * without a translation. Bangla is one tap away in the switcher, and it stays there.
 */
export const DEFAULT_LOCALE: Locale = 'en';

/** Every locale this app ships, in the order the switcher shows them. */
export const LOCALES: readonly Locale[] = ['bn', 'en'] as const;

/**
 * The human-readable name of each locale, written in that locale.
 *
 * <p>A language switcher that says "English" to an English speaker and "ইংরেজি" to a Bangla
 * speaker is the standard pattern, and it is the one customers expect — a Bangla speaker
 * looking for the English option looks for the Bangla word.
 */
export const LOCALE_NAMES: Record<Locale, string> = {
  bn: 'বাংলা',
  en: 'English',
};
