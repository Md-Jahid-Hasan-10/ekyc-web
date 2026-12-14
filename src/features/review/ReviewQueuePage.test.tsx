import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { I18nProvider } from "@/i18n";
import { useStaffStore } from "@/stores/staffStore";
import { setStaffAccessToken } from "@/api/client";
import { ReviewQueuePage } from "./ReviewQueuePage";

/**
 * The reviewer queue's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The queue is the screen a reviewer
 * spends their day on, so the properties that matter are about their hands and their
 * eyes:
 *
 * <ol>
 *   <li><strong>THE SHORTCUTS WORK — AND NOT WHILE A FIELD HAS FOCUS.</strong> A
 *       reviewer works through a queue, so approve must be reachable without the mouse.
 *       But a reviewer typing "A" into the comment box must not approve the case: the
 *       shortcut is skipped while a field has focus.</li>
 *   <li><strong>THE EMPTY AND LOADING STATES SAY WHAT THEY MEAN.</strong> A blank
 *       panel is indistinguishable from a broken app.</li>
 *   <li><strong>THE SERVER'S REFUSAL IS SHOWN, NOT WORKED AROUND.</strong></li>
 *   <li><strong>THE QUEUE LOADS ON THE STAFF TOKEN ALONE.</strong> The page used to ask
 *       for the bank's API key as well, and without it the queue's load returned early —
 *       so the reviewer saw an empty table and no explanation.</li>
 * </ol>
 */

/**
 * A fetch stub that answers with the platform's envelope.
 */
function envelope(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => (name === "X-Correlation-Id" ? "req-1" : null),
    },
    json: () =>
      Promise.resolve({
        data,
        error: null,
        requestId: "req-1",
      }) as unknown as never,
  } as unknown as Response;
}

/**
 * A fetch stub that answers with an error envelope.
 */
function refusal(code: string, message: string, status = 409): Response {
  return {
    ok: false,
    status,
    headers: {
      get: (name: string) => (name === "X-Correlation-Id" ? "req-2" : null),
    },
    json: () =>
      Promise.resolve({
        data: null,
        error: { code, message, details: {} },
        requestId: "req-2",
      }) as unknown as never,
  } as unknown as Response;
}

/**
 * A stubbed {@code fetch}, typed so its recorded calls carry both arguments.
 *
 * <p><strong>WHY THE SIGNATURE SAYS TWO ARGUMENTS.</strong> A mock typed as
 * {@code (url: string) => ...} records a call as a ONE-length tuple, and every
 * assertion that reads {@code call[1]} — the request's headers and body — then fails
 * to type-check. So the mock's signature says what the client actually calls:
 * {@code fetch(url, init)}.
 */
type FetchStub = ReturnType<
  typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>
>;

/**
 * The calls a stubbed fetch recorded.
 */
function callsOf(mock: FetchStub): { url: string; init?: RequestInit }[] {
  return mock.mock.calls.map((call) => ({
    url: String(call[0]),
    init: call[1],
  }));
}

/** A record, as the list route serves it. */
const A_RECORD = {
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
  completedSteps: ["PHONE_OTP"],
  failedAtStep: null,
  phoneMasked: "+8801******89",
  customerEmailMasked: "c***@example.com",
  questionnaireAnswers: null,
  /*
    THE CARD AND THE SELFIE.

    <p><strong>WHY THE FIXTURE CARRIES BOTH.</strong> The photographs are what a maker
    opens a case for, and a case with no card result has no photographs at all — so a
    fixture without them exercises a page that has nothing to look at.
  */
  nidResult: JSON.stringify({
    status: "VERIFIED",
    checked: true,
    sides: [{ side: "FRONT" }, { side: "BACK" }],
  }),
  faceResult: JSON.stringify({ matched: true }),
  /*
    THE FIVE ACCOUNT-OPENING FACTS.

    <p><strong>WHY THEY ARE IN THE FIXTURE AND NOT LEFT ABSENT.</strong> A fixture that
    predates a field delivers UNDEFINED, not null — and a component that guards only
    against null falls through to a trim on undefined and takes the page down. So the
    fixture carries them, and the page is exercised against the shape it really gets.
  */
  customerInformation: JSON.stringify({
    fullName: "Ayesha Rahman",
    profession: "Teacher",
  }),
  accountType: JSON.stringify({ accountType: "SAVINGS" }),
  accountInformation: JSON.stringify({
    currency: "BDT",
    initialDeposit: 50000,
  }),
  nomineeInformation: JSON.stringify({
    nominees: [{ fullName: "Karim Rahman", sharePercentage: 100 }],
  }),
  serviceEnrollment: JSON.stringify({
    internetBanking: true,
    mobileBanking: true,
    debitCard: false,
    smsBanking: true,
    eStatement: true,
    termsAccepted: true,
  }),
  decision: null,
  trail: [],
  submittedAt: "2026-12-01T10:00:00Z",
  decidedAt: null,
};

/**
 * The risk score, as the score route serves it.
 *
 * <p><strong>THE RISK IS FETCHED WHEN A CASE IS OPENED.</strong> The list carries a grade
 * — one word, enough to sort by — and the score with its breakdown is read per case,
 * because a queue of two hundred cases does not need two hundred breakdowns.
 */
const A_RISK_SCORE = {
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
 * Answers the routes a reviewer drives the page through.
 *
 * <p><strong>THE RISK ROUTE IS ANSWERED, NOT FALLEN THROUGH.</strong> A stub that
 * answers every URL with the list envelope would hand the risk section a list payload —
 * and a section that trusted it would throw and blank the reviewer's screen. So the risk
 * route gets its own answer, exactly as the server gives it.
 *
 * @param url the requested URL
 * @returns the answer, or null when the caller has something else to say
 */
function answerFor(url: string): Response | null {
  const target = String(url);

  if (target.includes("/dashboard/v1/reviews/risk/")) {
    return envelope(A_RISK_SCORE);
  }
  if (target.includes("/dashboard/v1/reviews/records/rec-1")) {
    return envelope(A_RECORD);
  }
  return null;
}

/**
 * Renders the queue page.
 */
function renderQueue() {
  return render(
    <I18nProvider initialLocale="en">
      <ReviewQueuePage />
    </I18nProvider>,
  );
}

/**
 * SIGNS IN A REVIEWER WITH A ROLE.
 *
 * <p><strong>THE ROLE IS WHAT DECIDES THE QUEUE, SO THE TEST MUST SET ONE.</strong> The
 * page reads the reviewer's roles from the staff store — the same store the login page
 * fills in — and they decide which queue is fetched. A test that rendered the page with
 * no roles would be testing a user who is not a reviewer, whose queue is empty.
 *
 * @param roles the roles the reviewer holds
 */
function signIn(roles: string[] = ["MAKER"]): void {
  useStaffStore.getState().signIn({ email: "reviewer@bank.test", roles });
}

/**
 * Gives the case's dialog and the lightbox a real box each.
 *
 * <p><strong>WHY THE BOXES HAVE TO BE FAKED, AND WHY BOTH OF THEM.</strong> The
 * backdrop check is a click-position test: it measures the panel and asks whether the
 * click landed outside it. jsdom does not lay out, so it reports a box of zeroes for
 * everything — and a panel with no measurable box is treated as "not closable by a
 * backdrop click". So without these boxes the case's dialog would NEVER close on a
 * backdrop click, and the bug this file is about would be invisible: the test would
 * pass because the broken path was never reached, not because the code was right.
 *
 * <p>The case's dialog is the outer box and the lightbox the inner one, which is how
 * they nest on screen. A click at (900, 900) is outside both — and that is exactly
 * where the backdrop of a full-size lightbox sits.
 */
function giveBothDialogsABox(): void {
  const caseDialog = document.querySelector(
    'dialog[data-modal-role="detail"]',
  ) as HTMLDialogElement | null;

  if (caseDialog !== null) {
    caseDialog.getBoundingClientRect = (): DOMRect =>
      ({
        left: 100,
        top: 100,
        right: 700,
        bottom: 600,
        width: 600,
        height: 500,
        x: 100,
        y: 100,
        toJSON: () => ({}),
      }) as DOMRect;
  }

  const lightbox = document.querySelector(
    'dialog[data-modal-role="lightbox"]',
  ) as HTMLDialogElement | null;

  if (lightbox !== null) {
    lightbox.getBoundingClientRect = (): DOMRect =>
      ({
        left: 200,
        top: 200,
        right: 600,
        bottom: 500,
        width: 400,
        height: 300,
        x: 200,
        y: 200,
        toJSON: () => ({}),
      }) as DOMRect;
  }
}

/**
 * Lets the queue load.
 *
 * <p><strong>THERE IS NOTHING TO TYPE ANYMORE.</strong> The reviewer signed in, and the
 * API client holds the staff token from that sign-in — so the queue loads by itself. The
 * old helper pasted the bank's API key AND the staff token; both are gone.
 */
async function connect(): Promise<void> {
  await waitFor(() => {
    expect(globalThis.fetch).toHaveBeenCalled();
  });
}

describe("the reviewer queue", () => {
  beforeEach(() => {
    // THE REVIEWER IS SIGNED IN. The token is where the app puts it after a sign-in.
    setStaffAccessToken("staff-jwt");

    globalThis.fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    ) as unknown as typeof fetch;

    // THE OBJECT URL IS THE BROWSER'S, AND jsdom DOES NOT HAVE ONE. The photographs
    // are blobs, and the component turns each one into an object URL — so without
    // this the photographs never render, and a test about looking at a photograph
    // would be testing nothing.
    if (typeof URL.createObjectURL !== "function") {
      URL.createObjectURL = vi.fn(() => "blob:mock");
    }
    if (typeof URL.revokeObjectURL !== "function") {
      URL.revokeObjectURL = vi.fn();
    }

    // A SIGNED-IN REVIEWER. The page reads the roles from the staff store and they
    // decide which queue is fetched — see the signIn helper's javadoc.
    signIn(["MAKER"]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    useStaffStore.getState().signOut();
    setStaffAccessToken(null);
  });

  it("says plainly when there are no cases, rather than showing an empty panel", async () => {
    globalThis.fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [], page: { page: 0, size: 25, total: 0 } }),
    ) as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain(
        "There are no cases waiting for review",
      ),
    );
  });

  it("says plainly when the filter is too narrow, and says how to widen it", async () => {
    globalThis.fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      envelope({ records: [], page: { page: 0, size: 25, total: 0 } }),
    ) as unknown as typeof fetch;

    renderQueue();
    await connect();

    // NARROW THE LIST. A reviewer who filtered to HIGH risk and sees nothing needs to
    // know whether the queue is empty or the filter is.
    //
    // AND THE GRADE IS ONE THE PLATFORM KNOWS. The filter offers exactly LOW, MEDIUM
    // and HIGH — the contract's three — so 'CRITICAL' is not a choice, and asking for a
    // grade that does not exist would put a filter in front of a reviewer that the
    // server could never satisfy.
    const riskSelect = screen.getAllByLabelText(
      /Risk grade/i,
    )[0] as HTMLSelectElement;
    const options = Array.from(riskSelect.options).map(
      (option) => option.value,
    );
    expect(options).toContain("HIGH");
    expect(options).not.toContain("CRITICAL");

    fireEvent.change(riskSelect, { target: { value: "HIGH" } });

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain(
        "No case matches these filters",
      ),
    );
    expect(document.body.textContent ?? "").toContain("Clear them");
  });

  it("shows a loading state while the cases are on their way", async () => {
    // THE PROMISE IS HELD OPEN, so the loading state is on screen while the assertion
    // runs. A stub that resolves immediately would let the state pass by unnoticed.
    //
    // AND THE RELEASE HOLDER IS A REF, NOT A PLAIN VARIABLE. A variable assigned inside
    // a callback is narrowed away by the compiler — it cannot see that the callback runs
    // before the read — so `release?.()` fails to type-check and the workaround people
    // reach for is a cast. A ref carries the value past the narrowing.
    const release = { fn: null as null | (() => void) };
    globalThis.fetch = vi.fn(
      (_url: string, _init?: RequestInit) =>
        new Promise<Response>((resolve) => {
          release.fn = (): void => {
            resolve(
              envelope({
                records: [A_RECORD],
                page: { page: 0, size: 25, total: 1 },
              }),
            );
          };
        }),
    ) as unknown as typeof fetch;

    renderQueue();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("Loading cases"),
    );

    release.fn?.();
  });

  it("shows the account-opening facts, so the maker can judge the case", async () => {
    const fetchMock = vi.fn(
      async (url: string, _init?: RequestInit) =>
        answerFor(url) ??
        envelope({
          records: [A_RECORD],
          page: { page: 0, size: 25, total: 1 },
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("Customer reference"),
    );

    // A MAKER CANNOT JUDGE THE CASE WITHOUT THESE — the customer's particulars, the
    // kind of account, the money side, who inherits the balance and what services the
    // customer wants.
    const text = document.body.textContent ?? "";
    expect(text).toContain("Ayesha Rahman");
    expect(text).toContain("SAVINGS");
    expect(text).toContain("50000");
    expect(text).toContain("Karim Rahman");
    expect(text).toContain("Internet banking");
  });

  it("names the facts in plain words, not as the server's own field names", async () => {
    // THE DEFECT THIS PINS.
    //
    // The account-opening facts arrive as JSON objects whose keys are the server's field
    // names — `fullName`, `sharePercentage`, `nidOrBirthCertificateNo`. A reviewer
    // deciding whether to open an account is not a JSON reader, and a camelCase key on
    // the screen is a chance to misread the one field that mattered. So the facts are
    // named, and the server's own keys are not on the screen at all.
    const fetchMock = vi.fn(
      async (url: string, _init?: RequestInit) =>
        answerFor(url) ??
        envelope({
          records: [A_RECORD],
          page: { page: 0, size: 25, total: 1 },
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("Customer reference"),
    );

    const text = document.body.textContent ?? "";

    // THE FRIENDLY NAMES ARE THERE.
    expect(text).toContain("Full name");
    expect(text).toContain("Profession");
    expect(text).toContain("Initial deposit");
    expect(text).toContain("Share of the balance");

    // AND THE SERVER'S OWN KEYS ARE NOT.
    expect(text).not.toContain("fullName");
    expect(text).not.toContain("sharePercentage");
    expect(text).not.toContain("nidOrBirthCertificateNo");
    expect(text).not.toContain("initialDeposit");
  });

  it("approves with the keyboard, without the mouse", async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      const target = String(url);
      if (target.includes("/decision")) {
        return envelope({
          reviewId: "rev-1",
          verdict: "APPROVE",
          decisionSource: null,
          status: "PENDING_CHECKER",
          version: 2,
          decidedAt: "2026-12-07T10:00:00Z",
        });
      }
      return (
        answerFor(url) ??
        envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } })
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    // OPEN THE CASE. The shortcut approves the case the reviewer is LOOKING AT, and a
    // reviewer looking at nothing approves nothing.
    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("Customer reference"),
    );

    // AND THE SHORTCUT.
    fireEvent.keyDown(document, { key: "a" });

    await waitFor(() =>
      expect(
        callsOf(fetchMock).some((call) => call.url.includes("/decision")),
      ).toBe(true),
    );

    const decisionCall = callsOf(fetchMock).find((call) =>
      call.url.includes("/decision"),
    );
    const headers = (decisionCall?.init?.headers ?? {}) as Record<
      string,
      string
    >;
    expect(headers.Authorization).toBe("Bearer staff-jwt");

    const body = JSON.parse(String(decisionCall?.init?.body)) as Record<
      string,
      unknown
    >;
    expect(body.action).toBe("APPROVE");
  });

  it("does NOT approve when the reviewer is typing in a field", async () => {
    // A REVIEWER TYPING "A" INTO THE COMMENT BOX MUST NOT APPROVE THE CASE. The
    // shortcut is for the mouse-free case, and a comment box is not that.
    const fetchMock = vi.fn(
      async (url: string, _init?: RequestInit) =>
        answerFor(url) ??
        envelope({
          records: [A_RECORD],
          page: { page: 0, size: 25, total: 1 },
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));
    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("Customer reference"),
    );

    const commentBox = document.querySelector(
      "textarea",
    ) as HTMLTextAreaElement;
    fireEvent.keyDown(commentBox, { key: "a" });

    // AND NOTHING WAS SENT.
    expect(
      callsOf(fetchMock).some((call) => call.url.includes("/decision")),
    ).toBe(false);
  });

  it("shows the server's refusal when the decision is refused, and does not pretend it worked", async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      const target = String(url);
      if (target.includes("/decision")) {
        return refusal(
          "review.four_eyes_violation",
          "This case has already been decided by the same person.",
        );
      }
      if (target.includes("/dashboard/v1/reviews/records/rec-1")) {
        return envelope(A_RECORD);
      }
      return (
        answerFor(url) ??
        envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } })
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));
    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("Customer reference"),
    );

    fireEvent.keyDown(document, { key: "a" });

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain(
        "review.four_eyes_violation",
      ),
    );

    const text = document.body.textContent ?? "";
    // THE SERVER'S OWN MESSAGE, not a paraphrase.
    expect(text).toContain("already been decided by the same person");
    // AND NO FALSE SUCCESS. The page does not claim the case was approved.
    expect(text).not.toContain("Approved. The case is now");
  });

  it("never puts the reviewer identity in the decision body", async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      const target = String(url);
      if (target.includes("/decision")) {
        return envelope({ status: "ACCEPTED", version: 3 });
      }
      return (
        answerFor(url) ??
        envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } })
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));
    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("Customer reference"),
    );

    fireEvent.keyDown(document, { key: "a" });

    await waitFor(() =>
      expect(
        callsOf(fetchMock).some((call) => call.url.includes("/decision")),
      ).toBe(true),
    );

    const decisionCall = callsOf(fetchMock).find((call) =>
      call.url.includes("/decision"),
    );
    const body = JSON.parse(String(decisionCall?.init?.body)) as Record<
      string,
      unknown
    >;

    expect(Object.keys(body)).not.toContain("reviewerId");
    expect(Object.keys(body)).not.toContain("actorId");
    expect(Object.keys(body)).not.toContain("userId");
  });

  it("sends every filter to the server rather than filtering what it fetched", async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    const branchInput = screen.getAllByLabelText(
      /Branch/i,
    )[0] as HTMLInputElement;
    fireEvent.change(branchInput, { target: { value: "BRANCH-9" } });

    await waitFor(() => {
      const urls = callsOf(fetchMock).map((call) => call.url);
      expect(urls.some((url) => url.includes("branchCode=BRANCH-9"))).toBe(
        true,
      );
    });
  });

  // THE QUEUE A REVIEWER SEES IS THE QUEUE THEIR ROLE WORKS.
  //
  // A maker works the maker queue and a checker works the checker queue. They are two
  // different JOBS — the first pair of eyes and the second — and a reviewer's own staff
  // role says which job they hold.
  //
  // Each test below names a BREAK: the change that would make it go red. A test that
  // cannot fail is not testing the thing it names.
  // ---------------------------------------------------------------------------

  it("asks for the MAKER queue only, when the reviewer is a maker", async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    signIn(["MAKER"]);
    renderQueue();
    await connect();

    await waitFor(() => {
      const urls = callsOf(fetchMock).map((call) => call.url);
      expect(urls.some((url) => url.includes("status=PENDING_MAKER"))).toBe(
        true,
      );
    });

    // THE BREAK: fetching both queues again — which is what the code did before the
    // role was consulted.
    const urls = callsOf(fetchMock).map((call) => call.url);
    expect(urls.some((url) => url.includes("status=PENDING_CHECKER"))).toBe(
      false,
    );
  });

  it("asks for the CHECKER queue only, when the reviewer is a checker", async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    signIn(["CHECKER"]);
    renderQueue();
    await connect();

    await waitFor(() => {
      const urls = callsOf(fetchMock).map((call) => call.url);
      expect(urls.some((url) => url.includes("status=PENDING_CHECKER"))).toBe(
        true,
      );
    });

    // THE BREAK: the maker queue being fetched as well.
    const urls = callsOf(fetchMock).map((call) => call.url);
    expect(urls.some((url) => url.includes("status=PENDING_MAKER"))).toBe(
      false,
    );
  });

  it("does not fetch the maker queue for a checker who FILTERS to it", async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    signIn(["CHECKER"]);
    renderQueue();
    await connect();

    const statusSelect = screen.getAllByLabelText(
      /Status/i,
    )[0] as HTMLSelectElement;
    fireEvent.change(statusSelect, { target: { value: "PENDING_MAKER" } });

    // THE BREAK: the filter widening the authority — the maker queue being fetched for
    // a checker. A request cannot widen an authority, so the fetch must not happen at
    // all: asking the server for a queue the reviewer may not see and then hiding the
    // rows would still have fetched them.
    await waitFor(() => {
      const urls = callsOf(fetchMock).map((call) => call.url);
      expect(urls.some((url) => url.includes("status=PENDING_MAKER"))).toBe(
        false,
      );
    });
  });

  it("offers a checker only the checker queue in the status filter", async () => {
    signIn(["CHECKER"]);
    renderQueue();
    await connect();

    const statusSelect = screen.getAllByLabelText(
      /Status/i,
    )[0] as HTMLSelectElement;
    const options = Array.from(statusSelect.options).map(
      (option) => option.value,
    );

    // THE BREAK: the maker queue appearing in the dropdown — which is what it did
    // before the filter was role-aware.
    expect(options).toContain("PENDING_CHECKER");
    expect(options).not.toContain("PENDING_MAKER");
  });

  it("still offers a checker the DECIDED states, which are history and not queues", async () => {
    signIn(["CHECKER"]);
    renderQueue();
    await connect();

    const statusSelect = screen.getAllByLabelText(
      /Status/i,
    )[0] as HTMLSelectElement;
    const options = Array.from(statusSelect.options).map(
      (option) => option.value,
    );

    // THE BREAK: the decided states being filtered out along with the maker queue. They
    // are not queues — a decided case is history, and history belongs to everybody.
    expect(options).toContain("ACCEPTED");
    expect(options).toContain("REJECTED");
  });

  it("fetches BOTH queues for an admin, who may work either", async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    signIn(["TENANT_ADMIN"]);
    renderQueue();
    await connect();

    await waitFor(() => {
      const urls = callsOf(fetchMock).map((call) => call.url);
      expect(urls.some((url) => url.includes("status=PENDING_MAKER"))).toBe(
        true,
      );
      expect(urls.some((url) => url.includes("status=PENDING_CHECKER"))).toBe(
        true,
      );
    });
  });

  it("BREAK: shows NO approve and NO reject button to an ADMINISTRATOR", async () => {
    const fetchMock = vi.fn(
      async (url: string) =>
        answerFor(url) ??
        envelope({
          records: [A_RECORD],
          page: { page: 0, size: 25, total: 1 },
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // AN ADMINISTRATOR. They are staff, and they may open the queue — but the server
    // refuses a decision from them with a 403, because an administrator may VIEW a
    // request and may not DECIDE one.
    signIn(["TENANT_ADMIN"]);
    renderQueue();
    await connect();

    await waitFor(() => {
      expect(screen.getByText("CUST-1")).toBeTruthy();
    });

    // Open the case so the detail panel is on screen too.
    fireEvent.click(screen.getByText("CUST-1"));

    await waitFor(() => {
      expect(screen.getByText(/may not approve or reject/i)).toBeTruthy();
    });

    // THE CONTROLS ARE ABSENT. The server's 403 is the enforcement; this is the page
    // agreeing with it rather than offering an action the reader does not have.
    //
    // <p><strong>THE ASSERTIONS ARE BY TEXT, NOT BY ROLE.</strong> The reject button is
    // disabled until a reason code is chosen, and a disabled button is out of the
    // accessibility tree — so a {@code queryByRole} for it would return null whether the
    // button was there or not, and the assertion would pass for the wrong reason.
    expect(screen.queryByText("Approve")).toBeNull();
    expect(screen.queryByText("Reject")).toBeNull();
    expect(screen.queryByLabelText("Reason code")).toBeNull();
    expect(screen.queryByLabelText("Comment")).toBeNull();
  });

  it("BREAK: a MAKER still sees the approve and reject buttons", async () => {
    const fetchMock = vi.fn(
      async (url: string) =>
        answerFor(url) ??
        envelope({
          records: [A_RECORD],
          page: { page: 0, size: 25, total: 1 },
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    signIn(["MAKER"]);
    renderQueue();
    await connect();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "CUST-1" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /approve/i })).toBeTruthy();
    });
    // THE REJECT BUTTON IS DISABLED UNTIL A REASON CODE IS CHOSEN, AND A DISABLED
    // BUTTON IS OUT OF THE ACCESSIBILITY TREE — so it is found BY TEXT, which does not
    // care whether the control is currently enabled. What matters is that it EXISTS.
    expect(screen.getByText("Reject")).toBeTruthy();
    expect(screen.getByText("Approve")).toBeTruthy();
  });

  it("asks for NO bank credential at all — the reviewer's own token is enough", async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    // THE API KEY FIELD IS GONE. An API key names a BANK and is a machine credential
    // for the bank's own server — it has no business in a person's browser, and its
    // absence used to leave the queue permanently empty with no explanation.
    expect(screen.queryByLabelText(/API key/i)).toBeNull();
    expect(screen.queryByLabelText(/bank/i)).toBeNull();

    // AND NO REQUEST CARRIES ONE.
    const headers = callsOf(fetchMock).map(
      (call) => (call.init?.headers ?? {}) as Record<string, string>,
    );
    expect(headers.every((sent) => sent["X-API-Key"] === undefined)).toBe(true);
    expect(
      headers.every((sent) => sent.Authorization === "Bearer staff-jwt"),
    ).toBe(true);
  });

  it("loads the queue over the REVIEWER'S route, not the bank's", async () => {
    const fetchMock = vi.fn(async () =>
      envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    const urls = callsOf(fetchMock).map((call) => call.url);

    // THE LIST ROUTE IS THE REVIEWER'S.
    const listUrls = urls.filter((url) => url.includes("/records"));
    expect(listUrls.length).toBeGreaterThan(0);
    expect(
      listUrls.every((url) => url.includes("/dashboard/v1/reviews/records")),
    ).toBe(true);

    // AND NO CALL GOES TO THE BANK'S ROUTE AT ALL.
    expect(urls.some((url) => url.includes("/api/v1/kyc-records"))).toBe(false);
  });

  it("asks for a token only when the browser has lost the one from the sign-in", async () => {
    // A REFRESH LOSES THE TOKEN, because a token on disk is a token on a shared
    // machine's disk. The page says so and offers a field — rather than showing an
    // empty queue with no explanation, which is what the missing API key used to do.
    setStaffAccessToken(null);

    renderQueue();

    await waitFor(() => {
      expect(screen.getByLabelText(/staff token/i)).toBeTruthy();
    });
    expect(document.body.textContent ?? "").toContain("Sign in again");
  });

  // THE CASE IS A MODAL OVER THE QUEUE.
  //
  // The case carries a facts grid, a nominees list, a risk breakdown and three
  // photographs, and it is taller than any pane. A pane would push the queue off the
  // screen and the reviewer would lose the list they are working through; a modal puts
  // the case on top of the queue, and closing it puts the reviewer back exactly where
  // they were.
  // ---------------------------------------------------------------------------

  it("shows the case in a MODAL, and the queue behind it", async () => {
    const fetchMock = vi.fn(
      async (url: string, _init?: RequestInit) =>
        answerFor(url) ??
        envelope({
          records: [A_RECORD],
          page: { page: 0, size: 25, total: 1 },
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );

    // THE CASE IS NOT OPEN YET. The dialog element is always on the page — it is the
    // BROWSER that decides whether it is shown — so the question is whether it is
    // OPEN. And nothing about the case is rendered until the reviewer opens it: in
    // particular the photographs are not fetched.
    expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(false);
    expect(document.body.textContent ?? "").not.toContain("Customer reference");
    expect(
      callsOf(fetchMock).some((call) => call.url.includes("/images/")),
    ).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));

    await waitFor(() => {
      expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(true);
    });

    // AND THE QUEUE IS STILL THERE BEHIND IT. The reviewer is working a queue, and
    // the queue must not vanish while a case is open.
    expect(screen.getByRole("button", { name: "CUST-1" })).toBeTruthy();
    expect(document.body.textContent ?? "").toContain("Customer reference");
  });

  it("closes the modal and leaves the queue exactly as it was", async () => {
    const fetchMock = vi.fn(
      async (url: string, _init?: RequestInit) =>
        answerFor(url) ??
        envelope({
          records: [A_RECORD],
          page: { page: 0, size: 25, total: 1 },
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));

    await waitFor(() => {
      expect(document.querySelector("dialog")).not.toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    await waitFor(() => {
      expect(document.body.textContent ?? "").not.toContain(
        "Customer reference",
      );
    });

    // AND THE QUEUE IS STILL WORKABLE.
    expect(screen.getByRole("button", { name: "CUST-1" })).toBeTruthy();
  });

  it("does NOT approve a case that is not open", async () => {
    // THE BREAK: the shortcut approves whatever case is on screen — and with no case
    // open there is nothing to approve. A reviewer who presses "A" while reading the
    // queue has not asked for anything, and a case they have not opened must not be
    // decided.
    const fetchMock = vi.fn(
      async (url: string, _init?: RequestInit) =>
        answerFor(url) ??
        envelope({
          records: [A_RECORD],
          page: { page: 0, size: 25, total: 1 },
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );

    // THE SHORTCUT, WITH NO CASE OPEN.
    fireEvent.keyDown(document, { key: "a" });

    expect(
      callsOf(fetchMock).some((call) => call.url.includes("/decision")),
    ).toBe(false);
  });

  it("does NOT approve the case when the lightbox is open over it", async () => {
    // A REVIEWER LOOKING AT AN ENLARGED FACE IS NOT DECIDING ABOUT IT. The approve
    // and reject shortcuts are bound to the DOCUMENT, so they fire wherever the focus
    // is — and the lightbox is a dialog inside the case's modal. Without the check, a
    // reviewer pressing "A" to dismiss something would approve a case.
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      const target = String(url);
      if (target.includes("/images/")) {
        return {
          ok: true,
          status: 200,
          headers: {
            get: (name: string) =>
              name === "X-Correlation-Id" ? "req-1" : null,
          },
          blob: () =>
            Promise.resolve(new Blob(["bytes"], { type: "image/jpeg" })),
          json: () =>
            Promise.resolve({ data: null, error: null, requestId: "req-1" }),
        } as unknown as Response;
      }
      return (
        answerFor(url) ??
        envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } })
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));

    await waitFor(() => {
      expect(document.body.textContent ?? "").toContain("Customer reference");
    });

    // THE PHOTOGRAPHS LOAD WITH THE CASE, AND THE REVIEWER ENLARGES ONE.
    await waitFor(() => {
      expect(screen.getByAltText("Selfie")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Selfie/i }));

    await waitFor(() => {
      const lightbox = document.querySelector(
        'dialog[data-modal-role="lightbox"]',
      );
      expect(lightbox).not.toBeNull();
      expect(lightbox?.hasAttribute("open")).toBe(true);
    });

    // AND THE SHORTCUT DOES NOTHING.
    fireEvent.keyDown(document, { key: "a" });

    expect(
      callsOf(fetchMock).some((call) => call.url.includes("/decision")),
    ).toBe(false);
  });

  // THE LIGHTBOX IS A DIALOG INSIDE THE CASE'S DIALOG.
  //
  // The photographs are enlarged in a lightbox that is rendered inside the case
  // detail's modal. So the lightbox's close button, its Escape key and its backdrop
  // click all reach the case's own handlers as they bubble up — and the case would
  // close along with the photograph. A reviewer who dismisses an enlarged face is
  // going BACK to the case, and a case that vanished with the photograph would lose
  // the reviewer their place in the queue.
  // ---------------------------------------------------------------------------

  it("closes ONLY the photograph when the lightbox's close button is pressed", async () => {
    // THE BREAK: the lightbox's close button closes the case as well. The reviewer
    // clicks the X on an enlarged face and the whole case goes with it.
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (String(url).includes("/images/")) {
        return {
          ok: true,
          status: 200,
          headers: {
            get: (name: string) =>
              name === "X-Correlation-Id" ? "req-1" : null,
          },
          blob: () =>
            Promise.resolve(new Blob(["bytes"], { type: "image/jpeg" })),
          json: () =>
            Promise.resolve({ data: null, error: null, requestId: "req-1" }),
        } as unknown as Response;
      }
      return (
        answerFor(url) ??
        envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } })
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));

    await waitFor(() => {
      expect(screen.getByAltText("Selfie")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Selfie/i }));

    await waitFor(() => {
      const lightbox = document.querySelector(
        'dialog[data-modal-role="lightbox"]',
      );
      expect(lightbox?.hasAttribute("open")).toBe(true);
    });

    // THE LIGHTBOX'S OWN CLOSE BUTTON. There are two "Close" buttons on the page —
    // the case's and the lightbox's — and the lightbox's is the later one in the DOM,
    // because it is nested inside the case's panel.
    giveBothDialogsABox();
    const closeButtons = screen.getAllByRole("button", { name: "Close" });
    fireEvent.click(closeButtons[closeButtons.length - 1] as HTMLElement);

    await waitFor(() => {
      const lightbox = document.querySelector(
        'dialog[data-modal-role="lightbox"]',
      );
      expect(lightbox?.hasAttribute("open")).toBe(false);
    });

    // AND THE CASE IS STILL THERE. The reviewer closed a photograph, not a case.
    expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(true);
    expect(document.body.textContent ?? "").toContain("Customer reference");
  });

  it("closes ONLY the photograph when the lightbox's backdrop is clicked", async () => {
    // THE BREAK: the lightbox's backdrop click bubbles up to the case's own backdrop
    // handler, and the case measures its own panel — which the click is also outside
    // of. So one click on the backdrop closes the photograph AND the case.
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (String(url).includes("/images/")) {
        return {
          ok: true,
          status: 200,
          headers: {
            get: (name: string) =>
              name === "X-Correlation-Id" ? "req-1" : null,
          },
          blob: () =>
            Promise.resolve(new Blob(["bytes"], { type: "image/jpeg" })),
          json: () =>
            Promise.resolve({ data: null, error: null, requestId: "req-1" }),
        } as unknown as Response;
      }
      return (
        answerFor(url) ??
        envelope({ records: [A_RECORD], page: { page: 0, size: 25, total: 1 } })
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    renderQueue();
    await connect();

    await waitFor(() =>
      expect(document.body.textContent ?? "").toContain("CUST-1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "CUST-1" }));

    await waitFor(() => {
      expect(screen.getByAltText("Selfie")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Selfie/i }));

    await waitFor(() => {
      const lightbox = document.querySelector(
        'dialog[data-modal-role="lightbox"]',
      );
      expect(lightbox?.hasAttribute("open")).toBe(true);
    });

    // THE CLICK IS ON THE LIGHTBOX'S BACKDROP. The lightbox is given a box so that
    // the click is genuinely outside it, and the click is placed far enough out that
    // it is outside the CASE's panel too — which is exactly where the backdrop of a
    // full-size lightbox sits.
    giveBothDialogsABox();

    const lightbox = document.querySelector(
      'dialog[data-modal-role="lightbox"]',
    ) as HTMLDialogElement;

    fireEvent.click(lightbox, { clientX: 900, clientY: 900 });

    await waitFor(() => {
      expect(lightbox.hasAttribute("open")).toBe(false);
    });

    // AND THE CASE IS STILL THERE.
    expect(document.querySelector("dialog")?.hasAttribute("open")).toBe(true);
    expect(document.body.textContent ?? "").toContain("Customer reference");
  });
});
