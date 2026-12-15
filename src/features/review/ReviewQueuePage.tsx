import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "@/i18n";
import { useStaffStore } from "@/stores/staffStore";
import { getStaffAccessToken, setStaffAccessToken } from "@/api/client";
import { Modal } from "@/components/Modal";
import { PasswordField } from "@/components/PasswordField";
import { ReviewCaseList } from "./ReviewCaseList";
import { ReviewCaseDetail, type ReviewNotice } from "./ReviewCaseDetail";
import { fetchRiskScore, type RiskScore } from "./riskApi";
import {
  NO_FILTERS,
  fetchReasonCodes,
  fetchRecord,
  listRecords,
  submitDecision,
  type ReviewFilters,
  type ReviewRecord,
} from "./reviewApi";

/**
 * The reviewer's queue.
 *
 * <p><strong>ONE CREDENTIAL, AND IT IS THE ONE THE REVIEWER ALREADY HAS.</strong> The
 * reviewer signed in with their own email and password, and the API client holds the staff
 * token from that sign-in. The page reads it from there — so there is nothing to paste,
 * nothing to get wrong, and no bank credential anywhere near the reviewer.
 *
 * <p><strong>THE PAGE USED TO ASK FOR TWO CREDENTIALS, AND BOTH WERE WRONG.</strong> It
 * asked for the bank's API key — a MACHINE credential that names a bank and belongs in the
 * bank's own backend, never in a person's browser — and it asked for the staff token
 * again, by hand, when the app already had it. The consequence was not cosmetic: without
 * the API key the queue's load returned early, so the reviewer saw an empty table with no
 * explanation at all.
 *
 * <p><strong>THE TOKEN IS STILL IN MEMORY, AND THE FALLBACK IS DELIBERATE.</strong> A
 * refresh loses the token, because a token on disk is a token on a shared machine's disk.
 * So the page can accept a pasted token for that case — and a pasted token is HELD IN
 * MEMORY ONLY, never written to storage.
 *
 * <p><strong>AND NOTHING HERE DECIDES WHO MAY ACT.</strong> The page renders what the API
 * allows. A client-side four-eyes check would be a second implementation of a
 * segregation control, and two implementations drift. When the server refuses, the
 * refusal is shown.
 */

/**
 * The reason codes to fall back on when the server cannot be reached.
 *
 * <p><strong>THIS LIST MUST MATCH THE SERVER'S ENUM.</strong> It is a copy, and a copy
 * drifts — which is why the page fetches the server's list whenever it can, and says so
 * when it is showing this one instead.
 */
const FALLBACK_REASON_CODES = [
  "DOCUMENT_QUALITY_FAILED",
  "DOCUMENT_EXPIRED",
  "DOCUMENT_MISMATCH",
  "NID_MISMATCH",
  "SELFIE_MISMATCH",
  "LIVENESS_FAILED",
  "FACE_MATCH_FAILED",
  "OTP_EXPIRED",
  "OTP_INVALID",
  "PHONE_MISMATCH",
  "ADDRESS_MISMATCH",
  "SANCTIONS_HIT",
  "PEP_HIT",
  "ADVERSE_MEDIA_HIT",
  "RISK_THRESHOLD_EXCEEDED",
  "INCOMPLETE_APPLICATION",
  "MANUAL_REVIEW_REQUIRED",
  "OTHER",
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

  /*
   * WHETHER THIS READER MAY DECIDE.
   *
   * <p><strong>ONLY A MAKER OR A CHECKER MAY DECIDE.</strong> An administrator may open
   * this page — they are staff, and an administrator who is asked to look at a case
   * should be able to — but the server refuses a decision from an administrator with a
   * 403. So the page agrees with the server and shows no decision control to someone
   * who would only be refused.
   *
   * <p><strong>AND IT IS ABOUT THE ROLE, NOT ABOUT THE BRANCH.</strong> A maker's or a
   * checker's reach is their branch, and the server narrows the list to it. A decision
   * inside their own branch is theirs to make; that is a different question from whether
   * they hold a queue role at all.
   */
  const canDecide = roles.includes("MAKER") || roles.includes("CHECKER");

  // THE TOKEN FROM THE SIGN-IN. The API client holds it in memory; the page reads it
  // from there rather than asking the reviewer to type it in.
  const [token, setToken] = useState<string | null>(() =>
    getStaffAccessToken(),
  );

  const [filters, setFilters] = useState<ReviewFilters>(NO_FILTERS);
  const [records, setRecords] = useState<ReviewRecord[]>([]);
  const [selected, setSelected] = useState<ReviewRecord | null>(null);
  const [reasonCodes, setReasonCodes] = useState<string[]>(
    FALLBACK_REASON_CODES,
  );
  const [reasonCodesFromServer, setReasonCodesFromServer] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [listError, setListError] = useState<unknown>(null);
  const [decisionError, setDecisionError] = useState<unknown>(null);
  const [notice, setNotice] = useState<ReviewNotice | null>(null);

  // THE RISK, WHICH IS FETCHED PER CASE AND NOT WITH THE LIST.
  //
  // The list carries a GRADE — one word, enough to sort and filter by. The score and
  // its breakdown are read when a reviewer OPENS a case, because a queue of two hundred
  // cases does not need two hundred breakdowns, and the breakdown is the expensive part.
  const [riskScore, setRiskScore] = useState<RiskScore | null>(null);
  const [riskIsLoading, setRiskIsLoading] = useState(false);
  const [riskError, setRiskError] = useState<unknown>(null);

  /**
   * Loads the case list.
   */
  const loadRecords = useCallback(async () => {
    if (token === null) {
      return;
    }

    setIsLoading(true);
    setListError(null);
    try {
      const page = await listRecords(filters, roles);
      setRecords(page.records);
    } catch (error) {
      setListError(error);
    } finally {
      setIsLoading(false);
    }
  }, [token, filters, roles]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  /**
   * Loads the reason codes, once a staff token exists.
   */
  useEffect(() => {
    if (token === null) {
      return;
    }

    let cancelled = false;
    void fetchReasonCodes()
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
  }, [token]);

  /**
   * Opens a case and fetches its detail.
   */
  async function openCase(record: ReviewRecord): Promise<void> {
    setSelected(record);
    setDecisionError(null);
    setNotice(null);

    // THE PREVIOUS CASE'S RISK IS CLEARED, NOT LEFT BEHIND.
    //
    // The risk is fetched per case, so the score on screen belongs to the case that
    // was open a moment ago. Leaving it there would put one customer's risk score
    // under another customer's details — and a reviewer reading it would weigh the
    // wrong case.
    setRiskScore(null);
    setRiskError(null);
    setRiskIsLoading(false);

    if (token === null) {
      return;
    }

    try {
      const detail = await fetchRecord(record.recordId);
      setSelected(detail);
    } catch (error) {
      // THE LIST ROW IS STILL SHOWN. The detail could not be fetched, but the reviewer
      // is not left staring at an empty panel — and the failure is said out loud.
      setDecisionError(error);
    }

    // AND THE RISK IS FETCHED FOR THE CASE THAT WAS ACTUALLY OPENED.
    //
    // An ATTEMPT THAT WAS NEVER SUBMITTED has no application, and a risk score is a
    // property of the bank'S CASE. So there is nothing to fetch — and the section says
    // "no risk score yet" rather than showing a score of zero for a case that does not
    // exist.
    if (record.applicationId === null) {
      return;
    }

    setRiskIsLoading(true);
    try {
      const score = await fetchRiskScore(record.applicationId);
      setRiskScore(score);
    } catch (error) {
      setRiskError(error);
    } finally {
      setRiskIsLoading(false);
    }
  }

  /**
   * Sends a decision.
   */
  async function decide(
    action: "APPROVE" | "REJECT",
    reasonCode: string | null,
    comment: string,
  ): Promise<void> {
    if (selected === null || selected.applicationId === null) {
      return;
    }
    if (token === null) {
      setDecisionError(new Error(t("review.detail.needsToken")));
      return;
    }

    setIsSubmitting(true);
    setDecisionError(null);
    setNotice(null);

    try {
      const outcome = await submitDecision(
        selected.applicationId,
        action,
        reasonCode,
        comment.trim() === "" ? null : comment.trim(),
        null,
      );

      setNotice({
        ok: true,
        headline:
          action === "APPROVE"
            ? t("review.detail.approved", { status: outcome.status })
            : t("review.detail.rejected", { status: outcome.status }),
        detail: t("review.detail.recorded"),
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
   *
   * <p><strong>AND THEY ACT ON THE CASE THAT IS OPEN.</strong> The shortcuts are bound on
   * the DOCUMENT, so they fire wherever the focus is — and the case detail is now a modal
   * over the queue. The shortcut approves the case the reviewer is LOOKING AT, and the
   * reviewer is looking at the case in the modal.
   *
   * <p><strong>AND NOT WHILE THE PHOTOGRAPHS ARE ENLARGED.</strong> The lightbox is a
   * dialog inside the modal, and a reviewer looking at a face is not making a decision
   * about it. The browser's own dialog state is read here rather than tracked by a
   * second piece of state, so the two can never disagree.
   */
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      // A LIGHTBOX IS OPEN ON TOP OF THE CASE. The reviewer is looking at an enlarged
      // face, and a reviewer looking at a face is not deciding about it.
      //
      // <p><strong>AND IT IS THE LIGHTBOX THAT IS ASKED FOR, NOT "ANY DIALOG".</strong>
      // The case's own modal is a dialog too, and it is open whenever a case is — so
      // asking whether a dialog is open would ask the wrong question and answer it
      // wrongly. The lightbox is the one dialog on top of the other.
      const lightbox = document.querySelector(
        'dialog[data-modal-role="lightbox"][open]',
      );
      if (lightbox !== null) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "a") {
        event.preventDefault();
        void decide("APPROVE", null, "");
      } else if (key === "r") {
        event.preventDefault();
        void decide("REJECT", null, "");
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  });

  return (
    <div className="flex flex-col gap-5">
      {/*
        THE TOKEN. It is the ONE credential this page needs, and the reviewer normally
        already has it — the app holds the staff token from the sign-in, so there is
        nothing to paste.

        The field appears ONLY when the app has no token, which happens after a refresh:
        the token lives in memory, and a token on disk is a token on a shared machine's
        disk. So the reviewer pastes it once, it is held in memory, and it is never
        written to storage.
      */}
      {token === null ? (
        <section
          className="flex flex-col gap-3 rounded-xl border border-ink-200 bg-white p-4"
          aria-label={t("review.connection.title")}
        >
          <h2 className="card__title">{t("review.connection.title")}</h2>
          {/*
           * THE STAFF TOKEN FIELD.
           *
           * <p><strong>WHY THIS IS NOT A PASSWORD AND IS NOT TREATED AS ONE.</strong> The
           * field is masked because the token is a bearer credential, and the reviewer
           * PASTES it — the page says so, and the hint below the field says so. So this
           * field does not refuse pasted text. What it does get is the eye toggle, so the
           * reviewer can check a long token without an unreadable row of dots.
           *
           * <p><strong>WHY THE LABEL POINTS AT THE INPUT INSTEAD OF WRAPPING IT.</strong> A
           * label that wraps its input binds to the FIRST control inside it, and the eye
           * toggle is a button — so a wrapping label would end up naming the button and
           * the input would lose its accessible name. The label names the input by id, and
           * the toggle sits beside it.
           */}
          <div className="field">
            <label className="field__label" htmlFor="staffToken">
              {t("review.connection.staffToken")}
            </label>
            <PasswordField
              id="staffToken"
              value={token ?? ""}
              onChange={(event) => {
                const pasted = event.target.value;
                setToken(pasted === "" ? null : pasted);
                // THE PASTED TOKEN IS THE TOKEN THE API CLIENT SENDS, so it is put
                // THERE — not in a page-local field that a second call site might
                // forget to read.
                setStaffAccessToken(pasted === "" ? null : pasted);
              }}
              autoComplete="off"
            />
          </div>
          <p className="field__note">{t("review.connection.hint")}</p>
        </section>
      ) : null}

      {/*
        THE QUEUE, AND THE CASE IN A MODAL OVER IT.

        <p><strong>WHY THE CASE IS A MODAL AND NOT A SECOND PANE.</strong> The case
        carries a facts grid, a nominees list, a risk breakdown and three photographs, and
        it is taller than any pane. A pane would push the queue off the screen and the
        reviewer would lose the list they are working through; a modal puts the case on
        top of the queue, and closing it puts the reviewer back exactly where they were.
      */}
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

      {/*
        THE CASE. It is only mounted when a case is open, so the photographs of a case
        are not fetched until the reviewer asks for them.
      */}
      <Modal
        isOpen={selected !== null}
        onClose={() => setSelected(null)}
        title={t("review.detail.title")}
        size="wide"
      >
        {selected === null ? null : (
          <ReviewCaseDetail
            record={selected}
            reasonCodes={reasonCodes}
            onApprove={(comment) => void decide("APPROVE", null, comment)}
            onReject={(reasonCode, comment) =>
              void decide("REJECT", reasonCode, comment)
            }
            isSubmitting={isSubmitting}
            notice={notice}
            error={decisionError}
            riskScore={riskScore}
            riskIsLoading={riskIsLoading}
            riskError={riskError}
            canDecide={canDecide}
          />
        )}
      </Modal>

      <p className="text-xs text-ink-500">
        {reasonCodesFromServer
          ? t("review.detail.reasonCodesFromServer")
          : t("review.detail.reasonCodesFallback")}
      </p>
    </div>
  );
}

export default ReviewQueuePage;
