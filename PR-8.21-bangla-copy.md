# Bangla copy for the full customer journey

Task 8.21 — MASTER.md. Branch `feat/8.21-bangla-copy`, base `main`.

> ## ⚠️ Native-speaker review has NOT happened
>
> Every Bangla string in this PR was written by an engineer. MASTER.md task 8.21 requires a
> native-speaker review of every string before the pilot, and that review has **not** taken
> place. The copy is plain, natural Bangla written to the task's quality bar, but "written to
> that bar" is not the same as "approved by a native speaker", and nothing goes to the pilot
> until it is. It is tracked as its own row on the pilot checklist in `taskbreakdown.md` —
> "Bangla copy reviewed by a native speaker".

## Summary

- The catalogue now lives in the layout MASTER.md asks for: `src/i18n/locales/bn/` and
  `src/i18n/locales/en/`, one file per locale, with the shared types in `locales/types.ts`.
  `src/i18n/locales.ts` is deleted.
- **Bangla numerals** everywhere a Bangla reader expects them: the step counter reads
  `ধাপ ৩ এর ৫`, the resend countdown counts in Bangla digits, the OTP screen says
  `আমরা {phone} নম্বরে ৬ সংখ্যার কোড পাঠিয়েছি।`. Phone numbers and customer references
  stay in Latin digits — they are read out or quoted and must match exactly.
- **Every error message now names a remedy**, not just a diagnosis —
  `ছবিটি খুব অন্ধকার। আরও আলোর জায়গায় তুলুন।` rather than `ছবিটির মান ঠিক মতো হয়নি।`.
  The questionnaire's length limits carry the limit as a placeholder, so the customer is
  told *how* short is too short.
- The face-match copy from task 10.8 is deliberately **untouched** — "your face did not
  match" is still never said.

## Two design decisions worth a reviewer's attention

**The numerals go through the i18n context, not a free function at each call site.** The
digits a number is written in depend on the *locale*, not on the caller. A call site that
converted unconditionally showed an English reader "Step ৩ of ৫". Putting the conversion on
the context as `numeral` makes it right by construction — the same call site produces
`ধাপ ৩ এর ৫` in Bangla and `Step 3 of 5` in English, with no condition at the call site.

**`check-i18n.mjs` had to change, and one of its changes was a trap.** The script excluded
the catalogue from its "used keys" corpus by matching the *filename* `locales.ts`. The
moment the file became a directory, that exclusion stopped matching — and both catalogues
would have fallen into the corpus, silently disabling the unused-key check. The exclusion is
now on the `locales` **directory**. The script also reads each locale from its own file, so a
renamed or moved catalogue is a build failure rather than a silently skipped file.

## Tests

`src/i18n/i18n.test.tsx` is new — 18 tests. It covers what `check-i18n.mjs` cannot see:
the script compares the two catalogues to *each other*, so a catalogue that is complete but
unreachable passes it and shows the customer `flow.otp.send` on the screen. The new test
iterates every key in each catalogue and asserts it resolves, that its message is a
sentence rather than the key itself, that every `errors.*` message names a remedy, and that
the face-match copy rule still holds.

The teeth checks were run, and each one failed as it should before being restored:

| Injected defect | What failed |
|---|---|
| Locale-blind numeral conversion | 2 tests — the English reader was getting "Step ৩ of ৫" |
| `common.stepOf` deleted from the English catalogue | `i18n check FAILED — missing in 'en': common.stepOf` |
| A dotted literal inside the Bangla catalogue | The key was still reported unused — proving the directory exclusion works |
| A key removed from the runtime catalogue only | The resolution test — the one thing the script cannot catch |

## Verification

`5fb8af3` was checked out clean in its own worktree and the whole gate run there:

- `npm run check:i18n` — 150 keys in both locales, all used, placeholders match
- `npm run typecheck` — clean
- `npm run lint` — clean, `--max-warnings 0`
- `npm run test` — 282 tests pass across 23 files
- `npm run build` — clean

🤖 Generated with [puku-cli](https://puku.sh)
