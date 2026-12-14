import { apiRequest, type RequestOptions } from '@/api/client';

/**
 * The tenant administrator's risk matrix — the rules their customers are judged by.
 *
 * <p><strong>THE TENANT IS THE JWT'S CLAIM, AND NEVER A PARAMETER.</strong> There is no
 * tenant in this route's path and no tenant in its body. A caller that could name its own
 * tenant could address another bank's risk rules — and the audit trail would attribute the
 * change to a bank that never made it. So the tenant-scoped endpoints take no tenant at
 * all, and the server works out which bank from the token.
 *
 * <p><strong>THE MATRIX IS THE TENANT'S OWN, AND IT IS THE WHOLE MATRIX.</strong> The
 * server sends every factor, every answer and every band, because the admin has to be
 * able to see what they are about to change — a matrix the console could only show in
 * part would be one they would edit blind.
 */

/**
 * One answer a customer can give, and what it is worth.
 */
export interface RiskMatrixValue {
  /** The answer's code. */
  code: string;
  /** The answer's label, in the tenant's own words. */
  label: string;
  /** What the answer is worth, 0..100. */
  points: number;
  /**
   * Whether this answer means "not collected".
   *
   * <p><strong>IT IS NOT THE SAME AS AN ANSWER OF ZERO POINTS.</strong> An answer worth
   * zero because the customer chose it is a choice; an answer worth zero because the
   * question was never asked is an absence. Every factor carries exactly one of these, so
   * that a step the tenant switched off cannot crash the calculation — it is simply worth
   * what the tenant says an absence is worth.
   */
  missing: boolean;
}

/**
 * One factor — a question, how much it counts, and the answers it accepts.
 */
export interface RiskMatrixFactor {
  /** The factor's code — {@code PROFESSION}, {@code INCOME} and so on. */
  code: string;
  /** The factor's label, in the tenant's own words. */
  label: string;
  /** How much the factor counts, 0..1. */
  weight: number;
  /** What an unanswered factor is worth, 0..100. */
  missingPoints: number;
  /** The answers it accepts. */
  values: RiskMatrixValue[];
}

/**
 * One band — the lowest score in it, and the grade it awards.
 */
export interface RiskMatrixThreshold {
  /** The band's name. */
  band: string;
  /** The grade the band awards — LOW, MEDIUM or HIGH. */
  grade: string;
  /** The lowest score in the band. */
  minimumScore: number;
}

/**
 * The tenant's risk matrix.
 */
export interface RiskMatrix {
  /** The matrix version — the one a case's score is computed under. */
  version: number;
  /** The engine that scores with this matrix. */
  engineVersion: string | null;
  /** The factors. */
  factors: RiskMatrixFactor[];
  /** The bands. */
  thresholds: RiskMatrixThreshold[];
}

/**
 * THE FACTORS THE CUSTOMER ANSWERS THEMSELVES.
 *
 * <p><strong>THESE THREE, AND ONLY THESE THREE.</strong> They are the questions the
 * customer answers on the CUSTOMER_INFORMATION step. The other three factors — account
 * type, branch and NID status — are DERIVED: the platform observes them, so the customer
 * is never asked.
 *
 * <p><strong>IT LIVES HERE BECAUSE THE MATRIX PAGE IS WHAT USES IT.</strong> The page
 * has to say, for each category, whether the customer answers it or the platform derives
 * it — and that is a fact about the MATRIX, not about the options editor the page no
 * longer carries.
 */
export const CUSTOMER_OPTION_FACTORS = [
  'PROFESSION',
  'INCOME',
  'SOURCE_OF_FUNDS',
] as const;

/**
 * Whether a factor is one the customer answers, rather than one the platform derives.
 *
 * @param factorCode the factor's code
 * @returns true if the customer answers it
 */
export function isCustomerAnswered(factorCode: string): boolean {
  return (CUSTOMER_OPTION_FACTORS as readonly string[]).includes(factorCode);
}

/**
 * Reads the calling tenant's risk matrix.
 */
export async function getRiskMatrix(
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<RiskMatrix> {
  return apiRequest<RiskMatrix>({
    ...options,
    path: '/dashboard/v1/settings/risk-matrix',
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Replaces the calling tenant's risk matrix.
 *
 * <p><strong>THE WHOLE MATRIX GOES, EVERY TIME.</strong> The request is not a patch — a
 * matrix is a set of rules that only mean anything together, and a patch would leave the
 * server guessing what the tenant meant by "the rest is unchanged".
 */
export async function updateRiskMatrix(
  matrix: RiskMatrix,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<RiskMatrix> {
  return apiRequest<RiskMatrix>({
    ...options,
    path: '/dashboard/v1/settings/risk-matrix',
    method: 'PUT',
    body: matrix,
    auth: 'staff',
  });
}

/**
 * Puts the calling tenant's risk matrix back to the platform's default.
 *
 * <p><strong>THE SERVER OWNS THE DEFAULT, NOT THIS APP.</strong> The default matrix is
 * the platform's, and a copy of it in the browser would be a copy that drifts from the
 * one the platform ships. So the reset is a call, and the platform sends back the default
 * it actually has.
 */
export async function resetRiskMatrix(
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<RiskMatrix> {
  return apiRequest<RiskMatrix>({
    ...options,
    path: '/dashboard/v1/settings/risk-matrix/reset',
    method: 'POST',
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
export const RISK_MATRIX_CODES = {
  /** A factor or an answer the platform does not offer. */
  unknown: 'client.unknown_risk_factor',
  /** An answer the platform does not offer for that factor. */
  unknownValue: 'client.unknown_risk_value',
  /** The weights do not add up to one. */
  weights: 'client.invalid_risk_weights',
  /** The bands overlap, or leave a gap. */
  thresholds: 'client.invalid_risk_thresholds',
  /** A factor has no "not collected" answer. */
  incomplete: 'client.incomplete_risk_factor',
  /** A weight is outside 0..1, or a point value outside 0..100. */
  number: 'client.invalid_risk_number',
  /** The body itself does not hold together. */
  malformed: 'client.invalid_risk_matrix',
} as const;
