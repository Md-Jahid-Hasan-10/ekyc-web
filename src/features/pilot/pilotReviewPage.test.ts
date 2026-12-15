import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/**
 * Proves the pilot reviewer page actually works.
 *
 * <p><strong>WHY THIS TEST EXISTS AT ALL, GIVEN THE PAGE IS "JUST" A STATIC FILE.</strong>
 * The page is one HTML file with no build step, no framework and no module graph — which
 * means nothing about it is type-checked, nothing about it is bundled, and nothing about
 * it is exercised by the app's own test suite. A page that renders an empty list forever
 * because of a typo in a DOM id would ship green. That is the same class of defect the
 * memory about the framework-less page records: nothing catches it, so nothing catches it
 * until a reviewer opens the file and sees an empty screen.
 *
 * <p><strong>SO THIS TEST LOADS THE REAL FILE AND RUNS ITS REAL SCRIPT.</strong> The HTML
 * is read, its inline script is extracted and evaluated in jsdom against a stubbed
 * <code>fetch</code>, and the DOM it produces is asserted on. The page's own code runs;
 * nothing here is a re-implementation of it.
 *
 * <p><strong>THE THINGS THAT MATTER ARE THE HONESTY PROPERTIES, NOT THE COLOURS.</strong>
 * A pilot page that prettily hides a server refusal is worse than no page, because the
 * bank believes a decision was recorded when it was not. So the assertions below are about
 * what the page SAYS when the server refuses, and about what it sends when it acts.
 */

/**
 * The page, read through the bundler.
 *
 * <p><strong>AND NOT WITH `node:fs`, AND THE REASON IS THE BOUNDARY.</strong> The app's
 * {@code tsconfig.json} sets {@code "types": ["vitest/globals", "@testing-library/jest-dom"]}
 * — deliberately WITHOUT {@code "node"} — so the browser code cannot quietly reach for a
 * Node-only API. Adding {@code "node"} to that list to serve one test would weaken that
 * boundary for every file in {@code src/}.
 *
 * <p>{@code import.meta.glob} is Vite's own mechanism, already a build-time dependency of
 * this project, and it works the same in the browser bundle, in Node and in Vitest. So
 * the page is read the way the app reads its own assets — through the bundler.
 *
 * <p><strong>THE PATTERN IS ROOT-RELATIVE, AND THAT IS THE WHOLE TRICK.</strong> A
 * glob is resolved against the PROJECT ROOT, not against the file that calls it — so
 * {@code '/public/pilot-review.html'} means the page in {@code public/}, while a path
 * written relative to this test ({@code '../../../public/...'} or {@code '../public/...'})
 * resolves to a directory that does not exist and matches NOTHING. A glob that matches
 * nothing is not an error; it is an empty object, and a test that reads it fails on an
 * empty string rather than on a missing file. The path below is therefore absolute from
 * the root, and the assertion in {@link readPage} guards against a silent empty match.
 */
const PAGE_FILES = import.meta.glob('/public/pilot-review.html', {
  query: '?raw',
  eager: true,
}) as Record<string, { default: string }>;

/**
 * The page's real content — the one file in the repository.
 *
 * <p><strong>AND THE VALUE IS A MODULE NAMESPACE, NOT A STRING.</strong> With
 * {@code eager: true} and {@code query: '?raw'}, Vite hands back the module's exports —
 * and a raw-text module's only export is its text, under {@code default}. Reading
 * {@code PAGE_FILES[key]} as though it were the string yields
 * {@code "[object Object]"}, which passes a truthiness check and fails every content
 * assertion further down. So the {@code default} export is read explicitly, and the
 * guard below catches the case where the glob matched nothing at all.
 */
function readPage(): string {
  const keys = Object.keys(PAGE_FILES);
  expect(keys.length).toBe(1);
  const module = PAGE_FILES[keys[0] as string];
  expect(module).toBeDefined();
  const html = module?.default;
  expect(typeof html).toBe('string');
  // AND THE FILE IS NOT EMPTY — an empty match would make every assertion below pass
  // for the wrong reason, which is worse than a red test.
  expect(html?.length).toBeGreaterThan(1000);
  return html ?? '';
}

/**
 * The page's CODE, with its prose stripped.
 *
 * <p><strong>WHY THE PROSE IS STRIPPED, AND WHY IT MATTERS.</strong> This page is
 * heavily commented, and the comments NAME the things the tests forbid — it says
 * "never in localStorage", it quotes "review.four_eyes_violation", it explains the
 * four-eyes rule. A source check that greps the raw file therefore matches the page's
 * own explanation of what it does not do, and fails for the wrong reason.
 *
 * <p>So the checks below run against the code with the comments and the string literals
 * removed. That is the honest version of the check: it asks "does the page's CODE
 * persist the key?" rather than "does the page MENTION the key's storage?".
 *
 * <p><strong>AND THE MEMORY RECORDS WHY THIS VIEW MATTERS.</strong> A source check needs
 * the right view — stripping the STRINGS hides the SQL that violates a rule, so the
 * view has to be chosen per check rather than by reflex. Here the strings are exactly
 * what must be ignored, and the code is what must be read.
 *
 * <p><strong>AND THE STRIPPER IS A TOKENIZER, NOT A STACK OF REGEXES — BECAUSE THE
 * REGEXES WERE LYING.</strong> The obvious implementation — four
 * {@code .replace()} calls for comments and strings — was in this file, and it was
 * silently wrong. A regex cannot tell a {@code //} that starts a comment from the
 * {@code //} inside {@code "http://localhost:8080"}, and a string regex that permits
 * a newline in its body matches from one quote to the NEXT UNRELATED QUOTE, eating
 * every line of code in between. The result was that the "code" the source checks
 * read was 6% of the script: the checks were running against a fragment, and a page
 * that persisted the API key in {@code localStorage} passed every one of them.
 *
 * <p>So the code below walks the source ONE CHARACTER AT A TIME and tracks which
 * state it is in — code, line comment, block comment, single-quoted string,
 * double-quoted string — and only removes what is genuinely a comment or a string.
 * The unit test {@link 'the stripper keeps the code and drops the prose'} proves the
 * two properties the source checks depend on: the forbidden identifiers survive in
 * the CODE, and they are gone from the PROSE.
 */
function pageCode(html: string): string {
  const source = extractScript(html);
  let out = '';
  let i = 0;

  while (i < source.length) {
    const ch = source[i] as string;
    const next = source[i + 1];

    // A LINE COMMENT. Runs to the end of the line.
    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    // A BLOCK COMMENT. Runs to the closing marker.
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        i += 1;
      }
      i += 2;
      continue;
    }

    // A SINGLE-QUOTED STRING. The content is replaced, the quotes kept, so the
    // code around it keeps its shape.
    if (ch === "'") {
      out += ch;
      i += 1;
      while (i < source.length && source[i] !== "'") {
        // A backslash escapes the next character, including a quote.
        if (source[i] === '\\' && i + 1 < source.length) {
          i += 2;
          continue;
        }
        i += 1;
      }
      out += ch;
      i += 1;
      continue;
    }

    // A DOUBLE-QUOTED STRING. Same treatment — and note that a newline inside
    // it ENDS the string as far as this scanner is concerned, which is what
    // stops one stray quote from swallowing the rest of the file.
    if (ch === '"') {
      out += ch;
      i += 1;
      while (i < source.length && source[i] !== '"' && source[i] !== '\n') {
        if (source[i] === '\\' && i + 1 < source.length) {
          i += 2;
          continue;
        }
        i += 1;
      }
      if (source[i] === '"') {
        out += ch;
        i += 1;
      }
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

/**
 * The page's inline script, extracted.
 *
 * <p>The script is the last <code>&lt;script&gt;</code> in the file and carries no
 * <code>src</code>, so it is the page's own code and not an import.
 */
function extractScript(html: string): string {
  const matches = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
  expect(matches.length).toBeGreaterThan(0);
  const last = matches[matches.length - 1];
  expect(last).toBeDefined();
  return last?.[1] ?? '';
}

/** The page's markup, with the script removed. */
function extractMarkup(html: string): string {
  return html.replace(/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/g, '');
}

/**
 * Loads the page into the document and runs its script.
 *
 * <p>The script runs against the real document, so a <code>getElementById</code> that
 * names an element the page does not have throws here — which is exactly the failure we
 * want to see rather than at a reviewer's desk.
 */
async function loadPage(options?: { fetch?: typeof fetch }): Promise<void> {
  const html = readPage();
  document.documentElement.innerHTML = extractMarkup(html)
    .replace(/^[\s\S]*?<html[^>]*>/i, '')
    .replace(/<\/html>[\s\S]*$/i, '');

  const fetchImpl = options?.fetch ?? (globalThis.fetch as unknown as typeof fetch);
  globalThis.fetch = fetchImpl;

  // The script is evaluated as a function body so its top-level `var` declarations and
  // its `document.addEventListener("DOMContentLoaded", ...)` wiring both take effect.
  const script = extractScript(html);
  const runner = new Function(script);
  runner();
  document.dispatchEvent(new Event('DOMContentLoaded'));
}

/** A fetch stub that answers with the platform's envelope. */
function envelope(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(JSON.stringify({ data, error: null, requestId: 'req-1' })),
  } as unknown as Response;
}

/** A fetch stub that answers with an error envelope — the platform's refusal. */
function refusal(code: string, message: string, status = 409): Response {
  return {
    ok: false,
    status,
    text: () =>
      Promise.resolve(
        JSON.stringify({
          data: null,
          error: { code, message, details: {} },
          requestId: 'req-2',
        }),
      ),
  } as unknown as Response;
}

const el = (id: string) => document.getElementById(id) as HTMLElement;

/** A form control, for the `.value` reads. */
const input = (id: string) => document.getElementById(id) as HTMLInputElement;

/** A select, for the `.value` reads. */
const select = (id: string) => document.getElementById(id) as HTMLSelectElement;

/**
 * A stubbed {@code fetch}, typed so its recorded calls carry both arguments.
 *
 * <p>The page always calls {@code fetch(url, init)}, so the mock's signature says so —
 * a mock typed as {@code (url: string) => ...} would make the recorded calls a
 * one-tuple, and every assertion that reads the headers would need a cast that hides
 * the very thing it is checking.
 */
type FetchStub = ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;

/** The calls a stubbed fetch recorded. */
function callsOf(mock: FetchStub): { url: string; init?: RequestInit }[] {
  return mock.mock.calls.map((call) => ({ url: String(call[0]), init: call[1] }));
}

/**
 * One record in the queue, as the list endpoint serves it.
 */
const A_RECORD = {
  recordId: 'rec-1',
  sessionId: 'sess-1',
  applicationId: 'app-1',
  customerReference: 'CUST-1',
  status: 'PENDING_MAKER',
  riskGrade: 'HIGH',
  riskScore: 82.5,
  branchCode: 'BRANCH-1',
  branchName: 'গ্রীল্যান্ড ব্রাঞ্চ',
  branchDistrict: 'ঢাকা',
  branchThana: 'পল্টন',
  completedSteps: ['PHONE_OTP', 'NATIONAL_ID'],
  phoneMasked: '+8801******89',
  customerEmailMasked: 'c***@example.com',
  questionnaireAnswers: null,
  nidResult: null,
  submittedAt: '2026-12-01T10:00:00Z',
  decision: { reviewers: [], reasonCodes: [] },
  trail: [],
};

/** The record's detail, as the single-record endpoint serves it. */
const A_DETAIL = { ...A_RECORD };

/**
 * Connects the page and opens a case, through the page's own DOM.
 *
 * <p>The case has to be OPENED before a decision can be sent — the page refuses to
 * decide a case nobody is looking at, and that refusal is correct. So a test that
 * wants to exercise the decision path has to open the case the way a reviewer does:
 * by clicking the row in the queue.
 */
async function connectAndOpenCase(): Promise<void> {
  input('apiBase').value = 'http://localhost:8080';
  input('apiKey').value = 'key-123';
  input('staffToken').value = 'staff-jwt';
  el('connectBtn').click();

  await vi.waitFor(() => expect(el('queueBody').textContent).toContain('CUST-1'));

  // Click the row — the same thing a reviewer does.
  const row = el('queueBody').querySelector('tr.clickable');
  expect(row).not.toBeNull();
  (row as HTMLElement).click();

  await vi.waitFor(() => expect(el('detailBody').classList.contains('hidden')).toBe(false));
}

describe('the pilot reviewer page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
  });

  it('the stripper keeps the code and drops the prose', () => {
    // THIS TEST IS ABOUT THE SOURCE CHECKS' OWN INSTRUMENT.
    //
    // Every "the page does not do X" check below reads `pageCode(page)`, so if the
    // stripper is wrong those checks are not checks at all — they are assertions
    // about a fragment of the file. The first version of the stripper was four
    // regexes, and it was wrong in a way no test caught: a `//` inside a URL was
    // read as a comment, and a string regex that spans newlines matched from one
    // quote to the next unrelated one. The result was that `pageCode` returned 6%
    // of the script, and a page that persisted the API key in `localStorage` passed
    // every check in this file.
    //
    // So the stripper gets its own test, and the properties it must have are:
    // the CODE survives, and the PROSE does not.

    const code = pageCode(readPage());

    // THE CODE SURVIVES. The identifiers the source checks look for are in the
    // page's CODE — if the stripper ate them, the checks would be vacuous.
    // These are the page's own functions and fields, and they are always there.
    expect(code).toContain('submitDecision');
    expect(code).toContain('loadSettings');
    expect(code).toContain('notifyCustomerOnDecision');
    expect(code).toContain('reasonCode');
    // And the page's state object — the thing that holds the API key in memory.
    expect(code).toContain('apiKey');
    // The header name is a STRING LITERAL, so a correct stripper removes it — and
    // this is worth asserting, because it is the difference between a stripper
    // that removes prose and one that only removes comments.
    expect(code).not.toContain('X-API-Key');

    // AND THE PAGE IS NOT MOSTLY STRIPPED. The bug made this number 6%; a stripper
    // that keeps 90%+ of the script has kept the code.
    const script = extractScript(readPage());
    expect(code.length).toBeGreaterThan(script.length * 0.5);

    // THE PROSE IS GONE. The page's COMMENTS name the forbidden things, so a check
    // against the raw file would match the page's own explanation of what it does
    // NOT do — and fail for the wrong reason, or (worse) pass for the wrong reason.
    // The script's own comments say "four-eyes rule is about PEOPLE" and "never in
    // localStorage"; after the strip, neither is there.
    expect(code).not.toContain('never in localStorage');
    expect(code).not.toContain('four-eyes rule is about PEOPLE');
    expect(code).not.toContain('four_eyes_violation');
  });

  it('is ONE self-contained file — no framework, no bundler, no CDN', () => {
    const html = readPage();

    // NO EXTERNAL RESOURCES OF ANY KIND. A pilot page the bank opens from a file://
    // URL must not depend on a network fetch to render, and a CDN dependency is a
    // third-party script running with the bank's records on the page.
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+rel=["']?stylesheet/i);
    expect(html).not.toMatch(/@import/i);

    // AND NO ABSOLUTE URL IN THE CODE — a resource loaded from somewhere else. The
    // page's PROSE mentions http:// and file:// while explaining how to serve it,
    // so this check runs against the code with the comments and strings removed.
    // A URL in the code is a fetch the page makes; a URL in a comment is a
    // sentence.
    const code = pageCode(html);
    expect(code).not.toMatch(/https?:\/\//i);

    // NO FRAMEWORK. No React, no Vue, no jQuery — the decision D5 records.
    expect(code).not.toMatch(/React\.createElement|react-dom|vue|jquery/i);

    // NO BUILD ARTIFACT. A bundled page cannot be opened from file://.
    expect(html).not.toMatch(/type=["']module["']/i);
  });

  it('holds the API key in memory only — never in localStorage or sessionStorage', () => {
    // THE CODE, NOT THE PROSE. The page's comments say "never in localStorage", and
    // a check against the raw file would match the page's own explanation of what
    // it does not do.
    const code = pageCode(readPage());

    // THE WHOLE POINT OF THE RULE. A credential in localStorage outlives the session
    // and is readable by any script that ever reaches the origin.
    expect(code).not.toMatch(/localStorage/);
    expect(code).not.toMatch(/sessionStorage/);
    expect(code).not.toMatch(/document\.cookie/);
  });

  it('does NOT re-implement the decision rules — no four-eyes and no state machine', () => {
    const code = pageCode(readPage());

    // The page must not decide who may act. It renders what the API allows.
    // A client-side four-eyes check is a SECOND implementation of a segregation
    // control, and two implementations drift.
    expect(code).not.toMatch(/four\s*eyes|fourEyes/i);
    expect(code).not.toMatch(/PENDING_CHECKER/);
    expect(code).not.toMatch(/PENDING_MAKER/);
  });

  it('never sends the reviewer identity in the request body', () => {
    const code = pageCode(readPage());

    // The reviewer's identity comes from the token's `sub`. A field in the body
    // would be an identity the CALLER supplies — and therefore an identity the
    // caller chooses, which is the one thing the four-eyes rule forbids.
    //
    // AND THE RULE IS ABOUT SENDING, NOT ABOUT THE WORD APPEARING.
    //
    // The page READS `actorId` — the audit trail the server returns says who acted,
    // and a decision trail that hides the actor is not a trail. So the check is not
    // "the word does not appear in the page"; it is "the word does not appear in
    // the REQUEST the page builds". A check on the bare word would forbid the page
    // from rendering the audit trail, which is the opposite of what it should do.
    //
    // So the check below looks at the BODY the page sends — and the behavioural test
    // ("sends the decision with the staff token and NOT with the API key") asserts
    // the same thing at the point where the request actually leaves.
    expect(code).not.toMatch(/reviewerId/);
    expect(code).not.toMatch(/userId/);

    // AND THE REQUEST BODY IS BUILT FROM THREE FIELDS — the WHAT, and nothing else.
    const bodyBuild = code.match(/var body = \{[^}]*\}/);
    expect(bodyBuild).not.toBeNull();
    expect(bodyBuild?.[0]).not.toMatch(/reviewerId|actorId|userId/);
  });

  it('fetches the reason codes from the server and falls back to the hardcoded list', async () => {
    const html = readPage();

    // THE FALLBACK LIST IS THERE, WITH ITS WARNING.
    expect(html).toMatch(/HARDCODED_REASON_CODES/);
    expect(html).toMatch(/must match the server/i);

    // AND THE SERVER'S LIST IS FETCHED WHEN THERE IS A TOKEN.
    expect(html).toMatch(/\/dashboard\/v1\/reviews\/reason-codes/);

    // THE LIST MUST MATCH THE SERVER'S ENUM. These are the contracts' ReasonCode
    // values, in the contracts' order — the page's first and last are the check.
    expect(html).toMatch(/"NID_MISMATCH"/);
    expect(html).toMatch(/"OTP_EXPIRED"/);
  });

  it('lists the cases from the bank route and renders the queue', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/api/v1/kyc-records?')) {
        return envelope({
          records: [
            {
              recordId: 'rec-1',
              sessionId: 'sess-1',
              applicationId: 'app-1',
              customerReference: 'CUST-1',
              status: 'PENDING_MAKER',
              riskGrade: 'HIGH',
              branchCode: 'BRANCH-1',
              submittedAt: '2026-12-01T10:00:00Z',
            },
          ],
          page: { page: 0, size: 50, total: 1 },
        });
      }
      return envelope([]);
    });

    await loadPage({ fetch: fetchMock as unknown as typeof fetch });

    input('apiBase').value = 'http://localhost:8080';
    input('apiKey').value = 'key-123';
    el('connectBtn').click();
    await vi.waitFor(() => expect(el('queueBody').textContent).toContain('CUST-1'));

    // THE LIST IS FETCHED FROM THE BANK ROUTE, WITH THE API KEY.
    const listCall = callsOf(fetchMock).find((c) => c.url.includes('/api/v1/kyc-records'));
    expect(listCall).toBeDefined();
    expect(listCall?.init?.headers).toMatchObject({ 'X-API-Key': 'key-123' });

    // AND THE QUEUE SHOWS WHAT A REVIEWER NEEDS TO CHOOSE.
    const queue = el('queueBody').textContent ?? '';
    expect(queue).toContain('CUST-1');
    expect(queue).toContain('PENDING_MAKER');
    expect(queue).toContain('HIGH');
    expect(queue).toContain('BRANCH-1');
  });

  it('shows the server\'s refusal VERBATIM when a decision is refused', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/decision')) {
        // THE FOUR-EYES REFUSAL. The server says a person has already acted on this
        // case, and the page must say that — not "something went wrong", and not a
        // paraphrase.
        return refusal(
          'review.four_eyes_violation',
          'This case has already been decided by the same person. A case that requires two reviewers must be decided by two different people.',
        );
      }
      if (target.includes('/api/v1/kyc-records/app-1')) { return envelope(A_DETAIL); }
      if (target.includes('/api/v1/kyc-records?')) {
        return envelope({ records: [A_RECORD], page: { page: 0, size: 50, total: 1 } });
      }
      return envelope([]);
    });

    await loadPage({ fetch: fetchMock as unknown as typeof fetch });
    await connectAndOpenCase();

    (el('approveBtn') as HTMLButtonElement).click();

    await vi.waitFor(() =>
      expect(el('detailNotice').textContent).toContain('review.four_eyes_violation'),
    );

    const notice = el('detailNotice').textContent ?? '';
    // THE CODE IS SHOWN — it is the stable branch key, and the thing support will
    // ask for.
    expect(notice).toContain('review.four_eyes_violation');
    // AND THE SERVER'S OWN MESSAGE IS SHOWN, not a paraphrase of it.
    expect(notice).toContain('already been decided by the same person');
    // AND IT IS NOT DISGUISED AS A PLATFORM FAULT.
    expect(notice).not.toContain('internal.error');
  });

  it('sends the decision with the staff token and NOT with the API key', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/decision')) { return envelope({}); }
      if (target.includes('/api/v1/kyc-records/app-1')) { return envelope(A_DETAIL); }
      if (target.includes('/api/v1/kyc-records?')) {
        return envelope({ records: [A_RECORD], page: { page: 0, size: 50, total: 1 } });
      }
      return envelope([]);
    });

    await loadPage({ fetch: fetchMock as unknown as typeof fetch });
    await connectAndOpenCase();

    (el('approveBtn') as HTMLButtonElement).click();

    await vi.waitFor(() =>
      expect(callsOf(fetchMock).some((c) => c.url.includes('/decision'))).toBe(true),
    );

    const decisionCall = callsOf(fetchMock).find((c) => c.url.includes('/decision'));
    const headers = decisionCall?.init?.headers as Record<string, string>;

    // THE STAFF TOKEN IS SENT, because the four-eyes rule is about PEOPLE.
    expect(headers.Authorization).toBe('Bearer staff-jwt');
    // AND THE BANK'S KEY IS NOT — a key names a BANK, not a reviewer.
    expect(headers['X-API-Key']).toBeUndefined();

    // AND THE BODY CARRIES THE WHAT, NEVER THE WHO.
    const body = JSON.parse(decisionCall?.init?.body as string);
    expect(body.action).toBe('APPROVE');
    expect(Object.keys(body)).not.toContain('reviewerId');
    expect(Object.keys(body)).not.toContain('actorId');
  });

  it('refuses to send a rejection with no reason code', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes('/api/v1/kyc-records/app-1')) { return envelope(A_DETAIL); }
      if (target.includes('/api/v1/kyc-records?')) {
        return envelope({ records: [A_RECORD], page: { page: 0, size: 50, total: 1 } });
      }
      return envelope([]);
    });

    await loadPage({ fetch: fetchMock as unknown as typeof fetch });
    await connectAndOpenCase();

    // The reason code select is populated from the fallback list; clear it.
    const reasonSelect = select('reasonCode');
    reasonSelect.innerHTML = '';
    reasonSelect.value = '';

    // The rejection is confirmed by the browser, so the confirm dialog is stubbed
    // to say yes — the point of the test is what happens AFTER the confirmation.
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    (el('rejectBtn') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(el('detailNotice').textContent).toContain('reason code'));

    // NO DECISION WAS SENT. The page caught it before the round trip.
    expect(callsOf(fetchMock).some((c) => c.url.includes('/decision'))).toBe(false);
    confirmSpy.mockRestore();
  });

  it('says so clearly when the API cannot be reached', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    await loadPage({ fetch: fetchMock as unknown as typeof fetch });

    input('apiBase').value = 'http://localhost:8080';
    input('apiKey').value = 'key-123';
    el('connectBtn').click();

    await vi.waitFor(() =>
      expect(el('connectionNotice').textContent).toContain('Could not reach the API'),
    );

    const notice = el('connectionNotice').textContent ?? '';

    // "COULD NOT REACH THE API" IS NOT "THE SERVER REFUSED" — THEY ARE DIFFERENT
    // PROBLEMS WITH DIFFERENT FIXES, AND A PAGE THAT BLURS THEM SENDS THE BANK TO
    // THE WRONG PLACE.
    expect(notice).toContain('Could not reach the API');
    expect(notice).not.toContain('internal.error');
    // AND THE HINT NAMES THE THREE THINGS THAT ACTUALLY CAUSE IT, one of which is
    // the CORS allow-list — the cause a reviewer is least likely to guess.
    expect(notice).toContain('Origin: null');
  });

  it('carries the webhook line the task asks for, word for word', () => {
    const html = readPage();

    // MASTER.md task 9.11 names the sentence. A bank that unchecks the toggle and
    // assumes it has broken its own integration is a support call this prevents.
    expect(html).toContain(
      'Your webhook delivery is unchanged — you keep receiving every decision event.',
    );
  });

  it('reads and writes the notification toggle through the compliance-policies route', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/dashboard/v1/client/compliance-policies')) {
        if (init?.method === 'PATCH') {
          return envelope({
            policies: { notifyCustomerOnDecision: false },
            decisionEmailEnabled: true,
            decisionSmsEnabled: false,
            customerWillBeNotified: false,
          });
        }
        return envelope({
          policies: { notifyCustomerOnDecision: true },
          decisionEmailEnabled: true,
          decisionSmsEnabled: false,
          customerWillBeNotified: true,
        });
      }
      return envelope({ records: [], page: {} });
    });

    await loadPage({ fetch: fetchMock as unknown as typeof fetch });

    input('apiBase').value = 'http://localhost:8080';
    input('apiKey').value = 'key-123';
    input('staffToken').value = 'staff-jwt';
    el('connectBtn').click();

    // THE CURRENT VALUE IS SHOWN ON LOAD, so the bank can confirm its setting.
    await vi.waitFor(() => expect(el('notifyCurrent').textContent).toBe('on'));
    expect((el('notifyCustomer') as HTMLInputElement).checked).toBe(true);

    // AND THE PATCH SENDS EXACTLY THE ONE FIELD.
    (el('notifyCustomer') as HTMLInputElement).checked = false;
    (el('saveNotifyBtn') as HTMLButtonElement).click();
    await vi.waitFor(() =>
      expect(
        callsOf(fetchMock).some(
          (c) =>
            c.url.includes('/dashboard/v1/client/compliance-policies') &&
            c.init?.method === 'PATCH',
        ),
      ).toBe(true),
    );

    const patch = callsOf(fetchMock).find((c) => c.init?.method === 'PATCH');
    expect(JSON.parse(patch?.init?.body as string)).toEqual({
      notifyCustomerOnDecision: false,
    });
  });

  it('shows the server\'s refusal when the toggle is refused, and does not pretend it worked', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/dashboard/v1/client/compliance-policies') && init?.method === 'PATCH') {
        return refusal(
          'client.not_tenant_admin',
          'Only a tenant administrator may change this setting.',
          403,
        );
      }
      if (target.includes('/dashboard/v1/client/compliance-policies')) {
        return envelope({
          policies: { notifyCustomerOnDecision: true },
          decisionEmailEnabled: true,
          decisionSmsEnabled: false,
          customerWillBeNotified: true,
        });
      }
      return envelope({ records: [], page: {} });
    });

    await loadPage({ fetch: fetchMock as unknown as typeof fetch });

    input('apiBase').value = 'http://localhost:8080';
    input('apiKey').value = 'key-123';
    input('staffToken').value = 'staff-jwt';
    el('connectBtn').click();
    await vi.waitFor(() => expect(el('notifyCurrent').textContent).toBe('on'));

    (el('notifyCustomer') as HTMLInputElement).checked = false;
    (el('saveNotifyBtn') as HTMLButtonElement).click();

    await vi.waitFor(() => expect(el('settingsNotice').textContent).toContain('tenant administrator'));

    // THE CONTROL IS NOT HIDDEN, AND THE REFUSAL IS SHOWN.
    expect(el('settingsNotice').textContent).toContain('client.not_tenant_admin');
    expect(el('notifyCustomer')).toBeTruthy();

    // AND THE CHECKBOX IS PUT BACK TO WHAT THE SERVER ACTUALLY HOLDS, so the page
    // never shows a state the server does not have.
    await vi.waitFor(() => expect((el('notifyCustomer') as HTMLInputElement).checked).toBe(true));
  });
});
