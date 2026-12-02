/**
 * The types for the capture-quality threshold drift check.
 *
 * <p><strong>WHY THE SCRIPT HAS A DECLARATION FILE.</strong> The script is written in
 * plain JavaScript, because it runs with {@code node} directly and has to work before
 * any build step. That does not mean it is untyped: the comparison is the part with
 * the logic in it, and the tests call it directly with two objects. A declaration file
 * gives that call a type without asking the script to become TypeScript — which would
 * mean a build step, which is the thing the script exists to avoid needing.
 *
 * <p>The declarations mirror {@code scripts/check-thresholds.mjs}. If the script's
 * shape changes, this has to change with it.
 */

/** The threshold groups the contract defines. */
export const GROUPS: string[];

/**
 * The threshold values in a file, without the comments.
 *
 * @param document the parsed file
 * @returns the file's threshold values
 */
export function withoutComments(
  document: Record<string, unknown>,
): Record<string, unknown>;

/**
 * The leaf paths of a threshold tree, with their values.
 *
 * @param tree the thresholds
 * @param prefix the path so far
 * @returns every leaf path and its value
 */
export function flatten(
  tree: Record<string, unknown>,
  prefix?: string,
): Map<string, unknown>;

/**
 * Compares the original thresholds against the mirror.
 *
 * @param original the source of truth, as parsed JSON
 * @param mirror the copy, as parsed JSON
 * @returns the problems; empty when the two agree
 */
export function compareThresholds(
  original: Record<string, unknown>,
  mirror: Record<string, unknown>,
): string[];
