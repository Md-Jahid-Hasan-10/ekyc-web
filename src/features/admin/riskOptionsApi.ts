import { apiRequest, type RequestOptions } from '@/api/client';

/**
 * THE TENANT ADMINISTRATOR'S DROPDOWN OPTIONS — the answers their customers may give.
 *
 * <p><strong>THE TENANT IS THE JWT'S CLAIM, AND NEVER A PARAMETER.</strong> There is no
 * tenant in this route's path and no tenant in its body. A caller that could name its own
 * tenant could address another bank's risk rules — and the audit trail would attribute the
 * change to a bank that never made it.
 *
 * <p><strong>AND EVERY CALL PUBLISHES A NEW MATRIX VERSION.</strong> The server does not
 * edit an option in place; it writes a new version of the whole matrix and audits the
 * change. That is why these calls return the factor's options rather than a confirmation:
 * the caller needs to show what the options are NOW, after the change.
 */

/**
 * ONE OPTION — an answer a customer may give.
 */
export interface RiskOption {
  /** The option's code — what the customer submits. */
  code: string;
  /** The option's label, in the tenant's own words. */
  label: string;
  /** What the option is worth, on the factor's own scale. */
  points: number;
  /** Where the option sits in the list; 0 is the first. */
  position: number;
  /** Whether the option is still offered to customers. */
  active: boolean;
}

/**
 * ONE FACTOR'S OPTIONS — what the administrator is editing.
 */
export interface RiskOptionView {
  /** The factor's code. */
  factorCode: string;
  /** The factor's label, in the tenant's own words. */
  factorLabel: string;
  /** The factor's options, in the display order the customers see them. */
  options: RiskOption[];
}

/**
 * A CHANGE TO AN OPTION.
 *
 * <p><strong>EVERY FIELD IS OPTIONAL, AND A MISSING FIELD MEANS "LEAVE IT ALONE".</strong>
 * A console that renames an option must not also move it, and a console that moves an
 * option must not also rename it. So the server reads a missing field as "unchanged",
 * except for the two fields where a missing value has a meaning of its own.
 */
export interface RiskOptionRequest {
  /** The option's code. Required when adding; ignored when changing. */
  code?: string;
  /** The option's label. Required when adding. */
  label?: string;
  /** What the option is worth. */
  points?: number;
  /** Where the option sits in the list. */
  position?: number;
  /**
   * Whether the option is still offered.
   *
   * <p><strong>AN OPTION IS DEACTIVATED, NEVER DELETED.</strong> A customer may already
   * have chosen it, and a case that chose it must still say what it chose. So the row
   * survives with its label and its points; the customer simply stops being offered it.
   */
  active?: boolean;
}

/**
 * THE FACTORS WHOSE OPTIONS THE CUSTOMER CHOOSES FROM.
 *
 * <p><strong>THESE THREE, AND ONLY THESE THREE.</strong> They are the questions the
 * customer answers on the CUSTOMER_INFORMATION step. The other three factors — account
 * type, branch and NID status — are DERIVED: the platform observes them, so the customer
 * is never asked.
 */
export const CUSTOMER_OPTION_FACTORS = [
  'PROFESSION',
  'INCOME',
  'SOURCE_OF_FUNDS',
] as const;

/**
 * Reads one factor's options.
 */
export async function getRiskOptions(
  factorCode: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<RiskOptionView> {
  return apiRequest<RiskOptionView>({
    ...options,
    path: `/dashboard/v1/settings/risk-matrix/options/${factorCode}`,
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Adds an option to a factor.
 */
export async function addRiskOption(
  factorCode: string,
  request: RiskOptionRequest,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<RiskOptionView> {
  return apiRequest<RiskOptionView>({
    ...options,
    path: `/dashboard/v1/settings/risk-matrix/options/${factorCode}`,
    method: 'POST',
    body: request,
    auth: 'staff',
  });
}

/**
 * Changes an option — its label, its points, its place in the list, or whether it is
 * still offered.
 */
export async function updateRiskOption(
  factorCode: string,
  optionCode: string,
  request: RiskOptionRequest,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<RiskOptionView> {
  return apiRequest<RiskOptionView>({
    ...options,
    path: `/dashboard/v1/settings/risk-matrix/options/${factorCode}/${optionCode}`,
    method: 'PUT',
    body: request,
    auth: 'staff',
  });
}

/**
 * Takes an option off offer.
 *
 * <p><strong>THIS IS A DEACTIVATION, NOT A DELETION.</strong> The option may already have
 * been chosen by a customer, and a case that chose it must still be able to say what it
 * chose.
 */
export async function deactivateRiskOption(
  factorCode: string,
  optionCode: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<RiskOptionView> {
  return apiRequest<RiskOptionView>({
    ...options,
    path: `/dashboard/v1/settings/risk-matrix/options/${factorCode}/${optionCode}/deactivate`,
    method: 'POST',
    auth: 'staff',
  });
}

/**
 * Moves an option to a new place in the list.
 */
export async function reorderRiskOption(
  factorCode: string,
  optionCode: string,
  position: number,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<RiskOptionView> {
  return apiRequest<RiskOptionView>({
    ...options,
    path: `/dashboard/v1/settings/risk-matrix/options/${factorCode}/${optionCode}/position`,
    method: 'POST',
    query: { position: String(position) },
    auth: 'staff',
  });
}

/**
 * THE SERVER'S REFUSAL CODES, AND WHAT EACH ONE MEANS TO THE ADMIN.
 *
 * <p><strong>THE SERVER'S SENTENCE IS IN ENGLISH, AND THE CONSOLE IS NOT.</strong> A
 * Bangla-speaking administrator is told what went wrong in their own language, with the
 * server's code kept alongside it — the code is what support will ask for.
 */
export const RISK_OPTION_CODES = {
  /** The factor is not one the customer answers. */
  notACustomerFactor: 'client.not_a_customer_risk_factor',
  /** The option does not exist on that factor. */
  unknownOption: 'client.unknown_risk_option',
  /** Another option on the same factor already uses that label. */
  duplicateLabel: 'client.duplicate_risk_option_label',
  /** The points are outside the range the factor accepts. */
  invalidPoints: 'client.invalid_risk_option_points',
  /** The change would leave the factor with no option to offer. */
  noActiveOption: 'client.no_active_risk_option',
} as const;
