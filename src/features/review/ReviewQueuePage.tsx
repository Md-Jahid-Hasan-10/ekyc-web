import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from '@/i18n';
import { useStaffStore } from '@/stores/staffStore';
import { ReviewCaseList } from './ReviewCaseList';
import { ReviewCaseDetail, type ReviewNotice } from './ReviewCaseDetail';
import {
  NO_FILTERS,
  fetchReasonCodes,
  fetchRecord,
  listRecords,
  submitDecision,
  type ReviewFilters,
  type ReviewRecord,
} from './reviewApi';

/**
 * The reviewer's queue.
 *
 * <p><strong>THE CREDENTIALS ARE ENTERED BY THE REVIEWER, HELD IN MEMORY, AND SENT ONLY
 * WHERE THEY BELONG.</strong> The bank's API key reads the case list; the reviewer's
 * staff token acts on a case. The two are never interchangeable, and neither is written
 * to storage — a reviewer who signs out of a shared machine must not leave a credential
 * behind for the next person.
 *
 * <p><strong>AND NOTHING HERE DECIDES WHO MAY ACT.</strong> The page renders what the API
 * allows. A client-side four-eyes check would be a second implementation of a
 * segregation control, and two implementations drift. When the server refuses, the
 * refusal is shown.
 */

/**
 * The credentials the reviewer has entered.
 */
interface Credentials {
  /** The bank's API key, or null. */
  apiKey: string | null;
  /** The reviewer's staff token, or null. */
  staffToken: string | null;
}

/**
 * The reason codes to fall back on when the server cannot be reached.
 *
 * <p><strong>THIS LIST MUST MATCH THE SERVER'S ENUM.</strong> It is a copy, and a copy
 * drifts — which is why the page fetches the server's list whenever it can, and says so
 * when it is showing this one instead.
 */
const FALLBACK_REASON_CODES = [
  'DOCUMENT_QUALITY_FAILED',
  'DOCUMENT_EXPIRED',
  'DOCUMENT_MISMATCH',
  'NID_MISMATCH',
  'SELFIE_MISMATCH',
  'LIVENESS_FAILED',
  'FACE_MATCH_FAILED',
  'OTP_EXPIRED',
  'OTP_INVALID',
  'PHONE_MISMATCH',
  'ADDRESS_MISMATCH',
  'SANCTIONS_HIT',
  'PEP_HIT',
  'ADVERSE_MEDIA_HIT',
  'RISK_THRESHOLD_EXCEEDED',
  'INCOMPLETE_APPLICATION',
  'MANUAL_REVIEW_REQUIRED',
  'OTHER',
];

/**
 * The reviewer queue page.
 *
 * @returns the element
 */
export function ReviewQueuePage() {
  const { t } = useTranslation();

  // THE REVIEWER'S ROLES, AND SO THE QUEUES THEY MAY SEE.
  //
  // The roles come from the store the login page filled in, and they decide which queue
  // is fetched: a maker's list is the maker queue, a checker's list is the checker queue.
  // The server refuses a decision in the wrong queue anyway — this is what keeps the
  // other queue off the screen in the first place, so a reviewer is never shown work
  // they may not do.
  const roles = useStaffStore((state) => state.roles);

  const [credentials, setCredentials] = useState<Credentials>({
    apiKey: null,
    staffToken: null,
  });
  const [filters, setFilters] = useState<ReviewFilters>(NO_FILTERS);
  const [records, setRecords] = useState<ReviewRecord[]>([]);
  const [selected, setSelected] = useState<ReviewRecord | null>(null);
  const [reasonCodes, setReasonCodes] = useState<string[]>(FALLBACK_REASON_CODES);
  const [reasonCodesFromServer, setReasonCodesFromServer] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [listError, setListError] = useState<unknown>(null);
  const [decisionError, setDecisionError] = useState<unknown>(null);
  const [notice, setNotice] = useState<ReviewNotice | null>(null);

  /**
   * Loads the case list.
   */
  const loadRecords = useCallback(async () => {
    if (credentials.apiKey === null) {
      return;
    }

    setIsLoading(true);
    setListError(null);
    try {
      const page = await listRecords(filters, credentials.apiKey, roles);
      setRecords(page.records);
    } catch (error) {
      setListError(error);
    } finally {
      setIsLoading(false);
    }
  }, [credentials.apiKey, filters, roles]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  /**
   * Loads the reason codes, once a staff token exists.
   */
  useEffect(() => {
    if (credentials.staffToken === null) {
      return;
    }

    let cancelled = false;
    void fetchReasonCodes(credentials.staffToken)
      .then((codes) => {
        if (!cancelled && codes.length > 0) {
          setReasonCodes(codes);
          setReasonCodesFromServer(true);
        }
      })
      .catch(() => {
        // THE FALLBACK IS NOT AN ERROR. The page still works — the codes are the
        // same list, and the reviewer is told which list they are looking at.
        if (!cancelled) {
          setReasonCodes(FALLBACK_REASON_CODES);
          setReasonCodesFromServer(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [credentials.staffToken]);

  /**
   * Opens a case and fetches its detail.
   */
  async function openCase(record: ReviewRecord): Promise<void> {
    setSelected(record);
    setDecisionError(null);
    setNotice(null);

    if (credentials.apiKey === null) {
      return;
    }

    try {
      const detail = await fetchRecord(record.recordId, credentials.apiKey);
      setSelected(detail);
    } catch (error) {
      // THE LIST ROW IS STILL SHOWN. The detail could not be fetched, but the reviewer
      // is not left staring at an empty panel — and the failure is said out loud.
      setDecisionError(error);
    }
  }

  /**
   * Sends a decision.
   */
  async function decide(
    action: 'APPROVE' | 'REJECT',
    reasonCode: string | null,
    comment: string,
  ): Promise<void> {
    if (selected === null || selected.applicationId === null) {
      return;
    }
    if (credentials.staffToken === null) {
      setDecisionError(new Error(t('review.detail.needsToken')));
      return;
    }

    setIsSubmitting(true);
    setDecisionError(null);
    setNotice(null);

    try {
      const outcome = await submitDecision(
        selected.applicationId,
        credentials.staffToken,
        action,
        reasonCode,
        comment.trim() === '' ? null : comment.trim(),
        null,
      );

      setNotice({
        ok: true,
        headline:
          action === 'APPROVE'
            ? t('review.detail.approved', { status: outcome.status })
            : t('review.detail.rejected', { status: outcome.status }),
        detail: t('review.detail.recorded'),
      });

      // THE LIST IS RELOADED, because the case has moved. A reviewer working a queue
      // needs the queue to be right, and a stale row says "PENDING_MAKER" for a case
      // that is now decided.
      await loadRecords();
    } catch (error) {
      // THE REFUSAL IS SHOWN, IN THE SERVER'S OWN WORDS. The page does not work around
      // it, does not retry it, and does not pretend the decision was recorded.
      setDecisionError(error);
    } finally {
      setIsSubmitting(false);
    }
  }

  /**
   * The keyboard shortcuts.
   *
   * <p><strong>AND THE SHORTCUTS ARE IGNORED WHILE A FIELD HAS FOCUS.</strong> A reviewer
   * typing "R" into the comment box must not reject the case. So the handler checks what
   * the focus is on and does nothing when it is a field the reviewer is typing in.
   */
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === 'a') {
        event.preventDefault();
        void decide('APPROVE', null, '');
      } else if (key === 'r') {
        event.preventDefault();
        void decide('REJECT', null, '');
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  });

  return (
    <div className="flex flex-col gap-5">
      {/*
        The credentials strip. The API key reads the case list; the staff token
        records a decision. They are two different credentials for two different
        jobs, which is why there are two fields and not one.
      */}
      <section
        className="flex flex-col gap-3 rounded-xl border border-ink-200 bg-white p-4"
        aria-label={t('review.connection.title')}
      >
        <h2 className="card__title">{t('review.connection.title')}</h2>
        <label className="field">
          <span className="field__label">{t('review.connection.apiKey')}</span>
          <input
            className="field__control"
            type="password"
            value={credentials.apiKey ?? ''}
            onChange={(event) =>
              setCredentials({ ...credentials, apiKey: event.target.value || null })
            }
            autoComplete="off"
          />
        </label>
        <label className="field">
          <span className="field__label">{t('review.connection.staffToken')}</span>
          <input
            className="field__control"
            type="password"
            value={credentials.staffToken ?? ''}
            onChange={(event) =>
              setCredentials({ ...credentials, staffToken: event.target.value || null })
            }
            autoComplete="off"
          />
        </label>
        <p className="field__note">{t('review.connection.hint')}</p>
      </section>

      {/*
        The two panes. On a wide screen they sit side by side — the list on the left,
        the open case on the right — because a reviewer works a queue by clicking
        through it, and the list must stay visible while they read the case. On a
        narrow screen they stack, and the case is what the reviewer scrolls to.
      */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <ReviewCaseList
          records={records}
          filters={filters}
          onFiltersChange={setFilters}
          selectedRecordId={selected?.recordId ?? null}
          onSelect={(record) => void openCase(record)}
          isLoading={isLoading}
          error={listError}
          onRetry={() => void loadRecords()}
          roles={roles}
        />

        {selected === null ? (
          <section
            className="flex items-center justify-center rounded-xl border border-dashed
              border-ink-300 bg-white p-10 text-center text-ink-500"
            aria-label={t('review.detail.title')}
          >
            <p>{t('review.detail.nothingSelected')}</p>
          </section>
        ) : (
          <ReviewCaseDetail
            record={selected}
            reasonCodes={reasonCodes}
            onApprove={(comment) => void decide('APPROVE', null, comment)}
            onReject={(reasonCode, comment) => void decide('REJECT', reasonCode, comment)}
            isSubmitting={isSubmitting}
            notice={notice}
            error={decisionError}
          />
        )}
      </div>

      <p className="text-xs text-ink-500">
        {reasonCodesFromServer
          ? t('review.detail.reasonCodesFromServer')
          : t('review.detail.reasonCodesFallback')}
      </p>
    </div>
  );
}

export default ReviewQueuePage;
