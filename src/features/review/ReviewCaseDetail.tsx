import { useState } from 'react';
import { useTranslation } from '@/i18n';
import type { ReviewRecord } from './reviewApi';
import { CaseImages } from './CaseImages';
import { RiskSection } from './RiskSection';
import type { RiskScore } from './riskApi';

/**
 * The case detail view and the decision flow.
 *
 * <p><strong>THE REJECTION IS CONFIRMED, THE APPROVAL IS NOT.</strong> A rejection is
 * consequential and irreversible for the customer — they are told, and the case is closed.
 * An accidental click on "Reject" is a customer impact. An accidental click on "Approve"
 * is a wrong decision that the four-eyes rule exists to catch: the maker's approval only
 * moves the case to the checker's queue, and a second person still has to look at it. So
 * the confirmation sits on the consequential one and not on the recoverable one.
 *
 * <p><strong>AND THE REASON IS A REASON CODE, NOT FREE TEXT.</strong> The reject reason
 * the reviewer picks feeds customer-facing output, so a free-text reason could put an
 * internal opinion into a customer's notification. The code maps to a sanitised message
 * the platform controls. There is a comment box, and it is explicitly the reviewer's own
 * words for the CASE FILE — the server does not put it in front of the customer.
 */

/**
 * The props for the case detail.
 */
export interface ReviewCaseDetailProps {
  /** The record being looked at. */
  record: ReviewRecord;
  /** The reason codes the platform knows. */
  reasonCodes: string[];
  /** Called when the reviewer approves. */
  onApprove: (comment: string) => void;
  /** Called when the reviewer rejects. */
  onReject: (reasonCode: string, comment: string) => void;
  /** Whether a decision is in flight. */
  isSubmitting: boolean;
  /** The outcome of the last decision, or null. */
  notice: ReviewNotice | null;
  /** The error from the last decision, or null. */
  error: unknown;
  /**
   * The case's risk score, or null when it could not be fetched.
   *
   * <p><strong>OPTIONAL, AND DEFAULTED TO NOTHING.</strong> The risk is a separate
   * concern from the decision flow, so a test that is about the decision does not have
   * to know anything about it.
   */
  riskScore?: RiskScore | null;
  /** Whether the risk score is still being fetched. */
  riskIsLoading?: boolean;
  /** The error from the risk fetch, or null. */
  riskError?: unknown;
  /**
   * WHETHER THE READER MAY DECIDE.
   *
   * <p><strong>DEFAULTED TO TRUE, AND THE DEFAULT IS THE REVIEWER'S CASE.</strong> The
   * component's home is the reviewer's queue, where the reader is a maker or a checker
   * and the decision controls belong. So the default is "yes, they may decide", and the
   * caller that knows better says so.
   *
   * <p><strong>WHY THE CLIENT CHECKS AT ALL WHEN THE SERVER REFUSES ANYWAY.</strong> The
   * server refuses a decision from an administrator with a 403 — that is the enforcement,
   * and it is not in doubt. But a page that offers a button the platform has already
   * decided against is offering an action the reader does not have, and it would make
   * them discover the refusal by clicking. This is the convenience in front of the
   * enforcement, and it is deliberately second.
   */
  canDecide?: boolean;
}

/**
 * What the page says after a decision.
 */
export interface ReviewNotice {
  /** Whether the decision was recorded. */
  ok: boolean;
  /** The headline. */
  headline: string;
  /** The detail. */
  detail: string;
}

/**
 * The case detail.
 *
 * @param props the props
 * @returns the element
 */
export function ReviewCaseDetail(props: ReviewCaseDetailProps) {
  const { t } = useTranslation();
  const {
    record,
    reasonCodes,
    onApprove,
    onReject,
    isSubmitting,
    notice,
    error,
    riskScore = null,
    riskIsLoading = false,
    riskError = null,
    canDecide = true,
  } = props;

  const [reasonCode, setReasonCode] = useState('');
  const [comment, setComment] = useState('');

  /**
   * Confirms and sends a rejection.
   */
  function reject(): void {
    if (reasonCode === '') {
      return;
    }

    // THE CONFIRMATION. A rejection closes the customer's case, and it cannot be
    // un-sent by clicking "approve" afterwards. So the browser asks first.
    const confirmed = window.confirm(
      t('review.detail.confirmReject', { code: reasonCode }),
    );
    if (!confirmed) {
      return;
    }

    onReject(reasonCode, comment);
  }

  return (
    <section
      className="flex flex-col gap-4 rounded-xl border border-ink-200 bg-white p-4"
      aria-label={t('review.detail.title')}
    >
      <h2 className="card__title">{t('review.detail.title')}</h2>

      <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
        {t('review.detail.customer')}
      </h3>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        <Fact label={t('review.detail.customerReference')} value={record.customerReference} />
        <Fact label={t('review.detail.status')} value={t(`review.status.${record.status}`)} />
        <Fact label={t('review.detail.branch')} value={record.branchCode ?? '—'} />
        <Fact label={t('review.detail.phone')} value={record.phoneMasked ?? '—'} />
        <Fact
          label={t('review.detail.email')}
          value={record.customerEmailMasked ?? '—'}
        />
        <Fact label={t('review.detail.submitted')} value={record.submittedAt ?? '—'} />
        <Fact
          label={t('review.detail.verdict')}
          value={record.verdict ?? t('review.detail.undecided')}
        />
      </dl>

      {/*
        THE RISK, WITH ITS BREAKDOWN.

        <p><strong>IT SITS WITH THE CUSTOMER'S FACTS, BECAUSE IT IS ABOUT THE CUSTOMER.</strong>
        A reviewer reads the score and its breakdown together with the particulars they
        explain — the income band is the arithmetic behind the income row, and the
        profession is the arithmetic behind the profession row. Putting the risk after
        the facts would make the reviewer hold two screens in their head at once.

        <p><strong>AND THE GRADE IS NOT ALSO IN THE SUMMARY ABOVE.</strong> It used to be,
        and it was a duplicate: two places showing the same word, which is two places to
        go out of date. The section is the one place the risk appears, and it carries
        the score with it.
      */}
      <RiskSection score={riskScore} isLoading={riskIsLoading} error={riskError} />

      <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
        {t('review.detail.completedSteps')}
      </h3>
      {record.completedSteps.length === 0 ? (
        <p className="text-ink-600">{t('review.detail.noSteps')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {record.completedSteps.map((step) => (
            <li key={step}>{stepName(step, t)}</li>
          ))}
        </ul>
      )}

      {record.failedAtStep !== null ? (
        <p className="text-sm text-warning-800">
          {t('review.detail.failedAt', { step: t(`flow.steps.${record.failedAtStep}`) })}
        </p>
      ) : null}

      {/*
        THE QUESTIONNAIRE ANSWERS AND THE IDENTITY CARD RESULT.

        <p><strong>WHY A REVIEWER SEES THE CUSTOMER'S OWN ANSWERS.</strong> A maker who
        cannot see why the customer opened the account cannot judge the case, and a maker
        who cannot see what the card check returned cannot weigh the identity risk. These
        are the customer's own facts and the platform's observation of the card — not the
        platform's internal tuning and not a reviewer's opinion, so they do not fall
        under the omission policy the rest of this namespace follows.

        <p><strong>WHY THEY ARE SHOWN AS PARSED ENTRIES AND NOT AS RAW JSON.</strong> The
        API carries them as JSON strings, because a column's value is what a database
        holds. A reviewer is not a JSON reader, and a page of escaped braces is not a fact
        a person can act on. So the entries are unpacked and shown as a list.

        <p><strong>AND WHY A MALFORMED VALUE IS SHOWN AS A LINE, NOT AS A CRASH.</strong> A
        record whose JSON cannot be parsed is a data defect in one row, and a reviewer's
        queue must not go blank because one row is odd. The raw text is shown instead, so
        the reviewer can still read what is there.

        <p><strong>AND WHY THE SECTION IS SHOWN ONLY WHEN THERE ARE ANSWERS.</strong> The
        platform has RETIRED the questionnaire — it no longer asks it, so a new application
        has no questionnaire answers at all. A heading reading "Questionnaire answers"
        followed by "No questionnaire answers were recorded" tells a reviewer that
        something is missing, when in fact nothing was asked: it is a false alarm on every
        case the bank opens from now on. So the section is HIDDEN when there are no
        answers. The cases that DO have answers — the ones the bank asked while the
        questionnaire was still part of the journey — still show them, because a reviewer's
        obligation to read them has not gone away.
      */}
      {record.questionnaireAnswers !== null && record.questionnaireAnswers.trim() !== '' ? (
        <>
          <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            {t('review.detail.questionnaire')}
          </h3>
          <ul className="flex flex-col gap-1">
            {readEntries(record.questionnaireAnswers).map((entry, index) => (
              <li key={`${entry.key}-${index}`}>
                <span className="font-medium text-ink-800">
                  {entry.key === '' ? t('review.detail.questionnaireAnswer') : entry.key}
                </span>
                <span className="text-ink-600"> — {entry.value}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {/*
        THE IDENTITY CARD RESULT, AND WHETHER THE CARD WAS READ AT ALL.

        <p><strong>WHY THE STATUS IS SHOWN AND NOT LEFT TO BE INFERRED.</strong> A
        reviewer looking at a case with a bypassed card check needs to know that the
        identity check was BYPASSED — that is a materially different case from one where
        the card was read and came back clean. A payload with no fields looks the same
        either way, so the status is carried explicitly and shown as its own fact.

        <p><strong>AND WHY THE WHOLE SECTION IS HIDDEN WHEN THERE WAS NO CARD RESULT.</strong>
        A bank that has switched the identity check off produces cases with no card
        result in them, and a heading reading "Identity card result" over "No identity
        card result was recorded" tells the reviewer that something is missing when
        nothing was asked for. The same rule the other step sections follow: a section
        with nothing in it is not rendered.
      */}
      {hasFacts(record.nidResult) ? (
        <>
          <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            {t('review.detail.nidResult')}
          </h3>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
            <Fact
              label={t('review.detail.nidStatus')}
              value={nidStatus(record.nidResult, t)}
            />
          </dl>
          <ul className="flex flex-col gap-1">
            {readEntries(nidResultText(record.nidResult))
              .filter((entry) => entry.key !== 'bypassed')
              .map((entry, index) => (
                <li key={`${entry.key}-${index}`}>
                  <span className="font-medium text-ink-800">{entry.key}</span>
                  <span className="text-ink-600"> — {entry.value}</span>
                </li>
              ))}
          </ul>
        </>
      ) : null}

      {/*
        THE PHOTOGRAPHS THEMSELVES.

        <p><strong>WHY THE IMAGES ARE BELOW THE FACTS AND NOT BESIDE THEM.</strong> The
        facts say what the check concluded; the images are the evidence for it. A
        reviewer reads the conclusion first and looks at the evidence when the conclusion
        is not enough — and the conclusion is on a line of its own, so it is never buried
        under a photograph.
      */}
      <CaseImages
        recordId={record.sessionId}
        nidResult={record.nidResult}
        faceResult={record.faceResult}
      />

      {/*
        THE SELFIE'S RESULT, AND WHETHER THE FACE CHECK RAN AT ALL.

        <p><strong>AND WHY THIS IS A SEPARATE SECTION FROM THE CARD'S.</strong> A
        reviewer deciding whether the person is who they say they are needs to know two
        different things: whether the identity card was read, and whether the face was
        compared with it. One section that carried both would answer only one of them.
      */}
      {hasFacts(record.faceResult) ? (
        <>
          <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            {t('review.detail.faceResult')}
          </h3>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
            <Fact
              label={t('review.detail.faceStatus')}
              value={faceStatus(record.faceResult, t)}
            />
          </dl>
        </>
      ) : null}

      {/*
        THE ACCOUNT-OPENING FACTS.

        <p><strong>WHY THESE ARE HERE AND NOT HIDED BEHIND A TAB.</strong> A maker
        deciding whether to open the account needs the customer's particulars, the kind
        of account, the money side, who inherits the balance and what services the
        customer wants. All of that is in front of them, in one screen, because it is all
        the same decision.

        <p><strong>AND WHY EACH IS ITS OWN BLOCK.</strong> A tenant that asks for
        nominations and another that does not produce different records — a null field
        reads as "not asked", which is true, and a reviewer can tell the difference
        between "no nomination was given" and "no nomination was asked for".

        <p><strong>AND WHY A SECTION WITH NOTHING IN IT IS HIDDEN ENTIRELY — HEADING AND
        BODY TOGETHER.</strong> A tenant administrator chooses which steps their
        customers are asked for, so a bank that does not ask for nominations produces
        cases with no nominations in them. A heading reading "Nominee information" over
        "No nominations were recorded" tells the reviewer that something is MISSING — and
        nothing is missing. The bank never asked. That is a false alarm on every case of
        a bank that has switched the step off, and a reviewer who sees it learns to
        distrust the page.

        <p>So a section with no data in it is not rendered at all — the same rule the
        retired questionnaire already follows, above.

        <p><strong>AND WHY THE GUARD IS ON THE DATA, NOT ON THE BANK'S CURRENT
        SETTING.</strong> An application the bank opened while the step was still part of
        the journey keeps its data, and the bank may have switched the step off since.
        The guard must therefore ask "is there anything in this field?" and NOT "does this
        bank still ask for this step?" — otherwise an old application would lose its
        nominees from the reviewer's screen, and the reviewer's obligation to read them
        would have gone away without anybody deciding it should.
      */}
      {hasFacts(record.customerInformation) ? (
        <>
          <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            {t('review.detail.customerInformation')}
          </h3>
          <FactBlock
            json={record.customerInformation}
            emptyMessage={t('review.detail.noCustomerInformation')}
          />
        </>
      ) : null}

      {hasFacts(record.accountType) ? (
        <>
          <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            {t('review.detail.accountType')}
          </h3>
          <FactBlock json={record.accountType} emptyMessage={t('review.detail.noAccountType')} />
        </>
      ) : null}

      {hasFacts(record.accountInformation) ? (
        <>
          <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            {t('review.detail.accountInformation')}
          </h3>
          <FactBlock
            json={record.accountInformation}
            emptyMessage={t('review.detail.noAccountInformation')}
          />
        </>
      ) : null}

      {hasFacts(record.nomineeInformation) ? (
        <>
          <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            {t('review.detail.nomineeInformation')}
          </h3>
          <FactBlock
            json={record.nomineeInformation}
            emptyMessage={t('review.detail.noNomineeInformation')}
          />
        </>
      ) : null}

      {hasFacts(record.serviceEnrollment) ? (
        <>
          <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            {t('review.detail.serviceEnrollment')}
          </h3>
          <FactBlock
            json={record.serviceEnrollment}
            emptyMessage={t('review.detail.noServiceEnrollment')}
          />
        </>
      ) : null}

      <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
        {t('review.detail.reviewers')}
      </h3>
      {record.decision === null || record.decision.reviewers.length === 0 ? (
        <p className="text-ink-600">{t('review.detail.noReviewers')}</p>
      ) : (
        <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{t('review.detail.role')}</th>
              <th scope="col">{t('review.detail.action')}</th>
              <th scope="col">{t('review.detail.reviewer')}</th>
              <th scope="col">{t('review.detail.reasonCode')}</th>
              <th scope="col">{t('review.detail.decidedAt')}</th>
            </tr>
          </thead>
          <tbody>
            {record.decision.reviewers.map((reviewer, index) => (
              <tr key={`${reviewer.userId ?? 'unknown'}-${index}`}>
                <td>{reviewer.role ?? '—'}</td>
                <td>{reviewer.action ?? '—'}</td>
                <td>{reviewer.userId ?? '—'}</td>
                <td>{reviewer.reasonCode ?? '—'}</td>
                <td>{reviewer.decidedAt ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
        {t('review.detail.trail')}
      </h3>
      {record.trail.length === 0 ? (
        <p className="text-ink-600">{t('review.detail.emptyTrail')}</p>
      ) : (
        <ol className="flex flex-col gap-1 text-sm text-ink-700">
          {record.trail.map((event) => (
            <li key={event.eventId}>
              <span className="font-mono text-xs text-ink-500">
                #{event.sequenceNumber}
              </span>{' '}
              {event.eventType}
              {event.action === null ? '' : ` — ${event.action}`}
              {event.actorId === null ? '' : ` · ${event.actorId}`}
              {event.occurredAt === null ? '' : ` · ${event.occurredAt}`}
            </li>
          ))}
        </ol>
      )}

      <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
        {t('review.detail.decision')}
      </h3>

      {notice !== null ? (
        <div
          className={notice.ok ? 'notice notice--success' : 'notice notice--danger'}
          role="status"
          aria-live="polite"
        >
          <div>
            <p className="notice__title">{notice.headline}</p>
            <p className="notice__body">{notice.detail}</p>
          </div>
        </div>
      ) : null}

      {error !== null && error !== undefined ? (
        <div className="notice notice--danger" role="alert" aria-live="assertive">
          <p className="notice__body mt-0">{describeRefusal(error, t)}</p>
        </div>
      ) : null}

      {/*
        THE DECISION CONTROLS — AND THEY ARE ONLY THERE FOR A REVIEWER.

        <p><strong>AN ADMINISTRATOR SEES NO REASON CODE, NO COMMENT BOX AND NO
        BUTTONS.</strong> The server refuses a decision from an administrator with a 403,
        so a control that offered one would offer an action the reader does not have.
        The refusal is the server's; this is the page agreeing with it.
      */}
      {canDecide ? (
        <>
          {/*
            THE REASON CODE IS A SELECT AND NOTHING ELSE. There is deliberately no free-text
            reason field — a free-text reason would flow into the customer's notification.
            The comment below it is the reviewer's own words for the case file, and the
            server keeps it there.
          */}
          <label className="field">
            <span className="field__label">{t('review.detail.reasonCode')}</span>
            <select
              className="field__control"
              value={reasonCode}
              onChange={(event) => setReasonCode(event.target.value)}
              disabled={isSubmitting}
            >
              <option value="">{t('review.detail.noReasonCode')}</option>
              {reasonCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field__label">{t('review.detail.comment')}</span>
            <textarea
              className="field__control"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={3}
              disabled={isSubmitting}
            />
            <small className="field__note">{t('review.detail.commentHint')}</small>
          </label>

          {/*
            The two decisions. Approve is the brand button because the four-eyes rule
            makes it recoverable — a second person still reviews it. Reject is the danger
            button because it closes the customer's case and cannot be undone, and it is
            confirmed before it fires.
          */}
          <div className="flex gap-3">
            <button
              type="button"
              className="btn btn--primary flex-1"
              onClick={() => onApprove(comment)}
              disabled={isSubmitting}
              data-shortcut="A"
            >
              {t('review.detail.approve')}
            </button>
            <button
              type="button"
              className="btn btn--danger flex-1"
              onClick={reject}
              disabled={isSubmitting || reasonCode === ''}
              data-shortcut="R"
            >
              {t('review.detail.reject')}
            </button>
          </div>

          <p className="text-xs text-ink-500">
            {t('review.detail.shortcutHint', { approve: 'A', reject: 'R' })}
          </p>
        </>
      ) : (
        /*
          THE NOTE THAT REPLACES THE CONTROLS. An administrator reading a case should
          not be left wondering whether they are meant to decide it — they are not, and
          the page says so in as many words.
        */
        <p className="text-sm text-ink-600">{t('review.detail.readOnlyNote')}</p>
      )}
    </section>
  );
}

/**
 * One fact in the facts table.
 */
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="text-sm font-medium text-ink-900">{value}</dd>
    </>
  );
}

/**
 * Whether a fact holds anything a reviewer could read.
 *
 * <p><strong>WHY THE TEST IS ON THE PARSED ENTRIES AND NOT ON THE RAW STRING.</strong> A
 * field can be present and still carry nothing: the record's own writer stores null for
 * a step that was not asked for, but a step that WAS asked for and whose answer was
 * empty can also arrive as an empty or null-bearing object. A test on the raw string
 * would call that "there is something here" and render a heading over an empty message
 * — the very thing this guard exists to prevent.
 *
 * <p>So the question is the one the reviewer is really asking: is there a fact in here?
 *
 * <p><strong>AND WHY IT IS ABOUT THE DATA ALONE.</strong> The tenant's current setting
 * is not consulted, and must not be. An application the bank opened while the step was
 * still part of the journey keeps its data, and the bank may have switched the step off
 * since — and the reviewer's obligation to read what the customer gave has not gone away
 * with the bank's setting.
 *
 * @param json the fact, as the API carried it
 * @returns true when the fact holds at least one readable entry
 */
function hasFacts(json: string | null | undefined): boolean {
  if (json === null || json === undefined || json.trim() === '') {
    return false;
  }

  // THE LIST-SHAPED FACTS ARE JUDGED BY THE SAME READER THAT RENDERS THEM. A list of
  // people is read field by field, so the question "is there anything in here?" has to
  // be asked of the people — not of the questionnaire-shaped reader, which reads an
  // element's `answer` and would report a nominee list as having no answer at all.
  const people = readPeople(json);

  if (people !== null) {
    return people.some((person) => person.length > 0);
  }

  return readEntries(json).some((entry) => entry.key !== '' || entry.value !== '');
}

/**
 * The NID result, narrowed to a string.
 *
 * <p><strong>THE NARROWING IS DONE HERE, NOT AT THE CALL SITE.</strong> {@link hasFacts}
 * answers "is there anything in this field?", and TypeScript cannot see that answering
 * yes means the field is a string. So the two are used together: the guard decides
 * whether to render the section, and this function hands the renderer a value it can
 * read without a null check.
 *
 * @param json the card result, as the API carried it
 * @returns the card result, or an empty string when there is none
 */
function nidResultText(json: string | null | undefined): string {
  return json ?? '';
}

/**
 * One of the account-opening facts, unpacked.
 *
 * <p><strong>WHY A BLOCK AND NOT A ROW IN THE FACTS TABLE.</strong> The five facts are
 * JSON objects with a variable number of fields each — a customer may name four
 * nominees and the next may name one, and the customer information has thirteen fields
 * while the account type has one. A fixed two-column table cannot hold a list of
 * nominees at all, so each fact gets a block that renders whatever fields it holds.
 *
 * <p><strong>AND WHY A LIST-SHAPED FACT IS UNPACKED FIELD BY FIELD.</strong> The
 * nominees are a LIST of people, and each person has named fields — a name, a
 * relationship, a share. The list-shaped reader is built for the QUESTIONNAIRE, whose
 * elements are answers to questions, so it reads each element's {@code answer} and
 * leaves the rest of the object behind. A nominee has no {@code answer}: the reader
 * produced an entry with an EMPTY key and the object as its value, and the block
 * rendered that as an empty label and a dash — so the reviewer saw the heading
 * "Nominees" and then "— —", and the nominees' names, their relationship and their
 * shares were NEVER SHOWN. The reviewer was asked to decide a case whose inheritance
 * information they could not read.
 *
 * <p>So a fact that is a list of OBJECTS is unpacked here, one person at a time, and
 * each person's named fields are shown. A fact that is a list of ANSWERS — the
 * questionnaire's shape — keeps the questionnaire reader's handling, because there the
 * key IS the question and the value IS the answer.
 *
 * <p><strong>AND WHY AN ABSENT FACT SAYS SO RATHER THAN SHOWING NOTHING.</strong> A
 * reviewer looking at an empty area cannot tell "not asked" from "the data is missing".
 * The two are different facts and the reviewer is deciding on the case.
 */
function FactBlock({ json, emptyMessage }: { json: string | null | undefined; emptyMessage: string }) {
  // THE ABSENCE IS CHECKED WITH A NULLISH TEST, NOT AN EQUALITY ONE. A record that
  // predates these facts has no value for them at all — not null, but absent — and an
  // equality test against null would fall through to a trim on undefined and take the
  // whole queue page down with it.
  if (json === null || json === undefined || json.trim() === '') {
    return <p className="text-ink-600">{emptyMessage}</p>;
  }

  const people = readPeople(json);

  if (people !== null) {
    if (people.length === 0) {
      return <p className="text-ink-600">{emptyMessage}</p>;
    }

    return (
      <ul className="flex flex-col gap-3">
        {people.map((person, index) => (
          <li key={index}>
            <ul className="flex flex-col gap-1">
              {person.map((entry) => (
                <li key={entry.key}>
                  <span className="font-medium text-ink-800">{entry.key}</span>
                  <span className="text-ink-600"> — {entry.value}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    );
  }

  const entries = readEntries(json).filter((entry) => entry.key !== '' || entry.value !== '');

  if (entries.length === 0) {
    return <p className="text-ink-600">{emptyMessage}</p>;
  }

  return (
    <ul className="flex flex-col gap-1">
      {entries.map((entry, index) => (
        <li key={`${entry.key}-${index}`}>
          <span className="font-medium text-ink-800">{entry.key}</span>
          <span className="text-ink-600"> — {entry.value}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The people in a list-shaped fact, one list of fields each.
 *
 * <p><strong>NULL MEANS "THIS IS NOT A LIST OF PEOPLE".</strong> The distinction matters:
 * the questionnaire is also a list, but its elements are ANSWERS — a question id and an
 * answer — and it is read by the question-shaped reader. A list of objects with named
 * fields is a list of people, and it is read here.
 *
 * @param json the fact, as the API carried it
 * @returns each person's fields, or null when the fact is not a list of people
 */
function readPeople(json: string): Entry[][] | null {
  let parsed: unknown;

  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }

  if (!Array.isArray(parsed)) {
    return null;
  }

  const people: Entry[][] = [];

  for (const item of parsed) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      // NOT A PERSON. The list is a list of answers, or of plain values — the
      // questionnaire's shape — so it is left to the other reader.
      return null;
    }

    const record = item as Record<string, unknown>;

    people.push(
      Object.entries(record)
        .filter(([key, value]) => key !== '' && value !== null && value !== undefined && value !== '')
        .map(([key, value]) => ({ key, value: stringify(value) })),
    );
  }

  return people;
}

/**
 * Whether the identity card was READ or BYPASSED.
 *
 * <p><strong>WHY THIS IS DERIVED FROM THE PAYLOAD AND NOT FROM A SEPARATE COLUMN.</strong>
 * The bypass marker travels with the result — it is part of what the step recorded — so
 * there is one fact and not two that could disagree.
 *
 * <p><strong>AND WHY AN ABSENT RESULT IS "UNKNOWN" AND NOT "BYPASSED".</strong> A case
 * with no card result is a case where the card step never ran, which is neither a
 * verified card nor a deliberately bypassed one. Calling it BYPASSED would tell the
 * reviewer a false fact about the case.
 *
 * @param nidResult the card result, as the API carried it
 * @param t the translation function
 * @returns the status to show
 */
function nidStatus(
  nidResult: string | null | undefined,
  t: (key: string) => string,
): string {
  // SAME REASON AS FactBlock — AN ABSENT FACT IS ABSENT, NOT NULL, AND NOT A BROWSE
  // CRASH.
  if (nidResult === null || nidResult === undefined || nidResult.trim() === '') {
    return t('review.detail.nidStatusUnknown');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(nidResult);
  } catch {
    return t('review.detail.nidStatusUnknown');
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return t('review.detail.nidStatusUnknown');
  }

  const record = parsed as Record<string, unknown>;

  if (record['bypassed'] === true) {
    return t('review.detail.nidStatusBypassed');
  }

  return t('review.detail.nidStatusVerified');
}

/**
 * Whether the face check ran, and what it said.
 *
 * <p><strong>AND WHY AN ABSENT RESULT IS "UNKNOWN" AND NOT "BYPASSED".</strong> The same
 * reason as the card: a case with no selfie result is a case where the selfie step never
 * ran, which is neither a checked face nor a deliberately bypassed one.
 *
 * @param faceResult the selfie result, as the API carried it
 * @param t the translation function
 * @returns the status to show
 */
function faceStatus(
  faceResult: string | null | undefined,
  t: (key: string) => string,
): string {
  if (faceResult === null || faceResult === undefined || faceResult.trim() === '') {
    return t('review.detail.faceStatusUnknown');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(faceResult);
  } catch {
    return t('review.detail.faceStatusUnknown');
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return t('review.detail.faceStatusUnknown');
  }

  const record = parsed as Record<string, unknown>;

  if (record['bypassed'] === true) {
    return t('review.detail.faceStatusBypassed');
  }

  if (record['matched'] === false) {
    return t('review.detail.faceStatusNotMatched');
  }

  return t('review.detail.faceStatusMatched');
}

/**
 * A step's name.
 *
 * <p><strong>AND AN UNKNOWN STEP SHOWS ITS OWN CODE, NOT A TRANSLATION KEY.</strong> The
 * catalogue's step names are the customer flow's, and the platform can add a step the
 * catalogue has never heard of. When that happens the reviewer must see the code — a
 * step named {@code NATIONAL_ID} is meaningful to them — and NOT
 * {@code flow.steps.NATIONAL_ID}, which is the shape of a missing translation and reads
 * as a bug in the app rather than as a step.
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

/**
 * One fact, as a name and a value.
 */
interface Entry {
  /** The name of the thing. */
  key: string;
  /** Its value, as text. */
  value: string;
}

/**
 * Reads a JSON payload as a list of name-and-value pairs.
 *
 * <p><strong>WHY THE SHAPE IS HANDLED RATHER THAN ASSUMED.</strong> The questionnaire's
 * answers are stored as a list of {@code {questionId, answer}} pairs, and the card's
 * result is an object of named fields. They are different shapes, and a helper that
 * assumed one of them would render the other as nothing at all — a reviewer looking at a
 * blank card result and a blank answer list, both of them real data.
 *
 * <p><strong>AND WHY A MALFORMED PAYLOAD IS SHOWN AS A SINGLE LINE.</strong> A row whose
 * JSON cannot be parsed is a data defect in one record. The reviewer's queue must not go
 * blank because of it, and the reviewer can still read the raw text — so the raw text is
 * what is shown.
 *
 * @param json the payload, as the API carried it
 * @returns the entries to show
 */
function readEntries(json: string): Entry[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(json);
  } catch {
    return [{ key: '', value: json }];
  }

  if (parsed === null || typeof parsed !== 'object') {
    return [{ key: '', value: String(parsed) }];
  }

  // A LIST of pairs — the questionnaire's shape.
  if (Array.isArray(parsed)) {
    return parsed.map((item) => {
      if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
        const record = item as Record<string, unknown>;
        const key = record['questionId'] ?? record['id'] ?? record['field'] ?? '';
        return { key: String(key), value: stringify(record['answer'] ?? record['value']) };
      }
      return { key: '', value: stringify(item) };
    });
  }

  // An OBJECT of named fields — the card result's shape.
  return Object.entries(parsed as Record<string, unknown>).map(([key, value]) => ({
    key,
    value: stringify(value),
  }));
}

/**
 * Renders one value as text.
 *
 * @param value the value
 * @returns the text to show
 */
function stringify(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => stringify(item)).join(', ');
  }
  return JSON.stringify(value);
}

/**
 * Describes a refusal, in the server's own words.
 *
 * <p><strong>THE SERVER'S CODE AND MESSAGE ARE SHOWN, NOT A PARAPHRASE.</strong> A
 * reviewer who cannot act needs to know WHY, and "something went wrong" sends them to
 * the wrong place. The code is the stable key support will ask for, and the message is
 * the server's own explanation.
 *
 * @param error the error
 * @param t the translation function
 * @returns the message to show
 */
function describeRefusal(
  error: unknown,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (error instanceof Error) {
    const code = (error as { code?: string }).code;
    if (typeof code === 'string') {
      return `${code}: ${error.message}`;
    }
    return error.message;
  }
  return t('common.unknownError');
}
