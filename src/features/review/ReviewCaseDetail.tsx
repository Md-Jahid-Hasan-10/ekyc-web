import { useState } from "react";
import { useTranslation } from "@/i18n";
import type { ReviewRecord } from "./reviewApi";
import { RequestDetailBody } from "./RequestDetailBody";
import type { RiskScore } from "./riskApi";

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
 *
 * <p><strong>AND THE FACTS LIVE IN {@link RequestDetailBody}.</strong> Everything that
 * describes the case — the customer's particulars, the account, the photographs, the
 * trail — is rendered by that component, so the review queue and the administrator's
 * console show the same case the same way. What is left here is the part that is
 * specific to this page: the DECISION.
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

  const [reasonCode, setReasonCode] = useState("");
  const [comment, setComment] = useState("");

  /**
   * Confirms and sends a rejection.
   */
  function reject(): void {
    if (reasonCode === "") {
      return;
    }

    // THE CONFIRMATION. A rejection closes the customer's case, and it cannot be
    // un-sent by clicking "approve" afterwards. So the browser asks first.
    const confirmed = window.confirm(
      t("review.detail.confirmReject", { code: reasonCode }),
    );
    if (!confirmed) {
      return;
    }

    onReject(reasonCode, comment);
  }

  return (
    <section
      className="flex flex-col gap-4"
      aria-label={t("review.detail.title")}
    >
      {/*
        THE CASE ITSELF — EVERY FACT ABOUT IT, IN CARDS.

        <p><strong>THE DETAIL IS SHOWN HERE AND DECIDED NEXT.</strong> The component
        that renders the case carries no decision of its own: what the reader may do with
        it is decided by the page that renders it, and by the server. The decision block
        follows, at the end, after everything the decision is made about.
      */}
      <RequestDetailBody
        record={record}
        riskScore={riskScore}
        riskIsLoading={riskIsLoading}
        riskError={riskError}
      />

      {/*
        THE DECISION.
      */}
      <section className="card">
        <div className="card__body">
          <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            {t("review.detail.decision")}
          </h3>

          {notice !== null ? (
            <div
              className={
                notice.ok ? "notice notice--success" : "notice notice--danger"
              }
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
            <div
              className="notice notice--danger"
              role="alert"
              aria-live="assertive"
            >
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
                <span className="field__label">
                  {t("review.detail.reasonCode")}
                </span>
                <select
                  className="field__control"
                  value={reasonCode}
                  onChange={(event) => setReasonCode(event.target.value)}
                  disabled={isSubmitting}
                >
                  <option value="">{t("review.detail.noReasonCode")}</option>
                  {reasonCodes.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="field__label">
                  {t("review.detail.comment")}
                </span>
                <textarea
                  className="field__control"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  rows={3}
                  disabled={isSubmitting}
                />
                <small className="field__note">
                  {t("review.detail.commentHint")}
                </small>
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
                  {t("review.detail.approve")}
                </button>
                <button
                  type="button"
                  className="btn btn--danger flex-1"
                  onClick={reject}
                  disabled={isSubmitting || reasonCode === ""}
                  data-shortcut="R"
                >
                  {t("review.detail.reject")}
                </button>
              </div>

              <p className="text-xs text-ink-500">
                {t("review.detail.shortcutHint", { approve: "A", reject: "R" })}
              </p>
            </>
          ) : (
            /*
          THE NOTE THAT REPLACES THE CONTROLS. An administrator reading a case should
          not be left wondering whether they are meant to decide it — they are not, and
          the page says so in as many words.
        */
            <p className="text-sm text-ink-600">
              {t("review.detail.readOnlyNote")}
            </p>
          )}
        </div>
      </section>
    </section>
  );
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
    if (typeof code === "string") {
      return `${code}: ${error.message}`;
    }
    return error.message;
  }
  return t("common.unknownError");
}
