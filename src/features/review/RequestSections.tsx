import { useTranslation } from "@/i18n";
import type { Fact } from "./requestFacts";

/**
 * The building blocks of the request detail.
 *
 * <p><strong>WHY THE DETAIL IS CARDS AND NOT ONE LONG LIST.</strong> A request carries
 * the customer's particulars, the kind of account, the money on it, who inherits the
 * balance, the services asked for, the photographs, the risk and the decision trail.
 * That is several different kinds of thing, and a reviewer reads them in a particular
 * order — who this is, what they are asking for, what they look like, then what the
 * earlier reviewers did. Cards give each kind its own heading, so the eye can find the
 * one it is looking for without reading everything above it.
 *
 * <p><strong>AND WHY THESE ARE SHARED BY THE REVIEW QUEUE AND THE ADMINISTRATOR'S
 * CONSOLE.</strong> The requirement is that the two look the same. Two copies of a card
 * would drift within a fortnight, so the card lives here and both pages use it.
 */

/**
 * A titled section of the detail.
 *
 * @param props the props
 * @returns the element
 */
export function DetailSection({
  title,
  children,
  action,
}: {
  /** The section's heading. */
  title: string;
  /** The section's body. */
  children: React.ReactNode;
  /** Something to put at the right of the heading, such as a count. */
  action?: React.ReactNode;
}) {
  return (
    <section className="card">
      <div className="card__body">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            {title}
          </h3>
          {action}
        </div>

        <div className="mt-3">{children}</div>
      </div>
    </section>
  );
}

/**
 * The facts of a section, as a labelled grid.
 *
 * <p><strong>WHY A GRID AND NOT A LIST OF "LABEL — VALUE" LINES.</strong> A list of
 * lines makes the reviewer read a label and then hunt for the value that follows it on
 * the same line. A grid puts the labels in a column and the values in a column, so the
 * eye reads down the values and the label is beside each one.
 *
 * @param props the props
 * @returns the element
 */
export function FactGrid({ facts }: { facts: Fact[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {facts.map((fact, index) => (
        <div key={`${fact.label}-${index}`} className="min-w-0">
          <dt
            className={
              fact.isRaw
                ? "text-xs text-ink-500 italic"
                : "text-xs text-ink-500"
            }
          >
            {fact.label}
          </dt>
          <dd
            className={
              fact.isRaw
                ? "text-sm text-ink-800 break-words"
                : "text-sm font-medium text-ink-900 break-words"
            }
          >
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A section whose facts are a list of people — the nominees.
 *
 * <p><strong>WHY EACH PERSON IS THEIR OWN CARD.</strong> A nominee is a person with
 * eight named fields. Poured into one grid, four nominees become thirty-two cells and
 * the reader cannot tell whose name belongs to whose address. One card per person, with
 * the person's name as the card's heading, keeps them apart.
 *
 * @param props the props
 * @returns the element
 */
export function PersonList({ people }: { people: Fact[][] }) {
  const { t } = useTranslation();

  return (
    <ul className="flex flex-col gap-3">
      {people.map((person, index) => {
        const name =
          person.find((fact) => fact.label === t("review.fields.fullName"))
            ?.value ?? `${t("review.detail.nominee")} ${index + 1}`;

        return (
          <li
            key={index}
            className="rounded-lg border border-ink-200 bg-ink-50/40 p-4"
          >
            <p className="text-sm font-semibold text-ink-900">{name}</p>
            <div className="mt-3">
              <FactGrid facts={person} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The services the customer asked for, as a list of chips.
 *
 * <p><strong>WHY THESE ARE CHIPS AND NOT FACTS.</strong> The services are a list of
 * switches the customer turned on or off, not a set of values with one answer each.
 * A row of chips says "these five, and not those four" at a glance, which a grid of
 * key-and-value pairs cannot.
 *
 * <p><strong>AND THE CHIP IS THE SERVICE'S NAME, NOT THE BANK'S IDENTIFIER.</strong> The
 * answer records the choice under the service's machine name, and the chip says what the
 * service is called.
 *
 * @param props the props
 * @returns the element
 */
export function ServiceChips({ services }: { services: Fact[] }) {
  const { t } = useTranslation();

  if (services.length === 0) {
    return (
      <p className="text-ink-600">{t("review.detail.noServiceEnrollment")}</p>
    );
  }

  return (
    <ul className="flex flex-wrap gap-2">
      {services.map((service) => (
        <li
          key={service.label}
          className="rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-800"
        >
          {service.label}
        </li>
      ))}
    </ul>
  );
}
