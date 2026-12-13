import { expect, test, type Page } from '@playwright/test';
import { switchToBangla } from './locale';

/**
 * The customer journey, in a browser.
 *
 * <p><strong>WHY THIS IS A SEPARATE SUITE FROM THE SMOKE ONE.</strong> The smoke suite
 * asks "does the app boot?" — that it does. This suite asks "can a customer get all the
 * way through the journey?", which is the thing MASTER.md 8.17 asks for and the thing no
 * other test in the repo can answer. The unit tests render components in isolation; the
 * API integration tests talk to the server without a browser. Only a browser can catch the
 * class of defect where the pieces are each correct and the sequence is not — a step
 * that never appears because the pointer is off by one, a form that submits to the wrong
 * endpoint, a screen the customer cannot leave.
 *
 * <p><strong>WHY THE API IS SCRIPTED RATHER THAN REAL.</strong> The server's
 * {@code /verify/v1/*} endpoints do not exist yet — the API has no controllers at all. A
 * test that pointed at the real server would fail for a reason that has nothing to do
 * with the client, and a suite that is red for an unrelated reason is a suite people
 * stop running.
 *
 * <p>So the responses are scripted here, and the test drives the REAL client, the REAL
 * stores, the REAL router and the REAL components. What is under test is the frontend's
 * half of the contract: that the app asks the server for the step list, that it renders
 * the step the server named, that it posts to the generic endpoint with the field name
 * the server expects, and that it reaches the submit screen and submits.
 *
 * <p><strong>AND THE SCRIPT SPEAKS THE SERVER'S VOCABULARY, NOT THE CLIENT'S.</strong>
 * This is the load-bearing detail, and it was wrong before. The script used to answer
 * with the CLIENT's field names — {@code enabledSteps}, {@code nextStep}, {@code passed},
 * {@code type}, {@code index} — so the client read its own names back and never had to
 * translate anything. The real server sends its own names, and when the two vocabularies
 * drifted apart the customer saw an empty journey with no error anywhere.
 *
 * <p>The gap was invisible to every suite precisely BECAUSE the script was written in the
 * client's shape: the client was never asked to read a real server's answer. So the
 * script now sends the server's shape — {@code enabled}, {@code completed}, {@code next},
 * {@code stepType}, {@code position}, {@code status} — and the client's own mapping at the
 * API boundary does the rest. If the server's vocabulary and the client's drift apart
 * again, THIS suite fails, because it now exercises the translation rather than
 * assuming it.
 *
 * <p>When the server's endpoints land, this suite keeps its value — it becomes a fast
 * client-side regression net that does not need the database — and the end-to-end proof
 * moves to task 9.14, which is where MASTER.md puts the scenario suite.
 */

/**
 * The steps the scripted server offers.
 *
 * <p><strong>WHY THE LIST IS WRITTEN OUT HERE AND NOT IMPORTED.</strong> The point of
 * the test is that the CLIENT renders the server's list. If the list came from the
 * client's own registry, the test would be checking the registry against itself. So the
 * list here is written as the server would send it.
 *
 * <p><strong>WHY THESE THREE STEPS.</strong> They are the steps a customer can complete
 * in a browser without a camera, so the journey can genuinely reach the end. The camera
 * steps — document capture, liveness, face match — are the subject of their own tests,
 * and faking a camera feed to get past them would test the fake, not the app.
 *
 * <p><strong>WHY THE BRANCH STEP CARRIES A CONFIG.</strong> It did not, and that was the
 * bug: the step was listed with no config at all, so the client read no mode, no
 * branches, and no fixed branch, and fell back to BANK_FIXED with nothing to show. The
 * step then rendered neither a radio list nor a read-only textbox, and the test sat on
 * a locator that could never match until it timed out. This is the failure the CI
 * pipeline reported for days — a locator.fill timeout at line 281 — and it was never
 * the component's fault. The client cannot invent a branch list; the server names the
 * mode and the branches, and the client renders what it is given. A mock that omits
 * the config tests a branch step that cannot exist in production.
 *
 * <p><strong>AND THE STEPS ARE IN THE SERVER'S VOCABULARY.</strong> {@code stepType} and
 * {@code position}, not {@code type} and {@code index}; the completion is the server's
 * five-value {@code status}, not a boolean. The client's own mapping at the API boundary
 * reads these and produces the shape the app works with — so this suite exercises the
 * translation instead of assuming it.
 */
const SERVER_STEPS = [
  { stepType: 'PHONE_OTP', position: 0, status: 'PENDING', completed: false },
  {
    stepType: 'BRANCH_DETAILS',
    position: 1,
    status: 'PENDING',
    completed: false,
    config: {
      mode: 'CUSTOMER_SELECT',
      branches: [
        { id: 'BRANCH-001', name: 'ঢাকা বিভাগীয় শাখা', nameEn: 'Dhaka Division', district: 'ঢাকা' },
        { id: 'BRANCH-002', name: 'চট্টগ্রাম বিভাগীয় শাখা', nameEn: 'Chattogram Division', district: 'চট্টগ্রাম' },
      ],
    },
  },
];

/**
 * The session state, for a given point in the journey.
 *
 * <p><strong>IN THE SERVER'S VOCABULARY.</strong> The step lists are {@code enabled} and
 * {@code completed}, the next step is {@code next}, and a step names itself with
 * {@code stepType} and {@code position}. The client's mapping at the API boundary
 * translates all of it.
 */
interface ScriptedSession {
  /**
   * The step the server says is next, or null when the journey is finished.
   *
   * The `config` is the step's configuration, as the server sends it — it is
   * what the client renders the step FROM. A step with no config is a step the
   * client has nothing to draw, which is why BRANCH_DETAILS carries one.
   */
  next: {
    stepType: string;
    position: number;
    completed: boolean;
    config?: Record<string, unknown>;
  } | null;
  /** The steps the customer has completed. */
  completed: string[];
  /** The session's status. */
  status: string;
}

/**
 * Wraps a payload in the API's response envelope.
 */
function envelope(data: unknown): { data: unknown; error: null; requestId: string } {
  return { data, error: null, requestId: 'e2e-request-id' };
}

/**
 * Scripts the API for a journey.
 *
 * <p>The state advances as the customer completes steps, so the server's answers are
 * consistent with what the customer has done — the same way the real server's are.
 */
interface ScriptedApi {
  /** The steps the customer has completed so far. */
  readonly completed: string[];
  /** Whether the application has been submitted. */
  readonly submitted: boolean;
  /** The calls the client made, in order. */
  readonly calls: Array<{ method: string; path: string; body: unknown }>;
}

async function scriptApi(page: Page): Promise<ScriptedApi> {
  const state: ScriptedApi = {
    completed: [],
    submitted: false,
    calls: [],
  };

  const sessionState = (): ScriptedSession => {
    /*
      The status, once the application has been submitted, is the contract's
      PENDING_MAKER — a submitted application is one waiting for a maker to review it.
      The client reads THAT status to tell "the customer finished and may submit" apart
      from "the customer submitted", so a mock that always said IN_PROGRESS would leave
      the client showing the review screen forever after a successful submission.
     */
    const status = state.submitted ? 'PENDING_MAKER' : 'IN_PROGRESS';

    const nextIndex = SERVER_STEPS.findIndex(
      (step) => !state.completed.includes(step.stepType),
    );

    if (nextIndex === -1) {
      // Every step is done. The server names no next step — which is the signal that
      // the customer may now submit.
      return { next: null, completed: [...state.completed], status };
    }

    const next = SERVER_STEPS[nextIndex];
    return {
      next: next !== undefined ? { ...next } : null,
      completed: [...state.completed],
      status,
    };
  };

  await page.route('**/api/v1/sessions/exchange', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    let body: unknown = null;
    const raw = request.postData();
    if (raw !== null && raw !== '') {
      try {
        body = JSON.parse(raw);
      } catch {
        body = raw;
      }
    }

    state.calls.push({ method, path, body });

    // The handoff — the code for a session token.
    //
    // THE ROUTE IS THE SERVER'S REAL ROUTE, AND THE BODY IS THE SERVER'S REAL SHAPE.
    //
    // This spec used to mock `**/verify/v1/**` and answer `/verify/v1/handoff` — a
    // route the server NEVER IMPLEMENTED. The client's real route is
    // `POST /api/v1/sessions/exchange`. Because the mock intercepted the request
    // before it left the browser, the client's call to a non-existent route was
    // invisible here — the mock answered it happily. That is how a broken handoff
    // shipped: the e2e suite mocked the defect.
    //
    // The body is nested under `session` because the server nests it: the token is a
    // SIBLING of the session, not a field of it.
    if (path === '/api/v1/sessions/exchange') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            sessionToken: 'session-token-e2e',
            session: {
              sessionId: 'session-e2e-1',
              customerReference: 'REF-E2E-001',
              status: 'IN_PROGRESS',
              currentStep: null,
              currentStepIndex: 0,
            },
            phoneLastDigits: '5678',
          }),
        ),
      });
      return;
    }

    // Anything else on this route is a call the client made that this script does not
    // model. The exchange is one route, and this is the only one on it.
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({
        data: null,
        error: { code: 'NOT_FOUND', message: 'no such endpoint' },
        requestId: 'e2e-request-id',
      }),
    });
  });

  // The rest of the hosted flow's routes.
  //
  // REGISTERED SEPARATELY FROM THE EXCHANGE, because the exchange is NOT a
  // `/verify/v1/` route — it is `POST /api/v1/sessions/exchange`, and it is the one
  // route the customer reaches with no credential at all. Mocking it under the
  // `/verify/v1/**` pattern is what hid the broken route in the first place.
  await page.route('**/verify/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    let body: unknown = null;
    const raw = request.postData();
    if (raw !== null && raw !== '') {
      try {
        body = JSON.parse(raw);
      } catch {
        body = raw;
      }
    }

    state.calls.push({ method, path, body });

    // The session state.
    if (path === '/verify/v1/session') {
      const current = sessionState();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            sessionId: 'session-e2e-1',
            customerReference: 'REF-E2E-001',
            status: current.status,
            // THE SERVER'S NAMES. The client reads `enabledSteps` and `completedSteps`;
            // the server sends `enabled` and `completed`. The client's own mapping at
            // the API boundary translates them — and THIS suite is what proves the
            // translation works, because it no longer hands the client its own names.
            enabled: SERVER_STEPS,
            completed: current.completed,
            next: current.next,
            progress: {
              completed: current.completed.length,
              total: SERVER_STEPS.length,
            },
            expiresAt: '2030-01-01T00:00:00Z',
            phoneLastDigits: '5678',
          }),
        ),
      });
      return;
    }

    // The OTP SEND — a request for a code to be delivered.
    //
    // <p><strong>THIS IS A SEPARATE ROUTE, AND IT IS NOT A STEP SUBMISSION.</strong>
    // The generic step endpoint VERIFIES a code: it refuses a submission that carries
    // no code, with `session.otp_code_required`. So a "Send code" button that posted
    // the contact detail through the step endpoint asked the server to verify a code
    // nobody had typed, and the customer was told "The code you entered was not sent."
    //
    // The send goes to the route that owns it, and the client must call THAT route.
    // This script models it, so a client that regressed to the step endpoint would be
    // caught here — the step endpoint below refuses a submission with no code.
    if ((path === '/verify/v1/otp/phone' || path === '/verify/v1/otp/email') && method === 'POST') {
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            channel: path.endsWith('/phone') ? 'PHONE' : 'EMAIL',
            expiresAt: '2030-01-01T00:00:00Z',
            ttlSeconds: 300,
          }),
        ),
      });
      return;
    }

    // A step submission. The generic endpoint — every step goes through it.
    const stepMatch = /^\/verify\/v1\/steps\/(.+)$/.exec(path);
    if (stepMatch !== null && method === 'POST') {
      const stepType = decodeURIComponent(stepMatch[1] ?? '');

      // The OTP step has two phases. The first SENDS the contact detail, and the second
      // carries the code. Only the second completes the step.
      //
      // <p><strong>WHY ONLY THE OTP STEP IS SPECIAL-CASED.</strong> The other steps are
      // single-phase: one post with the answer, and the step is done. The OTP step is the
      // only one where the first post is a REQUEST for a code rather than an answer to
      // one, so treating every step the same would complete the OTP step before the
      // customer had ever entered a code.
      const payload = (body ?? {}) as Record<string, unknown>;
      const isOtpStep = stepType === 'PHONE_OTP' || stepType === 'EMAIL_OTP';

      // THE CODE IS UNDER `result`, BECAUSE THAT IS WHERE THE SERVER LOOKS FOR IT.
      //
      // The step endpoint reads only `request.result` and stores it verbatim, so the
      // client wraps its payload. This script has to read it from the same place the
      // server does — a script that read the body's top level would see no code, would
      // call the step failed, and would refuse the customer's RIGHT code.
      const result = (payload['result'] ?? {}) as Record<string, unknown>;
      const hasCode = typeof result['otp'] === 'string' && result['otp'] !== '';
      const passed = isOtpStep ? hasCode : true;

      // A submission with NO code is REFUSED, the way the real server refuses it. The
      // message is the one the customer reported: "The code you entered was not sent."
      if (isOtpStep && !hasCode) {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            data: null,
            error: {
              code: 'session.otp_code_required',
              message: 'The code you entered was not sent. Check it and try again.',
              details: { channel: 'PHONE', stepType },
            },
            requestId: 'e2e-request-id',
          }),
        });
        return;
      }

      if (!state.completed.includes(stepType) && passed) {
        state.completed.push(stepType);
      }

      const current = sessionState();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            stepType,
            // THE SERVER'S NAMES, AGAIN. The server reports the outcome as a five-value
            // `status`, and the client asks the one question it cares about: did it
            // pass? The client's mapping answers that from `status === 'SUCCESS'`.
            status: passed ? 'SUCCESS' : 'FAILED',
            next: current.next,
            completed: current.completed,
          }),
        ),
      });
      return;
    }

    // The submission for review.
    if (path === '/verify/v1/submit' && method === 'POST') {
      // The application now exists. From here on the server reports PENDING_MAKER —
      // which is the signal the client uses to show the confirmation instead of the
      // review screen.
      state.submitted = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({ recordId: 'record-e2e-1', status: 'PENDING_MAKER' }),
        ),
      });
      return;
    }

    // Anything else is a call the client made that this script does not model.
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({
        data: null,
        error: { code: 'NOT_FOUND', message: 'no such endpoint' },
        requestId: 'e2e-request-id',
      }),
    });
  });

  return state;
}

test.describe('the customer journey', () => {
  test('a customer completes the journey and submits for review', async ({ page }) => {
    const api = await scriptApi(page);

    // The bank hands the customer a URL with a handoff code.
    await page.goto('/flow/session-e2e-1?code=handoff-code-e2e');
    await switchToBangla(page);

    // The handoff is exchanged for a session, and the code is dropped from the URL.
    //
    // <p><strong>WHY THE URL LOSES THE SESSION ID.</strong> The flow lives at /flow and
    // the session is identified by the token, which is in memory. The id in the bank's
    // URL was the handoff's business, not the journey's — so it is replaced too.
    await expect(page).toHaveURL(/\/flow$/);

    // The phone step — the first step the server named.
    await expect(page.getByRole('textbox', { name: 'মোবাইল নম্বর' })).toBeVisible();

    // The customer gives their number, and the server sends a code.
    await page.getByRole('textbox', { name: 'মোবাইল নম্বর' }).fill('01712345678');
    await page.getByRole('button', { name: 'কোড পাঠান' }).click();

    await expect(page.getByRole('textbox', { name: 'যাচাইকরণ কোড' })).toBeVisible();

    // The customer enters the code.
    await page.getByRole('textbox', { name: 'যাচাইকরণ কোড' }).fill('123456');
    await page.getByRole('button', { name: 'যাচাই করুন' }).click();

    // The NEXT step the server names is rendered — not a hardcoded order. The client
    // asked the server, and the server said the branch step.
    await expect(page.getByRole('heading', { name: 'শাখা নির্বাচন' })).toBeVisible();

    // The customer picks a branch and completes the step.
    //
    // A RADIO, not a textbox. Under CUSTOMER_SELECT the branch list the server
    // named is rendered as a radio list, grouped by district — the customer
    // chooses one of the bank's branches, and the client cannot offer a branch
    // the server did not send. The earlier version of this test filled a
    // textbox named 'শাখা বেছে নিন', which is the label of the READ-ONLY field
    // the BANK_FIXED mode renders; that mode is not the one the server named
    // here, so the locator could never match and the test timed out.
    await page.getByRole('radio', { name: 'ঢাকা বিভাগীয় শাখা' }).check();
    await page.getByRole('button', { name: 'জমা দিন' }).click();

    // Every step is done, so the server names no next step. That is the signal that the
    // customer may now submit — and the review screen appears.
    await expect(page.getByRole('heading', { name: 'আপনার তথ্য জমা দিন' })).toBeVisible();

    // The review lists the steps the customer completed.
    await expect(page.getByText('মোবাইল নম্বর যাচাই')).toBeVisible();
    await expect(page.getByText('শাখা নির্বাচন')).toBeVisible();

    // The customer's reference is shown to them.
    await expect(page.getByText('REF-E2E-001')).toBeVisible();

    // The customer submits for review.
    await page.getByRole('button', { name: 'জমা দিন' }).click();

    // The submission reached the submit endpoint.
    await expect.poll(() => api.calls.some((call) => call.path === '/verify/v1/submit')).toBe(true);

    // And the customer is told it worked.
    //
    // THE THANK-YOU CARRIES NO STATUS.
    //
    // It used to read "Thank you. The bank will contact you. Its status is
    // PENDING_MAKER." The status is the BANK'S internal workflow — which of its own
    // staff currently hold the application — and the customer asked to open an
    // account, not to watch the bank's queue. So the customer is told what happens
    // next and nothing else.
    await expect(
      page.getByText('ধন্যবাদ। ব্যাংক আপনার সাথে যোগাযোগ করবে।'),
    ).toBeVisible();

    // AND THE STATUS IS NOT ON THE SCREEN. This is the assertion that fails if the
    // status is put back.
    await expect(page.getByText(/PENDING_MAKER/)).toHaveCount(0);
  });

  test('the client posts every step to the generic step endpoint', async ({ page }) => {
    const api = await scriptApi(page);

    await page.goto('/flow/session-e2e-1?code=handoff-code-e2e');
    await switchToBangla(page);
    await expect(page.getByRole('textbox', { name: 'মোবাইল নম্বর' })).toBeVisible();

    await page.getByRole('textbox', { name: 'মোবাইল নম্বর' }).fill('01712345678');
    await page.getByRole('button', { name: 'কোড পাঠান' }).click();
    await expect(page.getByRole('textbox', { name: 'যাচাইকরণ কোড' })).toBeVisible();
    await page.getByRole('textbox', { name: 'যাচাইকরণ কোড' }).fill('123456');
    await page.getByRole('button', { name: 'যাচাই করুন' }).click();

    // Every step submission goes to POST /verify/v1/steps/{stepType} — never to a
    // per-step endpoint. The client does not know the step list; the server does.
    const stepCalls = api.calls.filter((call) => call.path.startsWith('/verify/v1/steps/'));
    expect(stepCalls.length).toBeGreaterThan(0);
    for (const call of stepCalls) {
      expect(call.method).toBe('POST');
      expect(call.path).toMatch(/^\/verify\/v1\/steps\/[A-Z_]+$/);
    }

    // The phone number travels under the field name the server's schema expects, and
    // UNDER `result` — because the step endpoint reads only `request.result` and
    // stores it verbatim. A flat body would be recorded as an empty result.
    const first = stepCalls[0];
    const firstResult = (first?.body as { result?: Record<string, unknown> } | undefined)?.result;
    expect(firstResult).toHaveProperty('phone', '01712345678');
  });

  test('the client asks for the code on the OTP issue route, not the step endpoint', async ({
    page,
  }) => {
    const api = await scriptApi(page);

    await page.goto('/flow/session-e2e-1?code=handoff-code-e2e');
    await switchToBangla(page);
    await expect(page.getByRole('textbox', { name: 'মোবাইল নম্বর' })).toBeVisible();

    await page.getByRole('textbox', { name: 'মোবাইল নম্বর' }).fill('01712345678');
    await page.getByRole('button', { name: 'কোড পাঠান' }).click();
    await expect(page.getByRole('textbox', { name: 'যাচাইকরণ কোড' })).toBeVisible();

    // THE SEND GOES TO THE ROUTE THAT OWNS IT.
    //
    // The step endpoint VERIFIES a code and refuses a submission that carries none, so
    // a send through it is refused with "The code you entered was not sent." — the
    // message the customer reported, on a button that had never asked for a code.
    const sendCalls = api.calls.filter(
      (call) => call.path === '/verify/v1/otp/phone' || call.path === '/verify/v1/otp/email',
    );
    expect(sendCalls.length).toBe(1);
    expect(sendCalls[0]?.method).toBe('POST');
    expect(sendCalls[0]?.body).toHaveProperty('phoneNumber', '01712345678');

    // AND THE STEP ENDPOINT WAS NOT USED FOR THE SEND. It is called with the code, and
    // only then.
    const stepCalls = api.calls.filter((call) => call.path.startsWith('/verify/v1/steps/'));
    expect(stepCalls.length).toBe(0);
  });

  test('the handoff code is removed from the address bar', async ({ page }) => {
    await scriptApi(page);

    await page.goto('/flow/session-e2e-1?code=handoff-code-e2e');
    await switchToBangla(page);
    await expect(page).toHaveURL(/\/flow$/);

    // The code is single-use. It is replaced in the address bar as soon as it has been
    // exchanged, so it does not sit in the browser history or in a shared screenshot.
    await expect(page).not.toHaveURL(/code=/);
  });

  test('the session token is never written to persistent storage', async ({ page }) => {
    await scriptApi(page);

    await page.goto('/flow/session-e2e-1?code=handoff-code-e2e');
    await switchToBangla(page);
    await expect(page.getByRole('textbox', { name: 'মোবাইল নম্বর' })).toBeVisible();

    // The token is in memory only. A reload loses it, and the customer has to resume —
    // which is the security property, not a bug.
    const stored = await page.evaluate(() => ({
      local: window.localStorage.getItem('sessionToken'),
      session: window.sessionStorage.getItem('sessionToken'),
      cookies: document.cookie,
    }));

    expect(stored.local).toBeNull();
    expect(stored.session).toBeNull();
    expect(stored.cookies).not.toContain('sessionToken');
  });
});
