# Give the reviewer a queue to work and a page to work it from

Task 9.11 and 9.12 (the web half). Branch `feat/8.21-bangla-copy`, base `main`.

Two surfaces, because the task names two:

- **9.11's pilot page** — `public/pilot-review.html`, ONE self-contained file. No framework,
  no build step, no bundler, no CDN. It opens from `file://`.
- **9.12's reviewer app** — `src/features/review/`, wired into the router at `/review` as a
  **lazy chunk** (14.56 kB), so a customer never downloads it.

## The two credentials are kept apart, deliberately

The case list is read with the **bank's API key** (`GET /api/v1/kyc-records`, behind
`X-API-Key`) because that route is behind it. The decision is written with the **reviewer's
staff token** (`POST /dashboard/v1/reviews/{id}/decision`, behind `Authorization: Bearer`)
because the four-eyes rule is about **people**, and an API key names a bank.

Two requests with the same API key would be the same "person", so the second would be
refused by the four-eyes rule. Neither credential can stand in for the other, and the API
layer makes a caller state which one it is using. **The key is entered once and held in
memory** — never in `localStorage`, `sessionStorage` or a cookie.

## The reason code is a select, and there is no free-text reason

The reason code the reviewer picks **feeds customer-facing output**. A free-text reason
could put an internal opinion into a customer's notification, so there is deliberately no
free-text reason field. The code maps to a sanitised message the platform controls.

There **is** a comment box, and it is explicitly the **case file's** — and the UI says so,
because a reviewer who thinks their words reach the customer will not write what they mean.

## The rejection is confirmed. The approval is not.

A rejection closes the customer's case and it cannot be un-sent by clicking "approve"
afterwards, so the browser asks first. An accidental **approval** is a wrong decision that
the four-eyes rule exists to catch: the maker's approval only moves the case to the
checker's queue, and a second person still has to look at it. The confirmation sits on the
consequential action and not on the recoverable one.

## A refusal is shown, not worked around

When the server refuses an action — four-eyes, a lock, an invalid transition, a role the
reviewer does not hold — the page shows the server's **own code and message**, never a
paraphrase, and **never a false success**. The page does not retry, does not try to work
around it, and does not claim the case was approved.

## The filters go to the server, not to the page

The API's list route takes **one** status, so "every case" is two requests — the two review
queues, fetched in parallel and merged, de-duplicated on the record id. Every other filter
(status, risk grade, branch, date range) is sent to the **server** as a query parameter. A
client-side filter can only filter what was fetched, so a reviewer would see an
**incomplete** queue with no way to know it.

## Two empty states, not one

"There are no cases waiting for review" and "No case matches these filters. Clear them to
see the whole queue" are different facts, and a reviewer who filtered to HIGH risk and sees
nothing needs to know which one it is. The loading state and the error state (with a retry)
are separate too.

## Keyboard shortcuts, and the rule that matters

`A` approves and `R` rejects, so a reviewer can work the queue without the mouse. **The
shortcut is skipped while a field has focus** — a reviewer typing "A" into the comment box
must not approve the case.

## The pilot page's own test found a false green

The `pageCode()` helper strips comments and strings so that a source check reads the
**code** rather than the **prose** — and it was four regexes, and they were wrong:

- a `//` inside `http://localhost:8080` was read as the start of a comment,
- and a string regex that permitted newlines matched from one quote to the next
  **unrelated** one.

So the "code" the checks read was **6% of the script** (1609 characters of 29278), and a
page that persisted the API key in `localStorage` **passed every check**. The stripper is
now a **tokenizer** that tracks code / line-comment / block-comment / single-quoted-string /
double-quoted-string state one character at a time — and it has **its own test**, because an
instrument that measures nothing is worse than no instrument.

The rewrite also surfaced two things a green suite had hidden:

- the page legitimately **reads** `actorId` (the audit trail), so the "no reviewer identity"
  check had to be narrowed to the request-body construction rather than the whole file;
- an unknown step rendered as `flow.steps.NATIONAL_ID` — the shape of a missing translation,
  which reads as a bug in the app rather than as a step. `stepName()` now falls back to the
  step's own code.

## The `import.meta.glob` gotchas are written down

Both were got wrong first and both are recorded in `src/vite-env.d.ts`:

- the path is **root-relative** (`/public/pilot-review.html`), not file-relative — and a glob
  that matches nothing is an empty object, not an error, so the failure is silent;
- with `eager: true` and `query: '?raw'` the value is a **module namespace**
  (`{default: "..."}`), not a string.

## Tests

Four new files hold 28 tests between them, plus the pilot page's 14:

| File | Tests | Covers |
|---|---|---|
| `src/features/review/reviewApi.test.ts` | 10 | The two credentials, the two-queue merge, the de-duplication, every filter sent to the server, no identity field in the body, the refusal propagating with its message |
| `src/features/review/ReviewCaseDetail.test.tsx` | 10 | The facts, the reason-code select, confirm-before-reject, an approval that is *not* confirmed, the refusal shown verbatim |
| `src/features/review/ReviewQueuePage.test.tsx` | 8 | The empty states, the loading state, keyboard approval, no approval while typing, the refusal with no false success |
| `src/features/pilot/pilotReviewPage.test.ts` | 14 | The page's structure, the no-`localStorage` rule, the stripper itself |

**The teeth checks were run and each one failed as it should before being restored:**

| Injected defect | What failed |
|---|---|
| The shortcut ignoring field focus | The "does not approve while typing" test |
| The filters dropped from the query | The "sends every filter to the server" test |
| The API key sent to the decision route | The "staff token and not the API key" test |
| The rejection confirmation removed | The "declined confirmation sends nothing" test |
| `reviewerId` added to the decision body | The "no identity field" test — **after** the stripper was fixed |
| `localStorage.setItem` added to the page | The "no localStorage" test |

## Verification

- `npm run test` — **324 tests pass across 27 files**
- `npm run build` — clean; `ReviewQueuePage-De3xUrFE.js` is its own lazy chunk, 14.56 kB
- `npm run lint` — clean
- `npm run check:i18n` — 230 keys in both locales, all used, placeholders match

The API's full suite is **314 tests, 0 failures**.

## One awkward truth, stated rather than hidden

A page opened from `file://` sends **`Origin: null`**, so `null` must be on the API's CORS
allow-list for the pilot page to work at all. The page says so in its own header instead of
failing mysteriously.

## Not in this PR

The API half — `ReviewController` and the exception→status mapping — is in `ekyc-api`, in
`PR-9.11-9.12-review-surface.md`. The real providers (10.3, 10.4), the acceptance run
(9.15), the performance tests (10.5) and the hardening buffer (10.9) are still open.

🤖 Generated with [puku-cli](https://puku.sh)
