#!/usr/bin/env node
/**
 * The capture-quality threshold drift check.
 *
 * <p><strong>What this proves.</strong> The browser and the server have to agree on
 * the capture-quality thresholds, because there are TWO checks on a customer's photo:
 *
 * <ul>
 *   <li>the <strong>in-browser</strong> check (MASTER.md task 8.16) — a UX affordance
 *       that says "the photo is too dark" before the customer uploads it;</li>
 *   <li>the <strong>server-side</strong> gate (MASTER.md task 8.13) — the AUTHORITATIVE
 *       check, because a client can bypass the browser's check entirely.</li>
 * </ul>
 *
 * <p>If the two disagree, the customer is stuck. They hold a photo up to the camera, the
 * browser says "that is fine", they upload it, and the server rejects it with
 * {@code DOCUMENT_QUALITY_FAILED} and no explanation of what was wrong with a photo the
 * browser just approved. That failure is invisible from inside either repo — the
 * browser's copy is correct on its own terms, and the server's copy is correct on its
 * own terms.
 *
 * <p><strong>Why this is a script and not a shared jar.</strong> MASTER.md says the
 * {@code ekyc-web} repo is independent of the Java build and never imports the contracts
 * jar, so a frontend change can never break the Java build. A Java constant therefore
 * cannot reach the browser without either a codegen step — which is a SECOND copy of the
 * numbers and a build-order dependency the web repo does not have — or the browser
 * fetching the numbers from the API at runtime, which would make the client check only
 * as good as the network and would let it silently degrade to "no check" when the fetch
 * failed.
 *
 * <p>A JSON file that both sides read is the one option that needs no pipeline and no
 * runtime dependency. What it needs is a GATE, and this script is the gate: it fails the
 * CI build on a mismatch, so the agreement is proved rather than hoped for.
 *
 * <p><strong>WHAT IS COMPARED.</strong> The threshold VALUES, not the comments. The
 * comments in the two files legitimately differ — the mirror's header says "DO NOT EDIT
 * THIS FILE", and the original's does not — so comparing them would fail on a correct
 * pair of files. What must agree is every number that changes what a metric MEANS: the
 * thresholds themselves, and the parameters that alter the metric's meaning (the
 * analysis width, the luminance cut-off, the frame inset).
 *
 * <p><strong>WHAT ELSE IS CHECKED.</strong> Three things beyond equality, because
 * equality alone is not enough to catch a copy that was made badly:
 *
 * <ol>
 *   <li><strong>Every group is present in both.</strong> A group added to the original
 *       and forgotten in the mirror is a threshold the browser does not have at all —
 *       and a missing group in the mirror means the browser falls back to a default,
 *       which is exactly the silent disagreement the contract exists to prevent.</li>
 *   <li><strong>No EXTRA groups in the mirror.</strong> A group the browser has and the
 *       server does not is a threshold that only the client knows about, and the client
 *       is the side that can be bypassed.</li>
 *   <li><strong>The threshold GROUPS are the ones the contract defines.</strong> A typo
 *       — {@code autoCrops} instead of {@code autoCrop} — would otherwise pass the
 *       equality check as long as both files had the typo.</li>
 * </ol>
 *
 * <p>Run it with {@code npm run check:thresholds}. It exits non-zero on any failure.
 *
 * <p><strong>THE SHAPE OF THIS FILE.</strong> The comparison is a pure function,
 * {@link compareThresholds}, and the command-line part is a thin wrapper around it. That
 * split is what lets the tests call the comparison DIRECTLY, with two in-memory objects,
 * instead of writing broken files to a temporary directory and spawning a process for
 * every case.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The threshold groups the contract defines.
 *
 * <p>The names are fixed here rather than derived from either file, so a typo that
 * appears in BOTH files is still caught: the equality check would be comparing two
 * identically-wrong files and would pass.
 */
export const GROUPS = ['blur', 'glare', 'exposure', 'frame', 'autoCrop'];

/**
 * The threshold values in a file, without the comments.
 *
 * <p>The {@code $comment} keys are documentation, not data. They are stripped at every
 * level so that only the numbers are compared — the two files' comments legitimately
 * differ, because the mirror's header tells the reader not to edit it.
 *
 * @param {Record<string, unknown>} document the parsed file
 * @returns {Record<string, unknown>} the file's threshold values
 */
export function withoutComments(document) {
  const result = {};

  for (const [key, value] of Object.entries(document)) {
    if (key === '$comment') {
      continue;
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      result[key] = withoutComments(value);
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * The leaf paths of a threshold tree, with their values.
 *
 * <p>A path like {@code blur.minVariance} is a single comparable fact about the
 * contract. Flattening to paths means a difference can be reported as "this number
 * differs" rather than as a diff of two nested objects.
 *
 * @param {Record<string, unknown>} tree the thresholds
 * @param {string} prefix the path so far
 * @returns {Map<string, unknown>} every leaf path and its value
 */
export function flatten(tree, prefix = '') {
  const leaves = new Map();

  for (const [key, value] of Object.entries(tree)) {
    const path = prefix === '' ? key : `${prefix}${key}`;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      for (const [innerPath, innerValue] of flatten(value, `${path}.`)) {
        leaves.set(innerPath, innerValue);
      }
    } else {
      leaves.set(path, value);
    }
  }

  return leaves;
}

/**
 * The keys that are not threshold GROUPS.
 *
 * <p>The version and the date are metadata about the threshold set rather than
 * thresholds. They are compared like everything else — the version is how a consumer
 * knows the SET changed — but they are not groups, and a group check that counted them
 * would report them as unknown groups.
 */
const METADATA_KEYS = ['version', 'updatedAt'];

/**
 * Compares the original thresholds against the mirror.
 *
 * <p>This is the whole check, as a pure function. It reads nothing and writes nothing,
 * so the tests can call it with two objects and read the problems back.
 *
 * @param {Record<string, unknown>} original the source of truth, as parsed JSON
 * @param {Record<string, unknown>} mirror the copy, as parsed JSON
 * @returns {string[]} the problems; empty when the two agree
 */
export function compareThresholds(original, mirror) {
  const problems = [];

  const originalThresholds = withoutComments(original);
  const mirrorThresholds = withoutComments(mirror);

  const originalGroups = Object.keys(originalThresholds).filter(
    (key) => !METADATA_KEYS.includes(key),
  );
  const mirrorGroups = Object.keys(mirrorThresholds).filter(
    (key) => !METADATA_KEYS.includes(key),
  );

  // -------------------------------------------------------------------------
  // 1. The group sets must match
  // -------------------------------------------------------------------------
  for (const group of originalGroups) {
    if (!mirrorGroups.includes(group)) {
      problems.push(`missing in the mirror: '${group}' — the browser has no thresholds for it`);
    }
  }
  for (const group of mirrorGroups) {
    if (!originalGroups.includes(group)) {
      problems.push(`extra in the mirror: '${group}' — the server has no thresholds for it`);
    }
  }

  // -------------------------------------------------------------------------
  // 2. The groups must be the ones the contract defines
  // -------------------------------------------------------------------------
  for (const group of GROUPS) {
    if (!originalGroups.includes(group)) {
      problems.push(`the original is missing the '${group}' group`);
    }
    if (!mirrorGroups.includes(group)) {
      problems.push(`the mirror is missing the '${group}' group`);
    }
  }
  for (const group of originalGroups) {
    if (!GROUPS.includes(group)) {
      problems.push(
        `the original has an unknown group '${group}' — the contract defines ${GROUPS.join(', ')}`,
      );
    }
  }

  // -------------------------------------------------------------------------
  // 3. Every threshold value must agree
  // -------------------------------------------------------------------------
  const originalLeaves = flatten(originalThresholds);
  const mirrorLeaves = flatten(mirrorThresholds);

  for (const [path, originalValue] of originalLeaves) {
    if (!mirrorLeaves.has(path)) {
      problems.push(`missing in the mirror: '${path}'`);
      continue;
    }

    const mirrorValue = mirrorLeaves.get(path);
    // Numbers are compared by value, not by identity: 45 and 45.0 are the same
    // threshold, and a JSON file may legitimately write either.
    if (originalValue !== mirrorValue) {
      problems.push(
        `threshold mismatch: '${path}' is ${JSON.stringify(originalValue)} in the original ` +
          `and ${JSON.stringify(mirrorValue)} in the mirror`,
      );
    }
  }

  for (const path of mirrorLeaves.keys()) {
    if (!originalLeaves.has(path)) {
      problems.push(`extra in the mirror: '${path}'`);
    }
  }

  return problems;
}

// ---------------------------------------------------------------------------
// The command-line part
// ---------------------------------------------------------------------------

/**
 * The path to the JSON inside a contracts-repo checkout.
 *
 * <p>The file lives at {@code src/main/resources/capture-quality.json} in that repo.
 */
const ORIGINAL_RELATIVE_PATH = join('src', 'main', 'resources', 'capture-quality.json');

/**
 * This repo's root.
 *
 * <p><strong>WHY IT IS COMPUTED INSIDE A FUNCTION.</strong> {@code import.meta.url} is a
 * {@code file://} URL when the script is RUN, but an {@code http://} one when the module
 * is IMPORTED — which is what the tests do, to call {@link compareThresholds} directly.
 * Resolving it at module scope would make the module impossible to import, so the
 * computation happens when it is needed, and only when it is needed.
 *
 * @returns {string} the repo root
 */
function repoRoot() {
  return fileURLToPath(new URL('..', import.meta.url));
}

/**
 * Where the ORIGINAL lives.
 *
 * <p>By default it is the sibling repo on the developer's disk — the two repos are
 * checked out side by side, which is how they are worked on. In CI the contracts repo
 * is checked out somewhere else, so the path is overridable.
 *
 * <p><strong>WHY IT IS AN ENVIRONMENT VARIABLE AND NOT A CLI FLAG.</strong> The CI step
 * is a one-liner in a YAML file, and an environment variable is the thing a YAML file
 * can set without needing a shell to build an argument list. It also means the check
 * can be run in an IDE or a container with the variable set, rather than only from a
 * terminal.
 *
 * <p>The path may point at the JSON FILE ITSELF, at the directory holding it, or at the
 * contracts repo's ROOT — all three are natural things to point a person at, and a
 * person who gets it wrong should not have to read this script to work out why.
 *
 * @returns {string} the path to the original capture-quality.json
 */
function resolveOriginalPath() {
  const override = process.env['CAPTURE_QUALITY_ORIGINAL'];
  if (override !== undefined && override !== '') {
    if (override.endsWith('.json')) {
      return override;
    }
    // A directory. It is either the directory holding the file, or the repo root
    // it sits in — the second is tried too, because pointing at "the contracts
    // repo" is the natural thing to write.
    const asDirectory = join(override, 'capture-quality.json');
    if (existsSync(asDirectory)) {
      return asDirectory;
    }
    return join(override, ORIGINAL_RELATIVE_PATH);
  }

  // The default: the contracts repo, as a SIBLING of this one.
  return join(repoRoot(), '..', 'ekyc-common-contracts', ORIGINAL_RELATIVE_PATH);
}

/**
 * The mirror. This repo's copy of the same numbers.
 *
 * <p>Overridable for the same reason as the original — the check's own tests need to
 * point it at a deliberately broken copy.
 *
 * @returns {string} the path to this repo's capture-quality thresholds
 */
function resolveMirrorPath() {
  const override = process.env['CAPTURE_QUALITY_MIRROR'];
  if (override !== undefined && override !== '') {
    return override;
  }
  return join(repoRoot(), 'src', 'capture', 'qualityThresholds.json');
}

/**
 * Reads and parses a JSON file, with a message that says which file.
 *
 * @param {string} path the file to read
 * @returns {Record<string, unknown>} the parsed object
 */
function readJson(path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new Error(`could not read ${path}`);
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${path} is not valid JSON: ${error.message}`);
  }
}

/**
 * Runs the check and exits with the right code.
 *
 * <p><strong>WHY THIS IS A FUNCTION AND NOT TOP-LEVEL CODE.</strong> The tests import
 * this module to call {@link compareThresholds} directly. Top-level code would run on
 * import: it would read files, print to the console, and call {@code process.exit} —
 * which would kill the test runner.
 */
function main() {
  const originalPath = resolveOriginalPath();
  const mirrorPath = resolveMirrorPath();

  // Where the two files were looked for. Printed on demand, because "the check says
  // the original is missing" is a much harder question to answer without it, and the
  // answer depends on the LAYOUT — locally the two repos are siblings on the
  // developer's disk, and in CI the contracts repo is checked out as a sibling of the
  // workspace.
  if (process.env['CHECK_THRESHOLDS_VERBOSE'] === '1') {
    console.log(`original : ${originalPath}`);
    console.log(`mirror   : ${mirrorPath}`);
    console.log('');
  }

  // -----------------------------------------------------------------------
  // The original has to be there. Without it there is nothing to check
  // against, and a check that silently passes when the original is missing
  // is worse than no check at all — it would report "OK" while proving
  // nothing.
  // -----------------------------------------------------------------------
  let original;
  try {
    original = readJson(originalPath);
  } catch (error) {
    console.error(`threshold check FAILED — the original could not be read.\n`);
    console.error(`  - ${error.message}`);
    console.error('');
    console.error(`  The original is ${originalPath}.`);
    console.error('  Locally it is the sibling ekyc-common-contracts repo. In CI it is');
    console.error('  fetched from that repo at the pinned commit, and the path is passed');
    console.error('  in CAPTURE_QUALITY_ORIGINAL — see .github/workflows/ci.yml.');
    console.error('');
    process.exit(1);
  }

  const mirror = readJson(mirrorPath);

  const problems = compareThresholds(original, mirror);

  if (problems.length > 0) {
    console.error(`threshold check FAILED — ${problems.length} problem(s):\n`);
    for (const problem of problems) {
      console.error(`  - ${problem}`);
    }
    console.error('');
    console.error('  The original is the single source of truth:');
    console.error(`    ${originalPath}`);
    console.error('  Change it THERE, then copy it to');
    console.error(`    ${mirrorPath}`);
    console.error('');
    process.exit(1);
  }

  const count = flatten(withoutComments(original)).size;
  console.log(
    `threshold check OK — ${count} value(s) agree between the original and the mirror.`,
  );
}

// The script only runs the check when it is the entry point. When it is imported —
// by the tests — importing it has no effect beyond defining the functions.
if (process.argv[1] !== undefined && process.argv[1].endsWith('check-thresholds.mjs')) {
  main();
}
