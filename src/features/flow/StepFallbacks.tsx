import { useTranslation } from '@/i18n';

import type { StepComponentProps } from './stepRegistry';

/**
 * The fallbacks for steps the client cannot render properly.
 *
 * <p><strong>WHY THEY ARE IN THEIR OWN FILE.</strong> The react-refresh rule needs a
 * module to export components OR plain values, not both. The registry holds the plain
 * values — the map, the type, the lookup — and this file holds the components. Splitting
 * them keeps the fast-refresh boundary intact without turning the rule off.
 *
 * <p><strong>WHY A FALLBACK EXISTS AT ALL.</strong> The server's step list is the
 * authority, and the server may name a step this client has never heard of — a tenant
 * can enable a step the client does not implement, and a newer server can grow one. The
 * customer must see something NAMED rather than a blank screen, or the bank cannot tell
 * which step the customer got stuck on.
 */

/**
 * The fallback for a step type the client has never heard of.
 *
 * <p><strong>WHY THE STEP IS NAMED.</strong> A customer who is told "this step is not
 * available" has no idea which step failed. Naming it tells the customer where they are,
 * and tells the bank which step to look at.
 */
export function UnknownStep({ stepType, index, total }: StepComponentProps) {
  const { t, numeral } = useTranslation();

  // The step type is rendered as a plain string rather than through the translation
  // catalogue. It is a server-side identifier — a bank's own step type, which this
  // client has never seen and therefore has no translation for. The catalogue holds
  // translations for the steps this client knows; a step it does not know cannot have
  // one, and showing the raw type is more useful than showing a key.
  return (
    <section className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <p className="text-xs font-semibold tracking-wide text-ink-500">
        {t('common.stepOf', {
          current: numeral(index + 1),
          total: numeral(total),
        })}
      </p>
      <h2 className="text-xl font-bold text-ink-900">{stepType}</h2>
      <p className="text-ink-700">{t('flow.stepUnknown')}</p>
    </section>
  );
}
