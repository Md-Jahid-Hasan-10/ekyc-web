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
  /** The district's CODE — the code the customer's answer carries. */
  districtCode?: string;
  /** The thana's name. */
  thana?: string;
  /** The thana's CODE — the code the customer's answer carries. */
  thanaCode?: string;
  /** The branch's street address. */
  address?: string;
  /** The shortlist this branch belongs to, for a shortlist mode. */
  shortlistId?: string;
}

/**
 * One district, and the thanas of it in which this bank has a branch.
 *
 * <p><strong>THE GROUPS ARE BUILT FROM THE BRANCHES, NOT FROM THE COUNTRY.</strong> The
 * customer is asked which district they are in, and a district in which this bank has no
 * branch would be a dead end — the next question could not be answered. So the districts
 * are the districts this bank has a branch in, and nothing else. The country has 64 of
 * them; this bank has as many as it has branches.
 */
export interface DistrictGroup {
  /** The district's code — what the customer's answer carries. */
  code: string;
  /** The district's name, as the bank spells it. */
  name: string;
  /** The thanas of it in which this bank has a branch. */
  thanas: ThanaGroup[];
}

/**
 * One thana, and the bank's branches in it.
 */
export interface ThanaGroup {
  /** The thana's code — what the customer's answer carries. */
  code: string;
  /** The thana's name. */
  name: string;
  /** The bank's branches in this thana. */
  branches: Branch[];
}

/**
 * Reads the branch-selection mode out of a step's config.
 *
 * <p><strong>AND WHY A MISSING MODE IS NOT ALWAYS "THE BANK ASSIGNS".</strong> A mode
 * the tenant named is honoured exactly — {@code BANK_FIXED}, {@code FIXED} and
 * {@code AUTO_ASSIGN} all mean the customer does not choose, and the client shows no
 * picker for them.
 *
 * <p>But a mode that is MISSING — or one this client does not recognise — is not the same
 * thing as a mode that says "the bank assigns". A tenant's published configuration is a
 * document the tenant wrote, and a document with no branch mode in it is not a statement
 * that the customer does not choose; it is a statement that nobody said anything.
 *
 * <p><strong>THE BRANCH LIST IS THE SIGNAL, AND IT IS THE STRONGER ONE.</strong> The
 * server only sends a branch list when the customer is meant to choose from it, so a
 * config with a branch list and no mode means "the customer chooses". Getting this
 * wrong was a real defect: the client showed "Your branch has already been assigned",
 * rendered NO picker, and submitted an empty branch id — which the server refused with
 * "branchId — is required". The customer was stuck on a step they could neither complete
 * nor see, and the message told them the bank had already chosen for them, which was
 * not true of anything.
 *
 * <p><strong>AND A CONFIG WITH NO BRANCH LIST AND NO MODE IS STILL BANK_FIXED.</strong>
 * There is nothing to choose from, so a picker would be a picker over an empty list. The
 * step's own "this bank has no branches" message is what the customer should see there,
 * and that is the step's job — not the mode's.
 *
 * @param config the step's config, as the server sent it
 * @returns the mode
 */
export function readBranchMode(
  config: Record<string, unknown> | undefined,
): BranchSelectionMode {
  const raw = config?.['mode'] ?? config?.['branchSelectionMode'];

  if (typeof raw === 'string' && raw.trim() !== '') {
    const mode = normaliseMode(raw);
    // THE TENANT NAMED A MODE THIS CLIENT KNOWS. IT WINS.
    //
    // Including BANK_FIXED: a bank that said "the customer does not choose" must be
    // obeyed, even though the server also sends the branch list for every mode.
    if (mode !== 'BANK_FIXED' || !isUnrecognised(raw)) {
      return mode;
    }
  }

  // NO MODE, OR A MODE THIS CLIENT DOES NOT KNOW.
  //
  // The LIST decides. A branch list is only ever sent when there is something to
  // choose from, so a list means the customer chooses — and a config with no list
  // means there is nothing to choose from, so the bank assigns.
  return hasBranchList(config) ? 'CUSTOMER_SELECT' : 'BANK_FIXED';
}

/**
 * Whether a mode string is one this client does not recognise.
 *
 * <p><strong>WHY "UNRECOGNISED" IS DISTINGUISHED FROM "BANK_FIXED".</strong> The two
 * look the same after mapping — both come out as {@code BANK_FIXED} — but they mean
 * different things. A mode the client KNOWS is the bank's decision and is obeyed. A mode
 * the client does not know is a spelling it has not been taught, and the branch list is
 * then the only evidence about what the bank wanted.
 *
 * @param raw the mode as the server wrote it
 * @returns true when the client does not know this mode
 */
function isUnrecognised(raw: string): boolean {
  const upper = raw.trim().toUpperCase();
  return (
    upper !== 'BANK_FIXED' &&
    upper !== 'FIXED' &&
    upper !== 'AUTO_ASSIGN' &&
    upper !== 'CUSTOMER_SELECT' &&
    upper !== 'CUSTOMER_SELECT_WITHIN_SHORTLIST'
  );
}

/**
 * Whether the config carries a branch list the customer could choose from.
 *
 * <p><strong>AN EMPTY LIST IS NOT A LIST.</strong> A bank with no branches is a bank that
 * cannot take an application, and the customer should be told that — not shown a picker
 * over nothing.
 *
 * @param config the step's config, as the server sent it
 * @returns true when there is at least one branch to choose from
 */
export function hasBranchList(config: Record<string, unknown> | undefined): boolean {
  const raw = config?.['branches'];
  return Array.isArray(raw) && raw.length > 0;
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
      districtCode:
        typeof branch['districtCode'] === 'string' ? branch['districtCode'] : undefined,
      thana: typeof branch['thana'] === 'string' ? branch['thana'] : undefined,
      thanaCode: typeof branch['thanaCode'] === 'string' ? branch['thanaCode'] : undefined,
      address: typeof branch['address'] === 'string' ? branch['address'] : undefined,
      shortlistId:
        typeof branch['shortlistId'] === 'string' ? branch['shortlistId'] : undefined,
    });
  }
  return branches;
}

/**
 * Reads the shortlist the customer may choose from.
 *
 * <p><strong>WHY THE SHORTLIST IS READ FROM THE CONFIG AND NOT INFERRED.</strong> The
 * shortlist is the tenant's configuration. Under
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
    districtCode:
      typeof branch['districtCode'] === 'string' ? branch['districtCode'] : undefined,
    thana: typeof branch['thana'] === 'string' ? branch['thana'] : undefined,
    thanaCode: typeof branch['thanaCode'] === 'string' ? branch['thanaCode'] : undefined,
  };
}

/**
 * Groups the branches into the cascade the customer walks.
 *
 * <p><strong>THE CASCADE IS BUILT FROM THE BRANCHES AND NOT FROM THE COUNTRY.</strong>
 * The customer is asked three questions — which district, which thana of that district,
 * which branch — and each answer has to have an answer to the next. A district in which
 * this bank has no branch has no next answer, so it is not offered; a thana of that
 * district in which this bank has no branch is not offered either.
 *
 * <p><strong>AND A BRANCH WITH NO PLACE IS LEFT OUT ENTIRELY.</strong> A branch with no
 * district and no thana is in no district and no thana, so the cascade cannot offer it
 * under any answer. The customer's cascade is the bank's branches arranged by where they
 * are, and a branch that says where it is not is not in it.
 *
 * <p><strong>AND THE ORDER IS THE ORDER THE BRANCHES CAME IN.</strong> The server
 * already sorted them — by the country's own list of districts, and by each district's
 * own list of thanas — and re-sorting here would put the customer's list in a different
 * order from the administrator's, for no reason.
 *
 * @param branches the branches to offer
 * @returns the districts, each with its thanas, each with its branches
 */
export function groupByPlace(branches: Branch[]): DistrictGroup[] {
  const districts = new Map<string, DistrictGroup>();
  const thanasByDistrict = new Map<string, Map<string, ThanaGroup>>();

  for (const branch of branches) {
    const districtCode = branch.districtCode;
    const thanaCode = branch.thanaCode;

    if (districtCode === undefined || districtCode === '' ||
        thanaCode === undefined || thanaCode === '') {
      // A BRANCH WITH NO PLACE IS IN NO CASCADE.
      continue;
    }

    if (!districts.has(districtCode)) {
      districts.set(districtCode, {
        code: districtCode,
        name: branch.district ?? districtCode,
        thanas: [],
      });
      thanasByDistrict.set(districtCode, new Map());
    }

    const thanas = thanasByDistrict.get(districtCode);
    if (thanas === undefined) {
      continue;
    }

    if (!thanas.has(thanaCode)) {
      const group: ThanaGroup = {
        code: thanaCode,
        name: branch.thana ?? thanaCode,
        branches: [],
      };
      thanas.set(thanaCode, group);
      districts.get(districtCode)?.thanas.push(group);
    }

    thanas.get(thanaCode)?.branches.push(branch);
  }

  return Array.from(districts.values());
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
            (branch.district ?? '').toLowerCase().includes(needle) ||
            (branch.thana ?? '').toLowerCase().includes(needle),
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
