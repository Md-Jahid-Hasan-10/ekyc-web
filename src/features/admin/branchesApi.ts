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
  /** The district, or null. */
  district: string | null;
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
  /** The district, or null. */
  district?: string | null;
  /** The status to set, or null to leave it as it is. */
  status?: string | null;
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
