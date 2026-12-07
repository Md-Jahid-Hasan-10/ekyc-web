/**
 * The branch-selection model.
 *
 * <p><strong>WHY THE MODE IS READ FROM THE SESSION AND NEVER GUESSED.</strong>
 * MASTER.md task 8.20 is explicit: "Do not hardcode the mode — read it from the
 * session's config. Under BANK_FIXED the branch step is server-populated, not
 * customer-executed, and the client must not ask the customer to choose."
 *
 * <p>That is not a style preference. Under {@code BANK_FIXED} the branch is bound
 * at session creation and immutable after that — the PRD says so explicitly — so
 * asking the customer to choose one would collect an answer the server is going to
 * ignore, on a step the customer cannot influence.
 *
 * <p><strong>THE TWO VALUE SETS, AND WHY BOTH ARE ACCEPTED.</strong> The canonical
 * set is the one in the shared contracts — {@code BANK_FIXED}, {@code CUSTOMER_SELECT},
 * {@code CUSTOMER_SELECT_WITHIN_SHORTLIST} — because that is what MASTER.md task 2.7
 * specifies and what the contracts' coverage test pins. The API's own
 * {@code client_settings} column, however, carries a CHECK constraint of
 * {@code CUSTOMER_SELECT | AUTO_ASSIGN | FIXED}, which is a different value set for
 * the same setting.
 *
 * <p>So the client accepts BOTH, and maps the API's set onto the canonical one:
 * {@code FIXED} is {@code BANK_FIXED} under a different name, and {@code AUTO_ASSIGN}
 * is {@code BANK_FIXED} in substance — the bank assigns the branch, so the customer
 * does not choose. The client must not crash on either, because the two sides
 * disagree and it is the client that would be blamed for the mismatch.
 *
 * <p><strong>AND WHY AN UNRECOGNISED MODE IS NOT GUESSED AT.</strong> It falls back
 * to the CONSERVATIVE mode: the customer does not choose. A picker shown by mistake
 * collects an answer that is discarded, and the customer believes they chose a
 * branch. Read-only is visibly not a choice, so the mistake is visible rather
 * than silent.
 */

/**
 * How the branch is chosen. The canonical values, from the shared contracts.
 */
export type BranchSelectionMode =
  | 'BANK_FIXED'
  | 'CUSTOMER_SELECT'
  | 'CUSTOMER_SELECT_WITHIN_SHORTLIST';

/**
 * One branch, as the server described it.
 */
export interface Branch {
  /** The branch's id — what the customer submits. */
  id: string;
  /** The branch's name, in Bangla. */
  name: string;
  /** The branch's name in English, when the tenant has one. */
  nameEn?: string;
  /** The district the branch is in, for the grouping. */
  district?: string;
  /** The shortlist this branch belongs to, for a shortlist mode. */
  shortlistId?: string;
}

/**
 * Reads the branch-selection mode out of a step's config.
 *
 * @param config the step's config, as the server sent it
 * @returns the mode
 */
export function readBranchMode(
  config: Record<string, unknown> | undefined,
): BranchSelectionMode {
  const raw = config?.['mode'] ?? config?.['branchSelectionMode'];
  if (typeof raw !== 'string') {
    return 'BANK_FIXED';
  }
  return normaliseMode(raw);
}

/**
 * Maps a mode string onto the canonical value set.
 *
 * <p><strong>THE MAPPING, AND WHY EACH PIECE IS THERE.</strong>
 *
 * <ul>
 *   <li>{@code BANK_FIXED} and {@code FIXED} are the same mode under two names —
 *       the shared contracts and the API's CHECK constraint disagree on the
 *       spelling. Both mean the bank assigns the branch.</li>
 *   <li>{@code AUTO_ASSIGN} means the bank assigns the branch too, just as a
 *       consequence of where the customer lives rather than as a policy. The
 *       customer still does not choose, so it maps to {@code BANK_FIXED}.</li>
 *   <li>{@code CUSTOMER_SELECT} and {@code CUSTOMER_SELECT_WITHIN_SHORTLIST} are
 *       the two modes where the customer chooses.</li>
 * </ul>
 *
 * @param raw the mode as the server wrote it
 * @returns the canonical mode
 */
export function normaliseMode(raw: string): BranchSelectionMode {
  switch (raw.trim().toUpperCase()) {
    case 'CUSTOMER_SELECT':
      return 'CUSTOMER_SELECT';
    case 'CUSTOMER_SELECT_WITHIN_SHORTLIST':
      return 'CUSTOMER_SELECT_WITHIN_SHORTLIST';
    case 'BANK_FIXED':
    case 'FIXED':
    case 'AUTO_ASSIGN':
      return 'BANK_FIXED';
    default:
      return 'BANK_FIXED';
  }
}

/**
 * Reads the branches out of a step's config.
 *
 * @param config the step's config, as the server sent it
 * @returns the branches
 */
export function readBranches(config: Record<string, unknown> | undefined): Branch[] {
  const raw = config?.['branches'];
  if (!Array.isArray(raw)) {
    return [];
  }

  const branches: Branch[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const branch = entry as Record<string, unknown>;
    const id = branch['id'];
    if (typeof id !== 'string' || id.length === 0) {
      continue;
    }
    const name = branch['name'];
    branches.push({
      id,
      name: typeof name === 'string' ? name : id,
      nameEn: typeof branch['nameEn'] === 'string' ? branch['nameEn'] : undefined,
      district: typeof branch['district'] === 'string' ? branch['district'] : undefined,
      shortlistId:
        typeof branch['shortlistId'] === 'string' ? branch['shortlistId'] : undefined,
    });
  }
  return branches;
}

/**
 * Reads the shortlist the customer may choose from.
 *
 * <p><strong>WHY THE SHORTLIST IS READ FROM THE CONFIG AND NOT INFERRED.</strong>
 * The shortlist is the tenant's configuration. Under
 * {@code CUSTOMER_SELECT_WITHIN_SHORTLIST} the server sends the shortlist's
 * branches — or the shortlist's id and the branches tagged with it. Either way the
 * client renders what it was given.
 *
 * @param config the step's config, as the server sent it
 * @returns the shortlist's branch ids, or null when the config does not name one
 */
export function readShortlist(
  config: Record<string, unknown> | undefined,
): string[] | null {
  const raw = config?.['shortlist'];
  if (!Array.isArray(raw)) {
    return null;
  }
  const ids: string[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string') {
      ids.push(entry);
    } else if (typeof entry === 'object' && entry !== null) {
      const id = (entry as Record<string, unknown>)['id'];
      if (typeof id === 'string') {
        ids.push(id);
      }
    }
  }
  return ids;
}

/**
 * The branch the customer can choose from, given the mode and the config.
 *
 * @param mode the mode
 * @param branches every branch the server sent
 * @param shortlist the shortlist's branch ids, if the server named one
 * @returns the branches to offer
 */
export function selectableBranches(
  mode: BranchSelectionMode,
  branches: Branch[],
  shortlist: string[] | null,
): Branch[] {
  if (mode === 'CUSTOMER_SELECT') {
    return branches;
  }
  if (mode === 'CUSTOMER_SELECT_WITHIN_SHORTLIST') {
    if (shortlist === null) {
      return [];
    }
    const allowed = new Set(shortlist);
    return branches.filter((branch) => allowed.has(branch.id));
  }
  return [];
}

/**
 * The branch the server has already fixed for the customer.
 *
 * @param config the step's config, as the server sent it
 * @returns the fixed branch, or null when the server did not name one
 */
export function readFixedBranch(
  config: Record<string, unknown> | undefined,
): Branch | null {
  const raw = config?.['assignedBranch'] ?? config?.['branch'];
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const branch = raw as Record<string, unknown>;
  const id = branch['id'];
  if (typeof id !== 'string' || id.length === 0) {
    return null;
  }
  const name = branch['name'];
  return {
    id,
    name: typeof name === 'string' ? name : id,
    nameEn: typeof branch['nameEn'] === 'string' ? branch['nameEn'] : undefined,
    district: typeof branch['district'] === 'string' ? branch['district'] : undefined,
  };
}

/**
 * Filters the branches by a search term, and groups them by district.
 *
 * <p><strong>WHY THE SEARCH MATCHES THE BANLA NAME.</strong> The customer is
 * reading Bangla, so the customer types Bangla. A search that only matched the
 * English name would find nothing for a customer who does not read English — and
 * the branch list is long, so search is not optional.
 *
 * @param branches the branches
 * @param term the search term
 * @returns the matching branches, grouped by district
 */
export function searchBranches(
  branches: Branch[],
  term: string,
): Array<{ district: string; branches: Branch[] }> {
  const needle = term.trim().toLowerCase();

  const matching =
    needle.length === 0
      ? branches
      : branches.filter(
          (branch) =>
            branch.name.toLowerCase().includes(needle) ||
            (branch.nameEn ?? '').toLowerCase().includes(needle) ||
            (branch.district ?? '').toLowerCase().includes(needle),
        );

  const groups = new Map<string, Branch[]>();
  for (const branch of matching) {
    const district = branch.district ?? '';
    const existing = groups.get(district);
    if (existing === undefined) {
      groups.set(district, [branch]);
    } else {
      existing.push(branch);
    }
  }

  return Array.from(groups.entries()).map(([district, entries]) => ({
    district,
    branches: entries,
  }));
}
