import { apiRequest } from '@/api/client';

/**
 * The reviewer's risk API — the score, and the breakdown that explains it.
 *
 * <p><strong>THE SCORE IS INTERNAL, AND THIS MODULE IS ONLY EVER REACHED FROM THE
 * REVIEWER'S SCREEN.</strong> The route is {@code /dashboard/v1/reviews/risk/**}, which is
 * behind the staff JWT and is refused to the TENANT_ADMIN — so the risk never reaches a
 * customer, and the customer never reaches this module.
 *
 * <p><strong>THE BREAKDOWN IS THE POINT.</strong> A bare number tells a reviewer nothing
 * they could act on or defend. The breakdown says which question was asked, what the
 * customer answered, what that answer was worth and how much of the score it carried — so
 * a reviewer can disagree with the platform on the FACTS rather than on the arithmetic.
 */

/**
 * One row of the breakdown — what one factor contributed to the score.
 *
 * <p><strong>THE SHAPE IS THE API'S, NOT THIS APP'S.</strong> The fields mirror
 * {@code RiskBreakdownRow} on the server, so a change to the server's response is a
 * change to this interface and not a silent mismatch that only shows up at runtime.
 */
export interface RiskBreakdownRow {
  /** The factor's code — PROFESSION, INCOME, and so on. */
  factorCode: string;
  /** The factor's name, in the tenant's own words. */
  factorLabel: string;
  /** What the customer answered, in the tenant's words. */
  customerValue: string;
  /** The answer's code in the platform's vocabulary. */
  valueCode: string;
  /** What the answer was worth, 0..100. */
  points: number;
  /** How much the factor counts, 0..1. */
  weight: number;
  /** What the two made together. */
  subtotal: number;
  /**
   * Whether the factor was NOT answered.
   *
   * <p><strong>IT IS NOT THE SAME AS AN ANSWER OF ZERO.</strong> A factor worth 0 points
   * because the customer said "salaried" is an answer; a factor worth 0 because the
   * question was never asked is not. The reviewer sees "Not collected" rather than a
   * blank cell, so they can tell the two apart.
   */
  missing: boolean;
}

/**
 * A person's change to a grade.
 *
 * <p><strong>THE AUTOMATIC SCORE IS NEVER OVERWRITTEN.</strong> The adjustment sits
 * BESIDE the platform's score, with its own author and its own reason — so a reviewer
 * can see what the platform said AND what the person said, and neither is lost.
 */
export interface RiskAdjustment {
  /** The score the platform computed. */
  originalScore: number | null;
  /** The grade the platform computed. */
  originalGrade: string | null;
  /** The grade the person set. */
  adjustedGrade: string | null;
  /** Why they changed it. */
  reason: string | null;
  /** Who changed it. */
  adjustedBy: string | null;
  /** When they changed it. */
  adjustedAt: string | null;
}

/**
 * A case's risk score, as the reviewer sees it.
 */
export interface RiskScore {
  /** The total score, 0..100, or null when the case has not been scored. */
  score: number | null;
  /**
   * The grade the platform computed.
   *
   * <p><strong>IT MAY BE {@code NOT_SCORED}.</strong> A case that has not been scored
   * carries that value rather than a null, because the response envelope forbids a null
   * payload — so the absence is NAMED, and the console asks "what does it say?" rather
   * than "is it there?".
   */
  grade: string;
  /** The per-factor rows. Empty when the case has not been scored. */
  breakdown: RiskBreakdownRow[];
  /** The matrix version the score was computed under. */
  matrixVersion: number;
  /** The engine that computed it, or null when there is no score. */
  engineVersion: string | null;
  /** AUTOMATIC, ADJUSTED, or NOT_SCORED. */
  source: string;
  /** When it was computed, or null when there is no score. */
  evaluatedAt: string | null;
  /** The adjustment, when a person changed the grade. */
  adjustment: RiskAdjustment | null;
}

/**
 * THE GRADE A CASE THAT HAS NOT BEEN SCORED CARRIES.
 *
 * <p><strong>IT IS NOT ONE OF THE THREE REAL GRADES.</strong> {@code LOW},
 * {@code MEDIUM} and {@code HIGH} are grades, and "not scored" is not a grade — a
 * reviewer who saw it in a grade column would read it as a low-risk case.
 */
export const NOT_SCORED = 'NOT_SCORED';

/**
 * The risk grades a case can carry.
 *
 * <p><strong>EXACTLY THREE, AND THEY ARE THE CONTRACT'S THREE.</strong> The contract's
 * {@code RiskGrade} is {@code LOW}, {@code MEDIUM} and {@code HIGH}, and the database
 * refuses any other value. A fourth grade here would put a filter in front of a reviewer
 * that the server can never satisfy — the reviewer would pick it, get an empty list, and
 * read it as "there are no high-risk cases" rather than "that grade does not exist".
 */
export const RISK_GRADES = ['LOW', 'MEDIUM', 'HIGH'] as const;

/**
 * Reads a case's risk score, with its breakdown.
 *
 * <p><strong>A CASE WITH NO SCORE IS NOT AN ERROR.</strong> The route answers 200 with
 * the {@code NOT_SCORED} view, so this call never rejects for a missing score and the
 * console can render "No risk score yet" instead of a failure.
 *
 * @param applicationId the case
 * @returns the score
 */
export async function fetchRiskScore(applicationId: string): Promise<RiskScore> {
  return apiRequest<RiskScore>({
    path: `/dashboard/v1/reviews/risk/${encodeURIComponent(applicationId)}`,
    auth: 'staff',
  });
}
