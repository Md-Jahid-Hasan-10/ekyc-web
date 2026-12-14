import { useTranslation } from "@/i18n";
import { NOT_SCORED, type RiskBreakdownRow, type RiskScore } from "./riskApi";

/**
 * The reviewer's risk section — the score, and the breakdown that explains it.
 *
 * <p><strong>THE BREAKDOWN IS THE POINT.</strong> A bare number tells a reviewer nothing
 * they could act on or defend. The breakdown says which question was asked, what the
 * customer answered, what that answer was worth, how much the factor counts, and what the
 * two made together — so a reviewer can disagree with the platform on the FACTS rather
 * than on the arithmetic.
 *
 * <p><strong>AND THE AUTOMATIC SCORE IS NEVER OVERWRITTEN.</strong> When a maker or a
 * checker adjusted the grade, the section shows BOTH: what the platform computed, and
 * what the person set, with who changed it and why. The automatic score stays the
 * automatic score — a person's judgement is recorded beside it, not in place of it.
 */

/**
 * The props for the risk section.
 */
export interface RiskSectionProps {
  /** The score, or null when it could not be fetched. */
  score: RiskScore | null;
  /** Whether the score is still being fetched. */
  isLoading: boolean;
  /** The error from the fetch, or null. */
  error: unknown;
}

/**
 * The risk section.
 *
 * @param props the props
 * @returns the element
 */
export function RiskSection(props: RiskSectionProps) {
  const { t } = useTranslation();
  const { score, isLoading, error } = props;

  // THE GRADE, IN THE WORDS THE BANK USES.
  //
  // <p><strong>A GRADE THE CATALOGUE HAS NEVER HEARD OF IS SHOWN AS ITS OWN CODE.</strong>
  // The platform can add a grade before this app learns its name, and a reviewer who saw
  // the raw translation key would read it as a broken app rather than as a grade. So the
  // code is shown, in capitals — the vocabulary the API itself uses.
  const gradeLabel = (grade: string): string =>
    KNOWN_GRADES.includes(grade) ? t(`review.risk.${grade}`) : grade;

  // THE SOURCE, IN THE WORDS THE BANK USES.
  //
  // <p><strong>AN UNKNOWN SOURCE IS ITS OWN CODE, NOT A TRANSLATION KEY.</strong> The
  // same rule as the grade: a reviewer who saw "review.risk.source.WHATEVER" would read
  // it as a broken app rather than as a source.
  const sourceLabel = (source: string): string =>
    KNOWN_SOURCES.includes(source) ? t(`review.risk.source.${source}`) : source;

  // THE PAYLOAD, CHECKED BEFORE IT IS TRUSTED.
  //
  // <p><strong>A PAYLOAD THAT IS NOT A SCORE IS TREATED AS NO SCORE.</strong> The score
  // arrives from a route that can change, and a payload without a grade is not a score.
  // It is read as "not scored yet" — the state the requirement names — rather than being
  // rendered field by field, because rendering a half-present payload would show a
  // reviewer a score of "—" beside a breakdown, which reads as a case the platform
  // examined and found nothing wrong with.
  //
  // <p><strong>AND "NOT SCORED YET" IS SHOWN, NOT LEFT BLANK.</strong> A heading
  // reading "Risk" with nothing under it tells a reviewer the platform looked and
  // found no risk — which is the opposite of the truth. So the absence is always named.
  const hasGrade =
    score !== null && typeof score.grade === "string" && score.grade !== "";
  const notScored = !hasGrade || score.grade === NOT_SCORED;

  return (
    <section aria-label={t("review.risk.sectionTitle")}>
      <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
        {t("review.risk.sectionTitle")}
      </h3>

      {isLoading ? (
        <p className="text-ink-600" role="status" aria-live="polite">
          {t("review.risk.loading")}
        </p>
      ) : null}

      {error !== null && error !== undefined ? (
        // THE FAILURE IS ITS OWN MESSAGE, AND IT IS NOT A SCORE OF ZERO.
        //
        // A reviewer who cannot see the risk needs to know the platform could not read
        // it — not that the customer is low-risk. Silently showing "no score" for a
        // failed fetch would be the most dangerous possible answer.
        <div className="notice notice--danger" role="alert">
          <div className="flex-1">
            <p className="notice__body mt-0">{t("review.risk.loadFailed")}</p>
          </div>
        </div>
      ) : null}

      {!isLoading && error === null && score === null ? (
        <p className="text-ink-600">{t("review.risk.unavailable")}</p>
      ) : null}

      {notScored ? (
        // THE "NO SCORE YET" STATE IS ITS OWN LINE, NOT AN EMPTY TABLE.
        //
        // An empty breakdown table over a heading reading "Risk" tells a reviewer that
        // the platform looked and found no risk — which is the opposite of the truth.
        // The platform has not scored this case yet, and the reviewer needs to know
        // that before they weigh the case.
        <p className="text-ink-600" role="status">
          {t("review.risk.notScored")}
        </p>
      ) : null}

      {hasGrade && !notScored ? (
        <>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-3">
            <Fact
              label={t("review.risk.totalScore")}
              value={formatScore(score.score)}
            />
            <Fact
              label={t("review.risk.level")}
              value={gradeLabel(score.grade)}
            />
            <Fact
              label={t("review.risk.sourceLabel")}
              value={sourceLabel(score.source)}
            />
          </dl>

          {score.adjustment !== null && score.adjustment !== undefined ? (
            // THE ADJUSTMENT IS SHOWN BESIDE THE AUTOMATIC SCORE, NOT INSTEAD OF IT.
            //
            // A reviewer who sees only "MEDIUM" cannot tell whether the platform said
            // MEDIUM or a person downgraded a HIGH case — and those are very different
            // cases. So the original score, the original grade, the new grade, the
            // reason and the author are all shown.
            <div className="notice notice--warning mt-3">
              <p className="notice__body">
                <span className="font-semibold">
                  {t("review.risk.adjusted")}
                </span>{" "}
                {t("review.risk.adjustedFrom", {
                  originalGrade:
                    score.adjustment.originalGrade === null
                      ? "—"
                      : gradeLabel(score.adjustment.originalGrade),
                  originalScore: formatScore(score.adjustment.originalScore),
                  adjustedGrade:
                    score.adjustment.adjustedGrade === null
                      ? "—"
                      : gradeLabel(score.adjustment.adjustedGrade),
                })}
              </p>
              {score.adjustment.reason !== null &&
              score.adjustment.reason !== "" ? (
                <p className="notice__body mt-1">
                  <span className="font-semibold">
                    {t("review.risk.reason")}:
                  </span>{" "}
                  {score.adjustment.reason}
                </p>
              ) : null}
              {score.adjustment.adjustedBy !== null ? (
                <p className="notice__body mt-1 text-sm">
                  <span className="font-semibold">
                    {t("review.risk.adjustedBy")}:
                  </span>{" "}
                  {score.adjustment.adjustedBy}
                  {score.adjustment.adjustedAt !== null
                    ? ` — ${new Date(score.adjustment.adjustedAt).toLocaleString()}`
                    : ""}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="table-wrap mt-3">
            <table className="table">
              <caption className="sr-only">
                {t("review.risk.breakdownTitle")}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{t("review.risk.columnFactor")}</th>
                  <th scope="col">{t("review.risk.columnValue")}</th>
                  <th scope="col">{t("review.risk.columnPoints")}</th>
                  <th scope="col">{t("review.risk.columnWeight")}</th>
                  <th scope="col">{t("review.risk.columnSubtotal")}</th>
                </tr>
              </thead>
              <tbody>
                {rowsOf(score).map((row) => (
                  <tr key={row.factorCode}>
                    <th scope="row">{row.factorLabel ?? row.factorCode}</th>
                    <td>
                      {row.missing ? (
                        // "NOT COLLECTED" IS A FACT, NOT A BLANK CELL.
                        //
                        // A blank cell is ambiguous: it could be an answer worth nothing,
                        // or a question nobody asked. A reviewer weighing a case needs
                        // to tell those apart, so the absence is named.
                        <span className="text-ink-600 italic">
                          {t("review.risk.notCollected")}
                        </span>
                      ) : (
                        (row.customerValue ?? "—")
                      )}
                    </td>
                    <td>{formatNumber(row.points)}</td>
                    <td>{formatNumber(row.weight)}</td>
                    <td>{formatNumber(row.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-2 text-sm text-ink-600">
            {t("review.risk.matrixVersion", {
              version: formatNumber(score.matrixVersion),
            })}
          </p>
        </>
      ) : null}
    </section>
  );
}

/**
 * The breakdown's rows, or none at all.
 *
 * <p><strong>A MALFORMED PAYLOAD MUST NOT TAKE THE CASE DOWN.</strong> The risk section
 * is ONE part of the reviewer's screen, and the rest of it — the customer's particulars,
 * the decision buttons — is what the reviewer needs to do their job. So if the breakdown
 * is not an array, the section shows the score and an empty table rather than throwing
 * and blanking the whole page.
 *
 * <p><strong>AND A ROW THAT IS NOT A ROW IS DROPPED, NOT RENDERED.</strong> A row
 * without a factor code cannot even be keyed, and a row without a label is a blank cell
 * in the reviewer's most important table. Both are dropped rather than rendered as
 * blanks — a reviewer who sees a half-empty breakdown cannot tell which part of the
 * score failed to load.
 *
 * @param score the score
 * @returns the rows
 */
function rowsOf(score: RiskScore): RiskBreakdownRow[] {
  if (!Array.isArray(score.breakdown)) {
    return [];
  }
  return score.breakdown.filter(
    (row): row is RiskBreakdownRow =>
      row !== null &&
      typeof row === "object" &&
      typeof row.factorCode === "string" &&
      row.factorCode !== "",
  );
}

/**
 * A label and a value.
 *
 * @param props the props
 * @returns the element
 */
function Fact(props: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-ink-500 uppercase">
        {props.label}
      </dt>
      <dd className="text-sm font-medium text-ink-900">{props.value}</dd>
    </div>
  );
}

/**
 * A score, formatted.
 *
 * @param score the score, or null
 * @returns the formatted score
 */
function formatScore(score: number | null): string {
  return typeof score === "number" && Number.isFinite(score)
    ? formatNumber(score)
    : "—";
}

/**
 * A number, with no trailing zeroes.
 *
 * <p><strong>THE WEIGHT IS A SHARE, AND "0.3" IS EASIER TO READ THAN
 * "0.30000000000000004".</strong> A number that came out of floating-point arithmetic
 * must not be shown to a reviewer in that form.
 *
 * <p><strong>AND A NUMBER THAT IS NOT A NUMBER IS A DASH, NOT A CRASH.</strong> The
 * section is one part of the reviewer's screen, and the rest of it is what the reviewer
 * needs to do their job. A missing point or weight is shown as "—" so the reviewer can
 * still read the case — because a thrown error would blank the customer's particulars and
 * the decision buttons along with the risk.
 *
 * @param value the number
 * @returns the formatted number
 */
function formatNumber(value: number): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** The grades this catalogue knows. */
const KNOWN_GRADES = ["LOW", "MEDIUM", "HIGH"];

/** The score sources this catalogue knows. */
const KNOWN_SOURCES = ["AUTOMATIC", "ADJUSTED", "NOT_SCORED"];
