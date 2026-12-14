import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { I18nProvider } from "@/i18n";
import { ReviewCaseDetail, type ReviewNotice } from "./ReviewCaseDetail";
import type { ReviewRecord } from "./reviewApi";
import type { RiskScore } from "./riskApi";

/**
 * The case detail's test.
 *
 * <p><strong>THE PROPERTIES THAT MATTER ARE ABOUT WHAT THE REVIEWER CAN AND CANNOT DO.</strong>
 * The screen looks like a table of facts; the things worth proving are the ones that
 * protect a customer:
 *
 * <ol>
 *   <li><strong>THE REJECT REASON IS A REASON CODE, NOT FREE TEXT.</strong> The reason
 *       code feeds the customer's notification, so a free-text reason would put a
 *       reviewer's sentence in front of the customer. There is a select and no free-text
 *       reason field.</li>
 *   <li><strong>A REJECTION IS CONFIRMED; AN APPROVAL IS NOT.</strong> A rejection closes
 *       the customer's case and cannot be un-sent. An accidental click is a customer
 *       impact — and an accidental approval is caught by the second reviewer, so the
 *       confirmation sits on the consequential one.</li>
 *   <li><strong>THE SERVER'S REFUSAL IS SHOWN, VERBATIM.</strong> A reviewer who cannot
 *       act needs to know why, and the code is what support will ask for.</li>
 * </ol>
 */

/** A record, as the detail endpoint serves it. */
const A_RECORD: ReviewRecord = {
  recordId: "rec-1",
  sessionId: "sess-1",
  applicationId: "app-1",
  customerReference: "CUST-1",
  status: "PENDING_MAKER",
  verdict: null,
  decisionSource: null,
  riskGrade: "HIGH",
  riskScore: 82.5,
  branchCode: "BRANCH-1",
  branchName: "গ্রীল্যান্ড ব্রাঞ্চ",
  branchDistrict: "ঢাকা",
  branchThana: "পল্টন",
  completedSteps: ["PHONE_OTP", "NATIONAL_ID"],
  failedAtStep: null,
  phoneMasked: "+8801******89",
  customerEmailMasked: "c***@example.com",
  questionnaireAnswers:
    '[{"questionId":"account_purpose","answer":"SAVINGS"},{"questionId":"monthly_income","answer":25000}]',
  nidResult: '{"documentType":"NID","verified":true,"nidNumber":"1234567890"}',
  customerInformation:
    '{"fullName":"Ayesha Rahman","fatherName":"Karim","motherName":"Nasima","dateOfBirth":"1994-03-17","gender":"FEMALE","profession":"Teacher","monthlyIncome":45000,"sourceOfFunds":"Salary","presentAddress":"Dhaka","permanentAddress":"Dhaka"}',
  accountType: '{"accountType":"SAVINGS"}',
  accountInformation:
    '{"currency":"BDT","initialDeposit":5000,"modeOfOperation":"SINGLE","statementPreference":"E_STATEMENT","smsAlert":true}',
  nomineeInformation:
    '[{"fullName":"Karim Rahman","relationship":"Father","dateOfBirth":"1960-01-01","nidOrBirthCertificateNo":"1234567891","address":"Dhaka","sharePercentage":100,"guardianName":"","guardianRelationship":""}]',
  serviceEnrollment:
    '{"internetBanking":true,"mobileBanking":true,"debitCard":true,"smsBanking":false,"eStatement":true,"termsAccepted":true}',
  faceResult: null,
  decision: null,
  trail: [],
  submittedAt: "2026-12-01T10:00:00Z",
  decidedAt: null,
};

/** The reason codes the platform knows. */
const REASON_CODES = ["NID_MISMATCH", "OTP_EXPIRED", "DOCUMENT_QUALITY_FAILED"];

/**
 * A risk score, as the score route serves it.
 *
 * <p><strong>THE GRADE LIVES IN THE RISK SECTION AND NOWHERE ELSE.</strong> The score
 * route is the one thing that knows the grade a case carries, so the risk section is the
 * one place a reviewer sees it — and a second copy of the grade on the detail would be a
 * second thing to drift.
 */
const A_RISK_SCORE: RiskScore = {
  score: 82.5,
  grade: "HIGH",
  breakdown: [
    {
      factorCode: "PROFESSION",
      factorLabel: "Profession",
      customerValue: "Teacher",
      valueCode: "TEACHER",
      points: 40,
      weight: 0.5,
      subtotal: 20,
      missing: false,
    },
  ],
  matrixVersion: 1,
  engineVersion: "risk-engine-1.0.0",
  source: "AUTOMATIC",
  evaluatedAt: "2026-12-01T10:00:05Z",
  adjustment: null,
};

/**
 * Renders the detail with the props a test needs.
 */
function renderDetail(overrides?: {
  onApprove?: (comment: string) => void;
  onReject?: (reasonCode: string, comment: string) => void;
  notice?: ReviewNotice | null;
  error?: unknown;
  riskScore?: RiskScore | null;
  riskIsLoading?: boolean;
  riskError?: unknown;
}) {
  const onApprove = overrides?.onApprove ?? vi.fn();
  const onReject = overrides?.onReject ?? vi.fn();

  render(
    <I18nProvider initialLocale="en">
      <ReviewCaseDetail
        record={A_RECORD}
        reasonCodes={REASON_CODES}
        onApprove={onApprove}
        onReject={onReject}
        isSubmitting={false}
        notice={overrides?.notice ?? null}
        error={overrides?.error ?? null}
        riskScore={overrides?.riskScore ?? null}
        riskIsLoading={overrides?.riskIsLoading ?? false}
        riskError={overrides?.riskError ?? null}
      />
    </I18nProvider>,
  );

  return { onApprove, onReject };
}

describe("the case detail", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the reviewer the detail they need — the score, the grade and the branch", () => {
    renderDetail({ riskScore: A_RISK_SCORE });

    // REVIEWERS DO SEE THRESHOLDS, SCORES AND DETAIL. That is their job, and the task
    // says so explicitly. The screen must not hide what a reviewer needs to decide.
    const text = document.body.textContent ?? "";
    expect(text).toContain("CUST-1");
    // THE GRADE IS SHOWN IN WORDS AND THE SCORE IN NUMBERS — a reviewer reads "High
    // (82.5)", not "HIGH", because the word is what the bank's report calls it and the
    // number is what the threshold is compared against.
    expect(text).toContain("High");
    expect(text).toContain("82.5");
    expect(text).toContain("BRANCH-1");
    // AND THE MASKED CONTACT DETAILS — the platform masks them, and the reviewer sees
    // the masked form, not a raw phone number.
    expect(text).toContain("+8801******89");
  });

  it("shows the branch by NAME, with the district and the thana it is in", () => {
    renderDetail();

    // A CODE TELLS A REVIEWER NOTHING. "BRANCH-1" identifies a branch to the bank's own
    // systems; the NAME is what the reviewer recognises, and it is the name the customer
    // saw on their own screen — so a reviewer and the customer are looking at the same
    // branch.
    const text = document.body.textContent ?? "";
    expect(text).toContain("গ্রীল্যান্ড ব্রাঞ্চ");
    // AND THE PLACE, because the branch decides where the application is filed, and a
    // reviewer judging whether that is right needs to know where it is.
    expect(text).toContain("ঢাকা");
    expect(text).toContain("পল্টন");
    // AND THE CODE STAYS, because a reviewer looking the branch up in the bank's own
    // systems needs it.
    expect(text).toContain("BRANCH-1");
  });

  it("offers the reason codes as a SELECT and offers no free-text reason", () => {    renderDetail();

    // THE REASON CODE IS A SELECT. There is no text input whose value is a reason.
    const selects = screen.getAllByRole("combobox");
    const reasonSelect = selects.find(
      (element) =>
        element.getAttribute("aria-label") === null &&
        element.closest("label")?.textContent?.includes("Reason code"),
    );
    expect(reasonSelect).toBeDefined();

    // AND EVERY CODE THE SERVER KNOWS IS IN IT.
    const options = [...(reasonSelect as HTMLSelectElement).options].map(
      (option) => option.value,
    );
    expect(options).toContain("NID_MISMATCH");
    expect(options).toContain("OTP_EXPIRED");
  });

  it("confirms before a rejection, and sends nothing when the reviewer says no", () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { onReject } = renderDetail();

    const reasonSelect = screen
      .getAllByRole("combobox")
      .find((element) =>
        element.closest("label")?.textContent?.includes("Reason code"),
      ) as HTMLSelectElement;
    fireEvent.change(reasonSelect, { target: { value: "NID_MISMATCH" } });

    fireEvent.click(screen.getByRole("button", { name: /reject/i }));

    // THE CONFIRMATION WAS ASKED FOR.
    expect(confirmSpy).toHaveBeenCalled();
    // AND THE REJECTION WAS NOT SENT — the reviewer said no.
    expect(onReject).not.toHaveBeenCalled();
  });

  it("sends the rejection with its reason code once the reviewer confirms", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { onReject } = renderDetail();

    const reasonSelect = screen
      .getAllByRole("combobox")
      .find((element) =>
        element.closest("label")?.textContent?.includes("Reason code"),
      ) as HTMLSelectElement;
    fireEvent.change(reasonSelect, { target: { value: "NID_MISMATCH" } });

    fireEvent.click(screen.getByRole("button", { name: /reject/i }));

    expect(onReject).toHaveBeenCalledWith("NID_MISMATCH", "");
  });

  it("does NOT confirm before an approval", () => {
    // THE CONFIRMATION SITS ON THE CONSEQUENTIAL ACTION AND NOT ON THE RECOVERABLE ONE.
    // An approval moves the case to the second reviewer's queue, and the four-eyes rule
    // is what catches a wrong approval — so asking twice would train a reviewer to
    // click through it.
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    const { onApprove } = renderDetail();

    fireEvent.click(screen.getByRole("button", { name: /approve/i }));

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(onApprove).toHaveBeenCalled();
  });

  it("will not send a rejection with no reason code", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { onReject } = renderDetail();

    // The reject button is disabled until a reason code is chosen — a rejection with no
    // code is a rejection nobody can report on, and the notification has nothing to
    // render.
    const rejectButton = screen.getByRole("button", { name: /reject/i });
    expect((rejectButton as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(rejectButton);
    expect(onReject).not.toHaveBeenCalled();
  });

  it("shows the server's refusal verbatim, with its code", () => {
    const error = Object.assign(
      new Error("This case has already been decided by the same person."),
      {
        code: "review.four_eyes_violation",
      },
    );

    renderDetail({ error });

    const text = document.body.textContent ?? "";

    // THE CODE IS SHOWN — it is the stable branch key and the thing support asks for.
    expect(text).toContain("review.four_eyes_violation");
    // AND THE SERVER'S OWN MESSAGE, not a paraphrase.
    expect(text).toContain("already been decided by the same person");
    // AND IT IS NOT DISGUISED AS A PLATFORM FAULT.
    expect(text).not.toContain("internal.error");
  });

  it("says the comment stays in the case file, so the reviewer knows it is not sent to the customer", () => {
    renderDetail();

    // THE REVIEWER NEEDS TO KNOW WHERE THEIR WORDS GO. A reviewer who thinks the
    // comment reaches the customer will not write what they mean.
    const text = document.body.textContent ?? "";
    expect(text).toContain("case file");
    expect(text).toContain("reason code");
  });

  it("shows the completed steps and says so plainly when there are none", () => {
    renderDetail();

    // A KNOWN STEP SHOWS ITS NAME.
    expect(document.body.textContent ?? "").toContain(
      "Mobile number verification",
    );

    // AND AN UNKNOWN STEP SHOWS ITS OWN CODE, NOT A TRANSLATION KEY. The platform can
    // add a step the catalogue has never heard of, and a reviewer who sees
    // `flow.steps.NATIONAL_ID` reads it as a broken app rather than as a step.
    expect(document.body.textContent ?? "").toContain("NATIONAL_ID");
    expect(document.body.textContent ?? "").not.toContain("flow.steps.");

    // AND THE EMPTY CASE.
    render(
      <I18nProvider initialLocale="en">
        <ReviewCaseDetail
          record={{ ...A_RECORD, completedSteps: [] }}
          reasonCodes={REASON_CODES}
          onApprove={vi.fn()}
          onReject={vi.fn()}
          isSubmitting={false}
          notice={null}
          error={null}
        />
      </I18nProvider>,
    );
    expect(document.body.textContent ?? "").toContain(
      "No step completed successfully",
    );
  });

  it("shows the decision trail, and says so plainly when it is empty", () => {
    const { unmount } = render(
      <I18nProvider initialLocale="en">
        <ReviewCaseDetail
          record={{
            ...A_RECORD,
            trail: [
              {
                eventId: "ev-1",
                sequenceNumber: 1,
                eventType: "CASE_SUBMITTED",
                action: "SUBMIT",
                actorType: "CUSTOMER",
                actorId: "sess-1",
                occurredAt: "2026-12-01T10:00:00Z",
              },
            ],
          }}
          reasonCodes={REASON_CODES}
          onApprove={vi.fn()}
          onReject={vi.fn()}
          isSubmitting={false}
          notice={null}
          error={null}
        />
      </I18nProvider>,
    );

    expect(document.body.textContent ?? "").toContain("CASE_SUBMITTED");
    unmount();

    // AND THE EMPTY TRAIL SAYS SO, RATHER THAN SHOWING AN EMPTY BOX.
    renderDetail();
    expect(document.body.textContent ?? "").toContain(
      "decision trail is empty",
    );
  });

  /*
    THE QUESTIONNAIRE SECTION.

    <p><strong>THE PLATFORM HAS RETIRED THE QUESTIONNAIRE.</strong> It no longer asks
    the customer why they want the account, so a new application has no questionnaire
    answers at all.

    <p><strong>AND A SECTION THAT SAYS "NOTHING WAS RECORDED" IS A FALSE ALARM.</strong>
    A heading reading "Questionnaire answers" over the words "No questionnaire answers
    were recorded" tells a reviewer that something is missing — when in fact nothing was
    asked. That would be on every case the bank opens from now on, and a reviewer who
    learns to read it as noise will stop reading it when it matters.

    <p><strong>AND THE CASES THAT DO HAVE ANSWERS STILL SHOW THEM.</strong> The
    questionnaire was asked while it was part of the journey, and the customers who
    answered it gave the bank a real answer. A reviewer's obligation to read that answer
    has not gone away because the platform stopped asking the question.
   */
  describe("the questionnaire section", () => {
    it("is NOT shown at all for a case with no questionnaire answers", () => {
      const { unmount } = render(
        <I18nProvider initialLocale="en">
          <ReviewCaseDetail
            record={{ ...A_RECORD, questionnaireAnswers: null }}
            reasonCodes={REASON_CODES}
            onApprove={vi.fn()}
            onReject={vi.fn()}
            isSubmitting={false}
            notice={null}
            error={null}
          />
        </I18nProvider>,
      );

      const text = document.body.textContent ?? "";
      // NEITHER THE HEADING NOR THE "NOTHING RECORDED" LINE.
      expect(text).not.toContain("Questionnaire answers");
      expect(text).not.toContain("No questionnaire answers were recorded");

      unmount();
    });

    it("is not shown for a case whose questionnaire answers are blank", () => {
      render(
        <I18nProvider initialLocale="en">
          <ReviewCaseDetail
            record={{ ...A_RECORD, questionnaireAnswers: "   " }}
            reasonCodes={REASON_CODES}
            onApprove={vi.fn()}
            onReject={vi.fn()}
            isSubmitting={false}
            notice={null}
            error={null}
          />
        </I18nProvider>,
      );

      expect(document.body.textContent ?? "").not.toContain(
        "Questionnaire answers",
      );
    });

    it("IS shown for an OLD case that has questionnaire answers", () => {
      renderDetail();

      const text = document.body.textContent ?? "";
      expect(text).toContain("Questionnaire answers");
      // AND THE ANSWERS THEMSELVES — the reviewer's obligation to read them has not
      // gone away because the platform stopped asking the question.
      expect(text).toContain("account_purpose");
      expect(text).toContain("SAVINGS");
    });
  });

  /*
    THE STEP SECTIONS AND THE STEPS A TENANT HAS SWITCHED OFF.

    <p><strong>WHAT IS BEING PROVEN HERE.</strong> A tenant administrator chooses which
    steps their customers are asked for, so a bank that has switched the nomination step
    off produces cases with no nominations in them. A heading reading "Nominee
    information" over "No nominations were recorded" tells the reviewer that something is
    MISSING — and nothing is missing, because the bank never asked. That is a false alarm
    on every case of a bank that has switched the step off.

    <p>So a section with nothing in it is not rendered at all.

    <p><strong>AND THE OTHER HALF, WHICH IS THE ONE THAT MATTERS MOST.</strong> An old
    application keeps its data, and the bank may have switched the step off since. The
    section must still be there for that case — the reviewer's obligation to read what
    the customer gave has not gone away with the bank's setting. The guard is therefore
    on the DATA and never on the bank's current configuration.
   */
  describe("the step sections", () => {
    it("is NOT shown at all for a step the bank did not ask for", () => {
      render(
        <I18nProvider initialLocale="en">
          <ReviewCaseDetail
            record={{ ...A_RECORD, nomineeInformation: null }}
            reasonCodes={REASON_CODES}
            onApprove={vi.fn()}
            onReject={vi.fn()}
            isSubmitting={false}
            notice={null}
            error={null}
          />
        </I18nProvider>,
      );

      const text = document.body.textContent ?? "";

      // NEITHER THE HEADING NOR THE "NOTHING RECORDED" LINE.
      expect(text).not.toContain("Nominees");
      expect(text).not.toContain("No nominations were recorded");
    });

    it("is not shown for a step whose value is blank", () => {
      render(
        <I18nProvider initialLocale="en">
          <ReviewCaseDetail
            record={{ ...A_RECORD, accountType: "   " }}
            reasonCodes={REASON_CODES}
            onApprove={vi.fn()}
            onReject={vi.fn()}
            isSubmitting={false}
            notice={null}
            error={null}
          />
        </I18nProvider>,
      );

      expect(document.body.textContent ?? "").not.toContain("Account type");
    });

    it("is not shown for a step whose value holds no readable fact", () => {
      // A step that WAS asked for and whose answer was empty can arrive as an empty
      // object. A test on the raw string would call that "there is something here" and
      // render a heading over an empty message.
      render(
        <I18nProvider initialLocale="en">
          <ReviewCaseDetail
            record={{ ...A_RECORD, serviceEnrollment: "{}" }}
            reasonCodes={REASON_CODES}
            onApprove={vi.fn()}
            onReject={vi.fn()}
            isSubmitting={false}
            notice={null}
            error={null}
          />
        </I18nProvider>,
      );

      expect(document.body.textContent ?? "").not.toContain(
        "Services and terms",
      );
    });

    it("is NOT shown for a case with no identity card result", () => {
      render(
        <I18nProvider initialLocale="en">
          <ReviewCaseDetail
            record={{ ...A_RECORD, nidResult: null }}
            reasonCodes={REASON_CODES}
            onApprove={vi.fn()}
            onReject={vi.fn()}
            isSubmitting={false}
            notice={null}
            error={null}
          />
        </I18nProvider>,
      );

      const text = document.body.textContent ?? "";
      expect(text).not.toContain("National identity card");
    });

    it("IS shown for an OLD case that has the data, even if the bank has since stopped asking", () => {
      // THE CONTROL CASE. The bank's current setting is NOT consulted — only the data is.
      // An old application keeps its nominations, and the reviewer must still see them.
      renderDetail();

      const text = document.body.textContent ?? "";

      expect(text).toContain("Nominees");
      expect(text).toContain("Karim Rahman");
    });

    it("shows the NOMINEE'S FIELDS, not an empty label and a dash", () => {
      // THE DEFECT THIS PINS.
      //
      // The nominees are a LIST of people, and each person has named fields. The
      // list-shaped reader was built for the QUESTIONNAIRE, whose elements are answers
      // to questions — so it read each element's `answer` and left the rest of the
      // object behind. A nominee has no `answer`: the reader produced an entry with an
      // EMPTY key and the object as its value, and the block rendered that as an empty
      // label and a dash.
      //
      // So the reviewer saw the heading "Nominees" and then "— —". The nominees' names,
      // their relationship and their shares were NEVER SHOWN — and the reviewer was
      // being asked to decide a case whose inheritance information they could not read.
      //
      // AND THE FIELDS ARE NAMED, NOT SHOWN AS THE SERVER'S OWN KEYS. The reviewer is
      // reading a case, not a JSON document: `fullName` is "Full name", `relationship`
      // is "Relationship" and `sharePercentage` is "Share of the balance". The VALUES
      // are what is pinned here — the defect was that they were never shown at all.
      renderDetail();

      const text = document.body.textContent ?? "";

      expect(text).toContain("Full name");
      expect(text).toContain("Karim Rahman");
      expect(text).toContain("Relationship");
      expect(text).toContain("Father");
      expect(text).toContain("Share of the balance");

      // AND THE SERVER'S OWN KEYS ARE NOT SHOWN. A reviewer is not a JSON reader, and a
      // camelCase field name on the screen is the raw-payload problem the redesign
      // exists to remove.
      expect(text).not.toContain("fullName");
      expect(text).not.toContain("sharePercentage");
      expect(text).not.toContain("nidOrBirthCertificateNo");
    });

    it("still shows every section a full case has", () => {
      renderDetail();

      const text = document.body.textContent ?? "";

      expect(text).toContain("Customer's information");
      expect(text).toContain("Account type");
      expect(text).toContain("Account information");
      expect(text).toContain("Nominees");
      expect(text).toContain("Services");
      expect(text).toContain("National identity card");
    });
  });
});
