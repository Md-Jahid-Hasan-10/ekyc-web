import { apiRequest, type RequestOptions } from '@/api/client';

/**
 * Who the signed-in staff member is.
 *
 * <p><strong>THE HEADER IS DRAWN FROM THIS, AND FROM NOTHING ELSE.</strong> The dashboard
 * header says three things about the person looking at the screen: which bank they work
 * for, what they do there, and — for a maker or a checker — which branch they work at. A
 * screen that showed a stale role, or a branch the person had been moved away from this
 * morning, is a screen that could put someone on the wrong queue.
 *
 * <p><strong>SO EVERY FACT HERE IS READ FROM THE DATABASE ON THE CALL.</strong> The access
 * token is a snapshot from the moment it was issued. A bank's administrator may move a
 * maker to another branch while that maker's token is still valid — so the branch is read
 * from the table every time, and the page reload shows the change. Nothing about the
 * header comes out of the token.
 *
 * <p><strong>AND THE TENANT IS NEVER A PARAMETER.</strong> There is no tenant in the path
 * and none in the body. The server takes it from the token, and reads it inside that
 * tenant's own scope — so the answer can only ever be the caller's own bank. A staff
 * member of one bank cannot ask about another, because there is nothing to ask it with.
 */

/**
 * The branch a maker or a checker works at.
 */
export interface AssignedBranch {
  /**
   * The branch's code.
   *
   * <p><strong>THE CODE IS THE IDENTITY.</strong> There is no uuid: the code is what the
   * customer submits and what a case carries, so it is what the console shows.
   */
  code: string;
  /** The branch's name, or null when the bank no longer has that branch. */
  name: string | null;
  /** The district's name, or null. */
  districtName: string | null;
  /** The thana's name, or null. */
  thanaName: string | null;
  /**
   * Whether the branch is still open.
   *
   * <p><strong>A CLOSED BRANCH IS STILL RETURNED, AND SAYS SO.</strong> A maker assigned to
   * a branch the bank has closed still works at that branch — the cases carry its code and
   * their queue is still that branch's. So the assignment is not hidden; it is marked.
   */
  active: boolean;
}

/**
 * The signed-in staff member.
 */
export interface CurrentStaffMember {
  /** The staff member's identifier. */
  userId: string;
  /** The address the session belongs to. */
  email: string | null;
  /** The name a person reads, or null when there is none to give. */
  displayName: string | null;
  /** The roles they hold. */
  roles: string[];
  /**
   * The friendly name of each role — "Bank Admin", "Checker", "Maker", "Platform Admin".
   *
   * <p><strong>THE SERVER OWNS THESE WORDS.</strong> The label names a role the way the
   * console's own navigation names it, so the same word appears in the header and in the
   * menu. A client-side copy of the list would be a second source of truth, and it would
   * be right until a role was added.
   */
  roleLabels: string[];
  /**
   * The bank's identifier, or null when the caller works for every bank.
   *
   * <p><strong>NULL IS A FACT, NOT AN ABSENCE.</strong> A platform administrator works for
   * every bank, so there is no one bank to name — and the value says so.
   */
  tenantId: string | null;
  /** The bank's display name, or null when the caller works for every bank. */
  tenantName: string | null;
  /**
   * The branch they work at, or null.
   *
   * <p><strong>NULL IS A FACT HERE TOO.</strong> An administrator administers the whole
   * bank, so they are at no branch. A maker who has not been assigned to one yet is also
   * at no branch — and the console says "No branch assigned" rather than inventing one.
   */
  branch: AssignedBranch | null;
}

/**
 * Reads the signed-in staff member.
 */
export async function getCurrentStaff(
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<CurrentStaffMember> {
  return apiRequest<CurrentStaffMember>({
    ...options,
    path: '/dashboard/v1/staff/me',
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Moves a staff member to a branch.
 *
 * <p><strong>THIS IS THE TENANT ADMINISTRATOR'S MOVE, AND ONLY THEIRS.</strong> The server
 * refuses everybody else, including the platform administrator — a bank's staff list is
 * that bank's own decision.
 *
 * @param userId     the staff member being moved
 * @param branchCode the branch they are moved to
 */
export async function assignStaffBranch(
  userId: string,
  branchCode: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<{ userId: string; branchCode: string }> {
  return apiRequest<{ userId: string; branchCode: string }>({
    ...options,
    path: `/dashboard/v1/client/staff/${encodeURIComponent(userId)}/branch`,
    method: 'PUT',
    body: { branchCode },
    auth: 'staff',
  });
}
