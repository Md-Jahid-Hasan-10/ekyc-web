import { useTranslation } from "@/i18n";
import type { ReviewRecord } from "./reviewApi";
import { CaseImages } from "./CaseImages";
import { RiskSection } from "./RiskSection";
import type { RiskScore } from "./riskApi";
import {
  DetailSection,
  FactGrid,
  PersonList,
  ServiceChips,
} from "./RequestSections";
import {
  labelForField,
  readFacts,
  readNominees,
  readQuestionnaire,
  type Fact,
} from "./requestFacts";

/**
 * The request's detail — everything about it except the decision.
 *
 * <p><strong>WHY THE DETAIL IS ITS OWN COMPONENT AND NOT PART OF THE CASE.</strong> The
 * review queue shows it to a maker and a checker, who may decide; the administrator's
 * console shows it read-only. The two are the same detail with the same cards and the
 * same photographs, and the only difference is the decision controls at the end. So the
 * detail lives here and is rendered by both.
 *
 * <p><strong>AND WHY NOTHING HERE DECIDES ANYTHING.</strong> There is no decision
 * function in this file. The component reads a record and shows it. What the reader is
 * allowed to do with it is decided by the page that renders this, and by the server.
 */

/**
 * The props.
 */
export interface RequestDetailBodyProps {
  /** The record being looked at. */
  record: ReviewRecord;
  /** The case's risk score, or null when it could not be fetched. */
  riskScore?: RiskScore | null;
  /** Whether the risk score is still being fetched. */
  riskIsLoading?: boolean;
  /** The error from the risk fetch, or null. */
  riskError?: unknown;
}

/**
 * The request's detail.
 *
 * @param props the props
 * @returns the element
 */
export function RequestDetailBody({
  record,
  riskScore = null,
  riskIsLoading = false,
  riskError = null,
}: RequestDetailBodyProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-4">
      {/*
        THE CUSTOMER'S RECORD — WHO THIS CASE IS ABOUT.

        <p><strong>IT IS FIRST BECAUSE EVERYTHING ELSE IS ABOUT THIS PERSON.</strong> The
        risk, the account and the photographs are all facts about the customer whose
        particulars are in this block, and a reviewer reads them together.
      */}
      <DetailSection title={t("review.detail.customer")}>
        <FactGrid
          facts={[
            fact(
              t("review.detail.customerReference"),
              record.customerReference,
            ),
            fact(
              t("review.detail.status"),
              t(`review.status.${record.status}`),
            ),
            fact(t("review.detail.branch"), branchLabel(record)),
            fact(t("review.detail.branchDistrict"), record.branchDistrict ?? "—"),
            fact(t("review.detail.branchThana"), record.branchThana ?? "—"),
            fact(t("review.detail.phone"), record.phoneMasked ?? "—"),
            fact(t("review.detail.email"), record.customerEmailMasked ?? "—"),
            fact(t("review.detail.submitted"), record.submittedAt ?? "—"),
            fact(
              t("review.detail.verdict"),
              record.verdict ?? t("review.detail.undecided"),
            ),
          ]}
        />
      </DetailSection>

      {/*
        THE RISK, WITH ITS BREAKDOWN.

        <p><strong>IT SITS WITH THE CUSTOMER'S FACTS, BECAUSE IT IS ABOUT THE
        CUSTOMER.</strong> A reviewer reads the score and its breakdown together with the
        particulars they explain — the income band is the arithmetic behind the income
        row, and the profession is the arithmetic behind the profession row. Putting the
        risk after the facts would make the reviewer hold two screens in their head at
        once.
      */}
      <RiskSection
        score={riskScore}
        isLoading={riskIsLoading}
        error={riskError}
      />

      {/*
        THE CUSTOMER'S OWN PARTICULARS.
        <p><strong>THE SECTION IS SHOWN ONLY WHEN THERE ARE ANSWERS.</strong> A tenant
        administrator chooses which steps their customers are asked for, so a bank that
        does not ask for this step produces cases with nothing in it. A heading reading
        "Customer's information" over "No customer information was recorded" tells the
        reviewer that something is MISSING — and nothing is missing. So a section with no
        data in it is not rendered at all.
      */}
      {hasFacts(record.customerInformation) ? (
        <DetailSection title={t("review.detail.customerInformation")}>
          <FactGrid facts={readFacts(record.customerInformation, t)} />
        </DetailSection>
      ) : null}

      {/*
        THE KIND OF ACCOUNT, AND THE MONEY ON IT.
      */}
      {hasFacts(record.accountType) ? (
        <DetailSection title={t("review.detail.accountType")}>
          <FactGrid facts={readFacts(record.accountType, t)} />
        </DetailSection>
      ) : null}

      {hasFacts(record.accountInformation) ? (
        <DetailSection title={t("review.detail.accountInformation")}>
          <FactGrid facts={readFacts(record.accountInformation, t)} />
        </DetailSection>
      ) : null}

      {/*
        THE NOMINEES — ONE CARD PER PERSON.

        <p><strong>AND WHY EACH PERSON IS THEIR OWN CARD.</strong> A nominee has eight
        named fields. Poured into one grid, four nominees become thirty-two cells and
        the reader cannot tell whose address belongs to whose name.
      */}
      {hasFacts(record.nomineeInformation) ? (
        <DetailSection title={t("review.detail.nomineeInformation")}>
          <NomineeFacts json={record.nomineeInformation} />
        </DetailSection>
      ) : null}

      {/*
        THE SERVICES THE CUSTOMER ASKED FOR.
      */}
      {hasFacts(record.serviceEnrollment) ? (
        <DetailSection title={t("review.detail.serviceEnrollment")}>
          <ServiceFacts json={record.serviceEnrollment} />
        </DetailSection>
      ) : null}

      {/*
        THE IDENTITY CARD'S RESULT, AND WHETHER THE CARD WAS READ AT ALL.

        <p><strong>WHY THE STATUS IS SHOWN AND NOT LEFT TO BE INFERRED.</strong> A
        reviewer looking at a case with a bypassed card check needs to know that the
        identity check was BYPASSED — that is a materially different case from one where
        the card was read and came back clean. A payload with no fields looks the same
        either way, so the status is carried explicitly and shown as its own fact.
      */}
      {hasFacts(record.nidResult) ? (
        <DetailSection title={t("review.detail.nidResult")}>
          <FactGrid
            facts={[
              fact(
                t("review.detail.nidStatus"),
                nidStatus(record.nidResult, t),
              ),
              ...readFacts(record.nidResult, t).filter(
                (item) => item.label !== t("review.fields.bypassed"),
              ),
            ]}
          />
        </DetailSection>
      ) : null}

      {/*
        THE PHOTOGRAPHS THEMSELVES.
      */}
      <DetailSection title={t("review.detail.photographs")}>
        <CaseImages
          recordId={record.sessionId}
          nidResult={record.nidResult}
          faceResult={record.faceResult}
        />
      </DetailSection>

      {/*
        THE SELFIE'S RESULT, AND WHETHER THE FACE CHECK RAN AT ALL.

        <p><strong>AND WHY THIS IS A SEPARATE SECTION FROM THE CARD'S.</strong> A
        reviewer deciding whether the person is who they say they are needs to know two
        different things: whether the identity card was read, and whether the face was
        compared with it. One section that carried both would answer only one of them.
      */}
      {hasFacts(record.faceResult) ? (
        <DetailSection title={t("review.detail.faceResult")}>
          <FactGrid
            facts={[
              fact(
                t("review.detail.faceStatus"),
                faceStatus(record.faceResult, t),
              ),
            ]}
          />
        </DetailSection>
      ) : null}

      {/*
        THE STEPS THE CUSTOMER COMPLETED.
      */}
      <DetailSection title={t("review.detail.completedSteps")}>
        {record.completedSteps.length === 0 ? (
          <p className="text-ink-600">{t("review.detail.noSteps")}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {record.completedSteps.map((step) => (
              <li key={step}>{stepName(step, t)}</li>
            ))}
          </ul>
        )}

        {record.failedAtStep !== null ? (
          <p className="mt-2 text-sm text-warning-800">
            {t("review.detail.failedAt", {
              step: t(`flow.steps.${record.failedAtStep}`),
            })}
          </p>
        ) : null}
      </DetailSection>

      {/*
        THE QUESTIONNAIRE ANSWERS AND THE IDENTITY CARD RESULT.

        <p><strong>WHY A REVIEWER SEES THE CUSTOMER'S OWN ANSWERS.</strong> A maker who
        cannot see why the customer opened the account cannot judge the case.

        <p><strong>AND WHY THE SECTION IS SHOWN ONLY WHEN THERE ARE ANSWERS.</strong> The
        platform has RETIRED the questionnaire — it no longer asks it, so a new
        application has no questionnaire answers at all. A heading reading "Questionnaire
        answers" followed by "No questionnaire answers were recorded" tells a reviewer
        that something is missing, when in fact nothing was asked: it is a false alarm on
        every case the bank opens from now on. So the section is HIDDEN when there are no
        answers.
      */}
      {record.questionnaireAnswers !== null &&
      record.questionnaireAnswers.trim() !== "" ? (
        <DetailSection title={t("review.detail.questionnaire")}>
          <FactGrid facts={readQuestionnaire(record.questionnaireAnswers, t)} />
        </DetailSection>
      ) : null}

      {/*
        WHO ACTED ON THE CASE.
      */}
      <DetailSection title={t("review.detail.reviewers")}>
        {record.decision === null || record.decision.reviewers.length === 0 ? (
          <p className="text-ink-600">{t("review.detail.noReviewers")}</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">{t("review.detail.role")}</th>
                  <th scope="col">{t("review.detail.action")}</th>
                  <th scope="col">{t("review.detail.reviewer")}</th>
                  <th scope="col">{t("review.detail.reasonCode")}</th>
                  <th scope="col">{t("review.detail.decidedAt")}</th>
                </tr>
              </thead>
              <tbody>
                {record.decision.reviewers.map((reviewer, index) => (
                  <tr key={`${reviewer.userId ?? "unknown"}-${index}`}>
                    <td>{reviewer.role ?? "—"}</td>
                    <td>{reviewer.action ?? "—"}</td>
                    <td>{reviewer.userId ?? "—"}</td>
                    <td>{reviewer.reasonCode ?? "—"}</td>
                    <td>{reviewer.decidedAt ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DetailSection>

      {/*
        THE TRAIL. What happened to the request, in order.
      */}
      <DetailSection title={t("review.detail.trail")}>
        {record.trail.length === 0 ? (
          <p className="text-ink-600">{t("review.detail.emptyTrail")}</p>
        ) : (
          <ol className="flex flex-col gap-1 text-sm text-ink-700">
            {record.trail.map((event) => (
              <li key={event.eventId}>
                <span className="font-mono text-xs text-ink-500">
                  #{event.sequenceNumber}
                </span>{" "}
                {event.eventType}
                {event.action === null ? "" : ` — ${event.action}`}
                {event.actorId === null ? "" : ` · ${event.actorId}`}
                {event.occurredAt === null ? "" : ` · ${event.occurredAt}`}
              </li>
            ))}
          </ol>
        )}
      </DetailSection>
    </div>
  );
}

/**
 * The nominees, or a line saying there are none.
 *
 * @param props the props
 * @returns the element
 */
function NomineeFacts({ json }: { json: string }) {
  const { t } = useTranslation();

  const people = readNominees(json, t);

  if (people === null || people.length === 0) {
    return (
      <p className="text-ink-600">{t("review.detail.noNomineeInformation")}</p>
    );
  }

  return <PersonList people={people} />;
}

/**
 * The services, or a line saying there are none.
 *
 * @param props the props
 * @returns the element
 */
function ServiceFacts({ json }: { json: string }) {
  const { t } = useTranslation();

  const services = readServices(json, t);

  if (services === null) {
    return (
      <p className="text-ink-600">{t("review.detail.noServiceEnrollment")}</p>
    );
  }

  return <ServiceChips services={services} />;
}

/**
 * The service choices, read out of the answer.
 *
 * <p><strong>WHY THE SERVICES ARE READ OUT OF THE ANSWER AND NOT OUT OF THE
 * CONFIGURATION.</strong> The bank's configuration lists the services it offers; the
 * answer records the ones the customer actually chose. A reviewer needs the second — a
 * customer who declined every service is a different case from one who asked for all of
 * them.
 *
 * <p><strong>AND EACH SERVICE IS NAMED, NOT SHOWN AS THE BANK'S OWN IDENTIFIER.</strong>
 * The answer records the choice under the service's machine name —
 * {@code internetBanking}, {@code eStatement} — and those names are what the bank's
 * configuration calls its products. A reviewer reads products, so the platform's known
 * services are shown by name, and one the platform has not heard of is shown by its own
 * name rather than dropped.
 *
 * @param json the service answer, as the API carried it
 * @param t the translation function
 * @returns the services the customer chose, or null when the answer is not a service list
 */
function readServices(
  json: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): Fact[] | null {
  let parsed: unknown;

  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }

  if (parsed === null || typeof parsed !== "object") {
    return null;
  }

  const record = parsed as Record<string, unknown>;

  // THE ANSWER'S OWN SHAPE: the chosen services, keyed by name.
  const services = record["services"];
  if (
    services !== null &&
    services !== undefined &&
    typeof services !== "object"
  ) {
    return null;
  }

  // The answer holds the chosen services under their own names — the step's fields are
  // the service names, and each one carries the choice.
  const chosen: Fact[] = [];

  for (const [name, value] of Object.entries(record)) {
    if (value === true) {
      const { label, isRaw } = labelForField(name, t);
      chosen.push({ label, value: t("review.detail.chosen"), isRaw });
    }
  }

  if (chosen.length === 0 && services === undefined) {
    // NOT THE SERVICE SHAPE — the terms alone, or a plain object.
    return null;
  }

  // The terms are a fact of their own and are shown as one.
  if (record["termsAccepted"] === true) {
    const { label } = labelForField("termsAccepted", t);
    chosen.push({ label, value: t("review.detail.chosen"), isRaw: false });
  }

  return chosen;
}

/**
 * The branch, as a reviewer should read it.
 *
 * <p><strong>WHY THE NAME IS SHOWN AND NOT ONLY THE CODE.</strong> A code like
 * {@code BRANCH-004} identifies a branch to the bank's own systems and tells a reviewer
 * nothing. The name is what the reviewer recognises — and it is the name the customer
 * saw on their own screen, so a reviewer and the customer are looking at the same
 * branch.
 *
 * <p><strong>AND THE CODE IS KEPT ALONGSIDE THE NAME.</strong> The code is the bank's
 * own identifier, and a reviewer looking for the branch in the bank's systems needs it.
 * So both are shown, and the code follows the name.
 *
 * @param record the record being looked at
 * @returns the branch, as it should be read
 */
function branchLabel(record: ReviewRecord): string {
  if (record.branchCode === null) {
    return "—";
  }
  if (record.branchName === null || record.branchName.trim() === "") {
    return record.branchCode;
  }
  return `${record.branchName} (${record.branchCode})`;
}

/**
 * One fact, ready to be shown.
 *
 * @param label the label
 * @param value the value
 * @returns the fact
 */
function fact(label: string, value: string): Fact {
  return { label, value, isRaw: false };
}

/**
 * Whether a fact holds anything a reviewer could read.
 *
 * <p><strong>AND IT IS A TYPE GUARD, SO THE READER DOES NOT CHECK AGAIN.</strong> The
 * sections below ask "is there anything in this field?" and then hand the field to a
 * reader that wants a string. Answering both with one function is what makes the guard
 * and the read agree — a guard that said yes and a reader that said no would be two
 * truths about the same field.
 *
 * @param json the fact, as the API carried it
 * @returns true when the fact holds at least one readable entry
 */
function hasFacts(json: string | null | undefined): json is string {
  if (json === null || json === undefined || json.trim() === "") {
    return false;
  }
  return true;
}

/**
 * Whether the identity card was read.
 *
 * @param json the card result, as the API carried it
 * @param t the translation function
 * @returns the status to show
 */
function nidStatus(
  json: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  let parsed: unknown;

  try {
    parsed = JSON.parse(json);
  } catch {
    return t("review.detail.nidStatusUnknown");
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return t("review.detail.nidStatusUnknown");
  }

  const record = parsed as Record<string, unknown>;

  if (record["bypassed"] === true) {
    return t("review.detail.nidStatusBypassed");
  }

  if (record["checked"] === true) {
    return t("review.detail.nidStatusVerified");
  }

  return t("review.detail.nidStatusUnknown");
}

/**
 * Whether the face matched the card.
 *
 * @param json the face result, as the API carried it
 * @param t the translation function
 * @returns the status to show
 */
function faceStatus(
  json: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  let parsed: unknown;

  try {
    parsed = JSON.parse(json);
  } catch {
    return t("review.detail.faceStatusUnknown");
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return t("review.detail.faceStatusUnknown");
  }

  const record = parsed as Record<string, unknown>;

  if (record["bypassed"] === true) {
    return t("review.detail.faceStatusBypassed");
  }

  if (record["matched"] === true) {
    return t("review.detail.faceStatusMatched");
  }

  if (record["matched"] === false) {
    return t("review.detail.faceStatusNotMatched");
  }

  return t("review.detail.faceStatusUnknown");
}

/**
 * The name of a step.
 *
 * @param step the step's code
 * @param t the translation function
 * @returns the name to show
 */
function stepName(
  step: string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const translated = t(`flow.steps.${step}`);
  // The translation function falls back to the KEY itself when there is no translation,
  // so a translated name never starts with the namespace it was looked up in.
  if (translated === `flow.steps.${step}`) {
    return step;
  }
  return translated;
}
