import { apiRequest, type RequestOptions } from '@/api/client';

/**
 * The bank's branches, as the admin console shows them.
 *
 * <p><strong>THE TENANT IS NEVER A PARAMETER.</strong> The tenant comes from the JWT's
 * claim, so there is no request field that could name another bank — a tenant
 * administrator can only ever reach their own bank's branches.
 */

/**
 * A branch, as the console shows it.
 */
export interface Branch {
  /**
   * The branch's code.
   *
   * <p><strong>THE CODE IS THE IDENTITY.</strong> There is no uuid: the code is what the
   * customer submits and what the case carries, so it is what the console shows and what
   * the console sends.
   */
  code: string;
  /** The branch's name, in Bangla — what the customer reads. */
  name: string;
  /** The branch's English name, or null. */
  nameEn: string | null;
  /** The district's name as the bank writes it, or null. */
  district: string | null;
  /**
   * The district's CODE, or null for a legacy branch.
   *
   * <p><strong>THE CODE AND THE BANK'S OWN SPELLING ARE BOTH CARRIED.</strong> The code
   * is what the platform validates the customer's answer against; the name is how the
   * bank spells it. A bank that spells it differently is not wrong, so the free-text
   * name is kept beside the code.
   */
  districtCode: string | null;
  /** The thana's name, or null for a legacy branch. */
  thana: string | null;
  /**
   * The thana's CODE, or null for a legacy branch.
   *
   * <p><strong>A NULL thana MEANS THE BRANCH IS LEGACY.</strong> It was seeded before the
   * platform knew about thanas, so it is in no thana and the customer's cascade can never
   * offer it. It stays in the table — the cases carry its code — but it is not offered to
   * anybody until the administrator gives it a district and a thana.
   */
  thanaCode: string | null;
  /** The branch's street address, or null. */
  address: string | null;
  /** ACTIVE or INACTIVE. */
  status: string;
  /** When the branch was created. */
  createdAt: string;
  /** When the branch was last changed. */
  updatedAt: string;
}

/**
 * What a save carries.
 *
 * <p><strong>THE STATUS IS OPTIONAL, AND AN ABSENT STATUS MEANS "LEAVE IT AS IT IS".</strong>
 * A console that sends the branch's fields for a rename would otherwise re-open a branch
 * the bank had closed — and a closed branch taking customers is a compliance problem. So
 * the status is only sent when the admin means to change it.
 */
export interface SaveBranchRequest {
  /** The branch's name, in Bangla. */
  name: string;
  /** The branch's English name, or null. */
  nameEn?: string | null;
  /** The district's CODE, or null. */
  districtCode?: string | null;
  /** The thana's CODE, or null. */
  thanaCode?: string | null;
  /** The branch's street address, or null. */
  address?: string | null;
  /** The status to set, or null to leave it as it is. */
  status?: string | null;
}

/**
 * A place — a district or a thana.
 *
 * <p><strong>ONLY IDS AND NAMES.</strong> A place is an identifier and a name, and nothing
 * else is needed to put it in a dropdown.
 */
export interface Location {
  /** The place's code. */
  code: string;
  /** The place's name, in English. */
  name: string;
  /** The place's name, in Bangla. */
  nameBn: string;
}

/**
 * The server's code for a branch code the platform refuses.
 */
export const INVALID_BRANCH_CODE = 'client.invalid_branch_code';

/**
 * The server's code for a branch that still has staff assigned to it.
 */
export const BRANCH_IN_USE_CODE = 'client.branch_in_use';

/**
 * The server's code for a branch the tenant does not have.
 */
export const UNKNOWN_BRANCH_CODE = 'client.unknown_branch';

/**
 * The server's code for a thana that does not belong to the district it was sent with.
 */
export const THANA_NOT_IN_DISTRICT_CODE = 'client.thana_not_in_district';

/**
 * The server's code for a branch name already used in that thana.
 */
export const DUPLICATE_BRANCH_NAME_CODE = 'client.duplicate_branch_name';

/**
 * Lists the calling tenant's branches — open and closed.
 *
 * <p><strong>THE ADMIN LIST SHOWS THE CLOSED BRANCHES TOO.</strong> A closed branch is
 * still in the bank's org chart, and the cases carrying its code are still in the system,
 * so a console that hid it would make it look like a branch that never existed.
 */
export async function listBranches(
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<Branch[]> {
  return apiRequest<Branch[]>({
    ...options,
    path: '/dashboard/v1/client/branches',
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Every district of the country.
 *
 * <p><strong>THIS IS THE SAME FOR EVERY TENANT.</strong> The districts of a country do not
 * belong to a bank, so the list is not scoped to one.
 */
export async function listDistricts(
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<Location[]> {
  return apiRequest<Location[]>({
    ...options,
    path: '/dashboard/v1/client/locations/districts',
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * The thanas of one district.
 *
 * <p><strong>ONLY THAT DISTRICT'S THANAS COME BACK.</strong> The admin picks a district
 * and the thana dropdown shows its thanas and nothing else — a thana of another district
 * in that list would be a selection the server then refuses.
 */
export async function listThanasOf(
  districtCode: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<Location[]> {
  return apiRequest<Location[]>({
    ...options,
    path: `/dashboard/v1/client/locations/districts/${encodeURIComponent(
      districtCode,
    )}/thanas`,
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Creates or updates a branch.
 *
 * <p><strong>THE CODE IS IN THE PATH, NOT THE BODY.</strong> The code is the branch's
 * identity, so it addresses the branch the same way it does on every other route.
 */
export async function saveBranch(
  code: string,
  payload: SaveBranchRequest,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<Branch> {
  return apiRequest<Branch>({
    ...options,
    path: `/dashboard/v1/client/branches/${encodeURIComponent(code)}`,
    method: 'PUT',
    body: payload,
    auth: 'staff',
  });
}

/**
 * Closes a branch.
 *
 * <p><strong>CLOSING IS NOT DELETING.</strong> The branch stops being offered to customers
 * and stays in the record, because the cases carry its code.
 */
export async function closeBranch(
  code: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<Branch> {
  return apiRequest<Branch>({
    ...options,
    path: `/dashboard/v1/client/branches/${encodeURIComponent(code)}/close`,
    method: 'POST',
    auth: 'staff',
  });
}

/**
 * Re-opens a closed branch.
 */
export async function openBranch(
  code: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<Branch> {
  return apiRequest<Branch>({
    ...options,
    path: `/dashboard/v1/client/branches/${encodeURIComponent(code)}/open`,
    method: 'POST',
    auth: 'staff',
  });
}
