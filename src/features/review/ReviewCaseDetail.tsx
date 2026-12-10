import { useState } from 'react';
import { useTranslation } from '@/i18n';
import type { ReviewRecord } from './reviewApi';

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
  const { record, reasonCodes, onApprove, onReject, isSubmitting, notice, error } = props;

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
        <Fact
          label={t('review.detail.riskGrade')}
          value={
            record.riskGrade === null
              ? '—'
              : `${t(`review.risk.${record.riskGrade}`)}${
                  record.riskScore === null ? '' : ` (${record.riskScore})`
                }`
          }
        />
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
