#!/usr/bin/env node
/**
 * The i18n check.
 *
 * <p><strong>Why this is a build-failing check and not a lint warning.</strong> A missing
 * Bangla translation is a defect, not a follow-up: the customer sees the raw key, in the
 * middle of a verification journey they cannot easily abandon. MASTER.md task 6.9 says
 * "Missing translations are a defect, not a follow-up", and the only way that is true is if
 * the build refuses to go green with a key missing.
 *
 * <p>It fails on three things:
 *
 * <ol>
 *   <li><strong>A key present in one locale but not the other.</strong> The catalogues are
 *       structurally identical by construction — they are two objects with the same shape —
 *       so any difference is a translation that was added to one side and forgotten on the
 *       other.</li>
 *   <li><strong>A key that is never used in the code.</strong> An unused key is a message
 *       that was written for a screen that no longer exists, or a screen that was renamed.
 *       Either way it is dead weight that will drift from what the code actually says, and
 *       it hides the fact that the string the customer sees was never translated at all.</li>
 *   <li><strong>A placeholder that does not match between the locales.</strong> A Bangla
 *       string that drops {@code {phone}} renders a sentence that tells the customer a code
 *       was sent to a number that is not in the message. A Bangla string with an EXTRA
 *       placeholder renders a literal {@code {name}} in front of the customer. Both are worse
 *       than a compile error, because neither looks like an error.</li>
 * </ol>
 *
 * <p>Run it with {@code npm run check:i18n}. It exits non-zero on any failure.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');

/**
 * The catalogue files, keyed by locale.
 *
 * <p><strong>WHY EACH LOCALE IS ITS OWN FILE.</strong> The catalogue is customer-facing
 * copy that a translator has to read, and one file holding two languages is one file in
 * which the two languages drift apart — a string added to one side and forgotten on the
 * other is invisible when they are interleaved. Separate files make the drift obvious.
 *
 * <p><strong>WHY THE PATHS ARE NAMED HERE RATHER THAN DISCOVERED.</strong> The runtime
 * assembles the same two catalogues by importing them by name
 * ({@code src/i18n/index.tsx}), and this script has to read the same two files. If the
 * script discovered the catalogues by walking a directory while the runtime imported them
 * by name, the two could disagree — the script would check a file the app never loads.
 * Naming both here keeps the check and the runtime pointed at the same two files.
 */
const CATALOGUE_FILES = {
  bn: join(SRC, 'i18n', 'locales', 'bn', 'index.ts'),
  en: join(SRC, 'i18n', 'locales', 'en', 'index.ts'),
};

/**
 * Reads the two catalogues out of the TypeScript source.
 *
 * <p>The catalogues are not duplicated into a JSON file. A JSON file and a TypeScript file
 * are two places to change when a translation is added, and the second one is always
 * forgotten. So the source is read and evaluated.
 *
 * <p><strong>Why the catalogue is extracted as a BLOCK rather than by rewriting the whole
 * file.</strong> An earlier version stripped TypeScript syntax from the entire file with
 * regular expressions, and broke the moment the file gained a const with a type annotation
 * the strippers did not cover. Extracting just the two {@code export const bn = {...}}
 * blocks and evaluating those is a much smaller surface: the block is a plain object literal
 * and needs almost no rewriting.
 *
 * <p><strong>Why the marker is the exact literal it is.</strong> The marker includes the
 * {@code : MessageTree} type annotation, so a catalogue that drops the annotation is
 * reported as "could not find" rather than silently skipped. A catalogue that is renamed
 * or moved is a build failure, not a check that quietly passes over a file it cannot read.
 */
function loadCatalogues() {
  const extract = (name) => {
    const file = CATALOGUE_FILES[name];
    const source = readFileSync(file, 'utf8');
    const marker = `export const ${name}: MessageTree = {`;
    const start = source.indexOf(marker);
    if (start === -1) {
      throw new Error(`could not find '${marker}' in ${file}`);
    }

    // Walk the braces from the opening one to find the matching close.
    const open = source.indexOf('{', start);
    let depth = 0;
    let end = -1;
    for (let i = open; i < source.length; i++) {
      const character = source[i];
      if (character === '{') {
        depth++;
      } else if (character === '}') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end === -1) {
      throw new Error(`unbalanced braces in the '${name}' catalogue`);
    }

    return source.slice(open, end + 1);
  };

  const bnSource = extract('bn');
  const enSource = extract('en');

  // eslint-disable-next-line no-new-func
  const factory = new Function(`return { bn: ${bnSource}, en: ${enSource} };`);
  return factory();
}

/**
 * Flattens a nested catalogue into dotted keys.
 *
 * <p>The tree is not a uniform two levels — {@code auth.login.title} is three — so the
 * flattening is recursive. A leaf is a string; anything else is a group to descend into.
 */
function flatten(tree, prefix = '') {
  const flat = new Map();
  for (const [namespace, value] of Object.entries(tree)) {
    const key = `${prefix}${namespace}`;
    if (typeof value === 'string') {
      flat.set(key, value);
    } else {
      for (const [innerKey, innerValue] of flatten(value, `${key}.`)) {
        flat.set(innerKey, innerValue);
      }
    }
  }
  return flat;
}

/** The placeholder names in a template. */
function placeholders(template) {
  return [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1]);
}

/**
 * Every source file under src/, excluding the test directory and the catalogue files
 * themselves.
 *
 * <p><strong>WHY THE {@code locales} DIRECTORY IS EXCLUDED BY NAME.</strong> The "unused
 * key" check works by searching the app's own source for each key. If the catalogues were
 * part of that corpus, then any key mentioned in a catalogue comment — or written as a
 * dotted literal in a translator's note — would count as used, and the check would
 * silently stop finding unused keys. The exclusion is by DIRECTORY name rather than by
 * file suffix, so it keeps working when the catalogue moves, splits, or gains a
 * per-namespace file.
 */
function sourceFiles() {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        if (entry === 'test' || entry === 'node_modules' || entry === 'locales') {
          continue;
        }
        walk(full);
      } else if (/\.tsx?$/.test(entry)) {
        files.push(full);
      }
    }
  };
  walk(SRC);
  return files;
}

const catalogues = loadCatalogues();
const bn = flatten(catalogues.bn);
const en = flatten(catalogues.en);

const problems = [];

/**
 * Finds the namespaces whose keys are reached through a dynamic segment.
 *
 * <p>A template literal like {@code `flow.steps.${stepType}`} opens with a namespace and
 * then interpolates. The namespace prefix before the first {@code ${}} is the one being
 * built dynamically.
 *
 * @param {string} code the concatenated source
 * @returns {Set<string>} the dynamically-built namespaces
 */
function detectDynamicNamespaces(code) {
  const namespaces = new Set();
  const pattern = /`([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*)\.\$\{/g;

  for (const match of code.matchAll(pattern)) {
    const namespace = match[1];
    if (namespace !== undefined) {
      namespaces.add(namespace);
    }
  }

  return namespaces;
}

// ---------------------------------------------------------------------------
// 1. A key in one locale but not the other
// ---------------------------------------------------------------------------
for (const key of bn.keys()) {
  if (!en.has(key)) {
    problems.push(`missing in 'en': ${key}`);
  }
}
for (const key of en.keys()) {
  if (!bn.has(key)) {
    problems.push(`missing in 'bn': ${key}`);
  }
}

// ---------------------------------------------------------------------------
// 2. Placeholders that do not match between the locales
// ---------------------------------------------------------------------------
for (const [key, bnValue] of bn) {
  const enValue = en.get(key);
  if (enValue === undefined) {
    continue;
  }

  const bnPlaceholders = placeholders(bnValue).sort();
  const enPlaceholders = placeholders(enValue).sort();

  if (bnPlaceholders.join(',') !== enPlaceholders.join(',')) {
    problems.push(
      `placeholder mismatch: ${key}\n` +
        `    bn has [${bnPlaceholders.join(', ')}]\n` +
        `    en has [${enPlaceholders.join(', ')}]`,
    );
  }
}

// ---------------------------------------------------------------------------
// 3. A key that is never used in the code
// ---------------------------------------------------------------------------
const code = sourceFiles()
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');

for (const key of bn.keys()) {
  // A key counts as used when the code mentions it. The full dotted path is the strong
  // signal. The leaf name is the weak one, and it exists because a key is sometimes built
  // from parts at runtime — `t(`flow.${stepType}.title`)` for a step type the server
  // chose — so the leaf matches a string that is built rather than written out.
  const leaf = key.split('.').pop() ?? key;
  const used =
    code.includes(`'${key}'`) ||
    code.includes(`"${key}"`) ||
    code.includes('`' + key + '`') ||
    code.includes('.' + leaf + "'") ||
    code.includes('.' + leaf + '`');

  if (!used) {
    problems.push(`unused key: ${key}`);
  }
}

// ---------------------------------------------------------------------------
// 3b. A key reached only through a DYNAMIC segment
// ---------------------------------------------------------------------------
// The check above is a literal search, so a key built at runtime is invisible to it.
// The flow step names are the case that matters: the step type comes from the SERVER, so
// the code writes `t(`flow.steps.${stepType}`)` and never writes `flow.steps.PHONE_OTP`
// out by hand. A literal search would report all nine step names as unused, and the
// obvious "fix" — deleting them — would break the customer-facing step titles.
//
// So a namespace whose keys are all reached through one dynamic segment is recognised.
// The pattern is a template literal that opens with the namespace and interpolates
// something. `flow.steps.${stepType}` matches `flow.steps.` followed by `${`.
const dynamicNamespaces = detectDynamicNamespaces(code);

for (const key of bn.keys()) {
  const namespace = key.split('.').slice(0, -1).join('.');
  if (dynamicNamespaces.has(namespace)) {
    const leaf = key.split('.').pop() ?? key;
    // The leaf must still appear somewhere — as a literal, or as a member of a constant
    // the server's enum defines. `PHONE_OTP` appears in the code, so the key is real.
    const leafUsed =
      code.includes(leaf) ||
      code.includes(`'${leaf}'`) ||
      code.includes(`"${leaf}"`) ||
      code.includes('`' + leaf + '`');
    if (leafUsed) {
      // Remove the "unused key" problem we added above for this key.
      const problem = `unused key: ${key}`;
      const index = problems.indexOf(problem);
      if (index !== -1) {
        problems.splice(index, 1);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
if (problems.length > 0) {
  console.error(`i18n check FAILED — ${problems.length} problem(s):\n`);
  for (const problem of problems) {
    console.error(`  - ${problem}`);
  }
  console.error('');
  process.exit(1);
}

console.log(`i18n check OK — ${bn.size} key(s) in both locales, all used, placeholders match.`);
