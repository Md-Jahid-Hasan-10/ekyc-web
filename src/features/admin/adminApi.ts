import { apiRequest, type RequestOptions } from '@/api/client';

/**
 * The admin console's API.
 *
 * <p><strong>THE ROUTE FAMILY IS {@code /dashboard/v1/}.</strong> Every call here carries
 * the staff JWT — the admin console is the staff app, not the bank's server-to-server
 * integration. The API's {@code JwtAuthenticationFilter} protects the whole prefix, so
 * there is no per-route credential list on this side.
 *
 * <p><strong>THE TENANT IS NEVER A PARAMETER ON THE TENANT-SCOPED CALLS.</strong> The
 * tenant comes from the JWT's claim. A caller that could name its own tenant could address
 * another bank's staff — so the tenant-scoped endpoints take no tenant at all, and the
 * platform-scoped ones take the tenant as a PATH SEGMENT because naming a tenant is the
 * platform admin's entire job.
 */

/**
 * A tenant, as the platform console shows it.
 */
export interface Tenant {
  /** The tenant's identifier. */
  id: string;
  /** The bank's name. */
  name: string;
  /** SANDBOX or PRODUCTION. */
  environment: string;
  /** ACTIVE or SUSPENDED. */
  status: string;
  /** The bank's contact address, or null. */
  contactEmail: string | null;
  /** When the tenant was created. */
  createdAt: string;
  /** When the tenant was last changed. */
  updatedAt: string;
}

/**
 * A member of a tenant's staff.
 */
export interface StaffMember {
  /** The user's identifier. */
  id: string;
  /** The login address. */
  email: string;
  /** ACTIVE or DEACTIVATED. */
  status: string;
  /** Whether they must still choose a password. */
  mustChangePassword: boolean;
  /** When they joined. */
  createdAt: string;
  /** Their last successful login, or null. */
  lastLoginAt: string | null;
  /** The roles they hold. */
  roles: string[];
  /**
   * The branch they are assigned to, or null.
   *
   * <p><strong>NULL IS A FACT, NOT AN ABSENCE.</strong> An administrator administers the
   * whole bank, so they belong to no branch; a maker or a checker belongs to exactly one,
   * and the platform refuses to create one that belongs to none. So the null means "this
   * person is not assigned to a branch", and the console shows it rather than inventing a
   * value.
   */
  branchCode: string | null;
}

/**
 * The result of creating a tenant.
 */
export interface CreatedTenant {
  /** The tenant that was created. */
  tenant: Tenant;
  /** The first administrator's address. */
  adminEmail: string;
  /** The invitation token — shown ONCE. */
  inviteToken: string;
}

/**
 * The result of an invitation.
 */
export interface StaffInvitation {
  /** The address that was invited. */
  email: string;
  /** The role the invitee will hold. */
  role: string;
  /** The token — shown ONCE. */
  token: string;
  /** When the invitation expires. */
  expiresAt: string;
}

/**
 * The tenant-creation request.
 */
export interface CreateTenantRequest {
  /** The bank's name. */
  name: string;
  /** SANDBOX or PRODUCTION. */
  environment: string;
  /** The bank's contact address, or null. */
  contactEmail?: string | null;
  /** The first TENANT_ADMIN's address. */
  adminEmail: string;
}

/**
 * The staff-invitation request.
 */
export interface InviteStaffRequest {
  /** The address to invite. */
  email: string;
  /** The role the invitee will hold — MAKER or CHECKER. */
  role: string;
  /**
   * The branch they are hired at, or null.
   *
   * <p><strong>REQUIRED FOR A MAKER OR A CHECKER, AND FORBIDDEN FOR AN ADMINISTRATOR.</strong>
   * A maker or a checker works a queue, and a queue with no branch is a queue nobody can be
   * routed to; an administrator administers every branch, so a branch on them would be a
   * lie. The platform enforces this on the server — this field is the console's way of
   * asking, not the thing that decides.
   */
  branchCode?: string | null;
}

/**
 * One row of a bulk invitation request.
 */
export interface BulkInvitationEntry {
  /** The address to invite. */
  email: string;
  /** The role the invitee will hold — MAKER, CHECKER or TENANT_ADMIN. */
  role: string;
  /**
   * The branch they are hired at, or null.
   *
   * <p><strong>THE SAME RULE, PER ROW.</strong> A department is not hired at one place, so
   * each row carries its own branch — and one row's branch is no more binding on the next
   * row than one row's typo is on the rest of the batch.
   */
  branchCode?: string | null;
}

/**
 * A row of a bulk request that could not be issued.
 */
export interface BulkInvitationFailure {
  /** The address that failed. */
  email: string;
  /** The role that was asked for. */
  role: string;
  /** What was wrong with the row. */
  reason: string;
}

/**
 * The answer to a bulk invitation request.
 *
 * <p><strong>BOTH HALVES, ALWAYS.</strong> The issued invitations and the failures. A
 * response that only carried the tokens would leave the admin unable to tell whether the
 * nineteen people they invited are all invited.
 */
export interface BulkInvitations {
  /** The invitations that were issued, each with its token. */
  issued: StaffInvitation[];
  /** The rows that could not be issued, each with a reason. */
  failures: BulkInvitationFailure[];
}

/**
 * Lists every tenant.
 */
export async function listTenants(
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<Tenant[]> {
  return apiRequest<Tenant[]>({
    ...options,
    path: '/dashboard/v1/platform/tenants',
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Creates a tenant and invites its first administrator.
 */
export async function createTenant(
  payload: CreateTenantRequest,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<CreatedTenant> {
  return apiRequest<CreatedTenant>({
    ...options,
    path: '/dashboard/v1/platform/tenants',
    method: 'POST',
    body: payload,
    auth: 'staff',
  });
}

/**
 * Lists a tenant's staff — the platform admin's view of another bank.
 */
export async function listTenantStaff(
  clientId: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<StaffMember[]> {
  return apiRequest<StaffMember[]>({
    ...options,
    path: `/dashboard/v1/platform/tenants/${clientId}/staff`,
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Lists the calling tenant's staff.
 */
export async function listOwnStaff(
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<StaffMember[]> {
  return apiRequest<StaffMember[]>({
    ...options,
    path: '/dashboard/v1/client/staff',
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Invites a staff member to the calling tenant.
 */
export async function inviteStaff(
  payload: InviteStaffRequest,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<StaffInvitation> {
  return apiRequest<StaffInvitation>({
    ...options,
    path: '/dashboard/v1/client/staff/invitations',
    method: 'POST',
    body: payload,
    auth: 'staff',
  });
}

/**
 * Removes a leaver from the calling tenant's staff list.
 *
 * <p><strong>THE OFFBOARDING IS IMMEDIATE.</strong> The API bumps the user's token
 * version, so their outstanding access token stops working at once rather than at its
 * expiry.
 *
 * <p><strong>AND THE LAST ADMINISTRATOR CANNOT BE REMOVED.</strong> The API refuses with
 * the code {@code client.last_tenant_admin}, and the console shows its own Bangla text
 * for it — the server's sentence is in English, and this page is not.
 */
export async function deactivateStaff(
  userId: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<void> {
  await apiRequest<Record<string, never>>({
    ...options,
    path: `/dashboard/v1/client/staff/${userId}/deactivate`,
    method: 'POST',
    auth: 'staff',
  });
}

/**
 * Invites several staff members at once.
 *
 * <p><strong>ONE REQUEST, ONE LIST OF ADDRESSES AND ROLES.</strong> A bank onboarding a
 * department would otherwise make a hundred round trips, and a hundred round trips is a
 * hundred chances for the tab to be closed half-way through.
 *
 * <p><strong>THE ROLE MAY BE TENANT_ADMIN.</strong> A bank may need a second
 * administrator — which is exactly what the last-administrator refusal requires to be
 * possible.
 */
export async function inviteStaffInBulk(
  payload: { invitations: BulkInvitationEntry[] },
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<BulkInvitations> {
  return apiRequest<BulkInvitations>({
    ...options,
    path: '/dashboard/v1/client/staff/invitations/bulk',
    method: 'POST',
    body: payload,
    auth: 'staff',
  });
}

/**
 * A password reset key, as the admin console shows it.
 */
export interface ResetKey {
  /** The user the key is for. */
  userId: string;
  /** The login address of that user. */
  email: string;
  /** The roles that user holds. */
  roles: string[];
  /**
   * The PLAINTEXT key — shown ONCE, and never again.
   *
   * <p><strong>ONLY ITS HASH IS STORED.</strong> So the console cannot show it a second
   * time, and a database that stores the key cannot be a source of keys. The administrator
   * hands it over personally.
   */
  key: string;
  /** When the key stops being usable. */
  expiresAt: string;
}

/**
 * Issues a password reset key for a member of the CALLING tenant's staff.
 *
 * <p><strong>THE TENANT IS NEVER A PARAMETER HERE.</strong> The tenant comes from the
 * staff JWT's claim. A caller that could name its own tenant could address another
 * bank's staff — so the tenant-scoped endpoint takes no tenant at all.
 *
 * <p><strong>ONLY A TENANT ADMINISTRATOR MAY CALL THIS, AND ONLY FOR A MAKER OR A
 * CHECKER.</strong> The API enforces both rules; the console hides the button, but the
 * button is not what decides.
 */
export async function issueResetKeyForOwnStaff(
  userId: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<ResetKey> {
  return apiRequest<ResetKey>({
    ...options,
    path: `/dashboard/v1/client/staff/${userId}/password-reset-keys`,
    method: 'POST',
    auth: 'staff',
  });
}

/**
 * Issues a password reset key for a TENANT ADMINISTRATOR, at a named tenant.
 *
 * <p><strong>THE TENANT IS IN THE PATH, BECAUSE NAMING A TENANT IS THE PLATFORM TIER'S
 * JOB.</strong> The platform administrator manages every bank, so their routes take the
 * tenant as a path segment — the opposite of the tenant tier's rule, and for the same
 * reason.
 *
 * <p><strong>ONLY A PLATFORM ADMINISTRATOR MAY CALL THIS, AND ONLY FOR A TENANT
 * ADMINISTRATOR.</strong> A bank's makers and checkers are that bank's own business.
 */
export async function issueResetKeyForTenantAdmin(
  clientId: string,
  userId: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<ResetKey> {
  return apiRequest<ResetKey>({
    ...options,
    path: `/dashboard/v1/platform/tenants/${clientId}/staff/${userId}/password-reset-keys`,
    method: 'POST',
    auth: 'staff',
  });
}

/**
 * One step of the customer journey, as the tenant admin's settings page shows it.
 */
export interface KycStep {
  /** The step's id — the platform's own vocabulary, e.g. {@code PHONE_OTP}. */
  id: string;
  /** What the step is called. */
  displayName: string;
  /** Its position in the fixed journey, zero-based. */
  order: number;
  /** Whether the tenant asks its customers for this step. */
  enabled: boolean;
  /** Whether the tenant may switch this step off. */
  mandatory: boolean;
}

/**
 * The tenant's KYC-steps setting.
 *
 * <p><strong>ALL EIGHT STEPS ARE ALWAYS IN THE RESPONSE, ON OR OFF.</strong> The console
 * has to show every step so a tenant administrator can switch one back on — a response
 * carrying only the enabled steps could not be rendered as a list of switches.
 */
export interface KycStepsSetting {
  /** The eight steps, in the fixed order. */
  steps: KycStep[];
}

/**
 * Reads the calling tenant's KYC-steps setting.
 *
 * <p><strong>THE TENANT IS THE JWT'S CLAIM.</strong> There is no tenant parameter and
 * there is no request body — the API takes the bank from the token and the setting it
 * returns is that bank's.
 */
export async function getKycSteps(
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<KycStepsSetting> {
  return apiRequest<KycStepsSetting>({
    ...options,
    path: '/dashboard/v1/settings/kyc-steps',
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Replaces the calling tenant's KYC-steps setting.
 *
 * <p><strong>THE LIST IS THE ENABLED STEPS.</strong> It is not a set of switches — it is
 * the whole journey, so a step missing from the list is a step the tenant no longer
 * asks for. {@code PHONE_OTP} must be in it; the API refuses the change otherwise.
 */
export async function updateKycSteps(
  enabledSteps: string[],
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<KycStepsSetting> {
  return apiRequest<KycStepsSetting>({
    ...options,
    path: '/dashboard/v1/settings/kyc-steps',
    method: 'PUT',
    body: { enabledSteps },
    auth: 'staff',
  });
}
