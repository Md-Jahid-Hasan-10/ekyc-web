import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { I18nProvider } from '@/i18n';
import { RiskSection } from './RiskSection';
import { NOT_SCORED, type RiskScore } from './riskApi';

/**
 * The risk section's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The risk section sits on the reviewer's
 * screen next to the customer's particulars and the decision buttons, so the properties
 * that matter are:
 *
 * <ol>
 *   <li><strong>THE BREAKDOWN IS THE POINT.</strong> A bare score tells a reviewer
 *       nothing they could act on or defend — the breakdown says which question was
 *       asked, what the customer answered, and what that was worth.</li>
 *   <li><strong>THE AUTOMATIC SCORE IS NEVER OVERWRITTEN.</strong> When a person
 *       adjusted the grade, both are shown: what the platform computed and what the
 *       person set, with who changed it and why.</li>
 *   <li><strong>"NOT COLLECTED" IS A FACT, NOT A BLANK CELL.</strong> A factor worth
 *       zero because the customer answered is not the same as one worth zero because
 *       the question was never asked.</li>
 *   <li><strong>A FAILED FETCH IS NOT A SCORE OF ZERO.</strong> A reviewer who cannot
 *       see the risk must know the platform could not read it.</li>
 * </ol>
 */

/**
 * A score, as the route serves it.
 */
const A_SCORE: RiskScore = {
  score: 82.5,
  grade: 'HIGH',
  breakdown: [
    {
      factorCode: 'PROFESSION',
      factorLabel: 'Profession',
      customerValue: 'Teacher',
      valueCode: 'TEACHER',
      points: 40,
      weight: 0.5,
      subtotal: 20,
      missing: false,
    },
    {
      factorCode: 'INCOME',
      factorLabel: 'Monthly income',
      customerValue: '',
      valueCode: '',
      points: 0,
      weight: 0.3,
      subtotal: 0,
      missing: true,
    },
  ],
  matrixVersion: 3,
  engineVersion: 'risk-engine-1.0.0',
  source: 'AUTOMATIC',
  evaluatedAt: '2026-12-01T10:00:05Z',
  adjustment: null,
};

/**
 * Renders the section with the props a test needs.
 */
function renderSection(props: {
  score?: RiskScore | null;
  isLoading?: boolean;
  error?: unknown;
}) {
  render(
    <I18nProvider initialLocale="en">
      <RiskSection
        score={props.score ?? null}
        isLoading={props.isLoading ?? false}
        error={props.error ?? null}
      />
    </I18nProvider>,
  );
  return document.body.textContent ?? '';
}

describe('the risk section', () => {
  it('shows the score, the grade in words, and the source', () => {
    const text = renderSection({ score: A_SCORE });

    // THE GRADE IS SHOWN IN WORDS. A reviewer reads "High", not "HIGH".
    expect(text).toContain('High');
    // AND THE SCORE IN NUMBERS.
    expect(text).toContain('82.5');
    // AND WHERE IT CAME FROM — automatic, or a person's judgement.
    expect(text).toContain('Automatic');
  });

  it('shows the breakdown, which is the point of the section', () => {
    const text = renderSection({ score: A_SCORE });

    // THE FACTOR, THE CUSTOMER'S ANSWER, AND WHAT IT WAS WORTH.
    expect(text).toContain('Profession');
    expect(text).toContain('Teacher');
    expect(text).toContain('40');
    expect(text).toContain('0.5');
    expect(text).toContain('20');

    // AND THE MATRIX VERSION, so a reviewer can say which rules produced the number.
    expect(text).toContain('3');
  });

  it('names a factor that was not collected, rather than showing a blank', () => {
    const text = renderSection({ score: A_SCORE });

    // A BLANK CELL IS AMBIGUOUS. It could be an answer worth nothing, or a question
    // nobody asked — and a reviewer weighing a case needs to tell those apart.
    expect(text).toContain('Not collected');
    expect(text).toContain('Monthly income');
  });

  it('shows BOTH the automatic score and the person\'s adjustment', () => {
    const text = renderSection({
      score: {
        ...A_SCORE,
        grade: 'MEDIUM',
        source: 'ADJUSTED',
        adjustment: {
          originalScore: 82.5,
          originalGrade: 'HIGH',
          adjustedGrade: 'MEDIUM',
          reason: 'Documents verified against the passport.',
          adjustedBy: 'reviewer@bank.test',
          adjustedAt: '2026-12-02T09:00:00Z',
        },
      },
    });

    // THE PLATFORM'S OWN GRADE IS STILL THERE — a person's judgement is recorded
    // BESIDE the automatic score, not in place of it.
    expect(text).toContain('High');
    // AND THE PERSON'S GRADE.
    expect(text).toContain('Medium');
    // AND WHY, AND WHO.
    expect(text).toContain('Documents verified against the passport.');
    expect(text).toContain('reviewer@bank.test');
  });

  it('says plainly that a case has no risk score yet', () => {
    const text = renderSection({
      score: {
        ...A_SCORE,
        score: null,
        grade: NOT_SCORED,
        breakdown: [],
        source: NOT_SCORED,
        evaluatedAt: null,
        engineVersion: null,
      },
    });

    // THE ABSENCE IS NAMED. An empty breakdown table over a heading reading "Risk"
    // would tell a reviewer the platform looked and found no risk — the opposite of
    // the truth.
    expect(text).toContain('No risk score yet');
  });

  it('shows a FAILED FETCH as a failure, and not as a score of zero', () => {
    const text = renderSection({ score: null, error: new Error('boom') });

    // THE REVIEWER MUST KNOW THE PLATFORM COULD NOT READ THE RISK. Showing "no score"
    // for a failed fetch would be the most dangerous possible answer — it reads as
    // "this customer is low-risk".
    expect(text).toContain('could not be loaded');
    expect(text).not.toContain('0');
  });

  it('shows a loading state while the score is on its way', () => {
    const text = renderSection({ score: null, isLoading: true });

    expect(text).toContain('Loading');
  });

  /*
    A MALFORMED PAYLOAD MUST NOT TAKE THE CASE DOWN.

    <p><strong>THE RISK SECTION IS ONE PART OF THE REVIEWER'S SCREEN.</strong> The rest
    of it — the customer's particulars, the decision buttons — is what the reviewer
    needs to do their job. So a payload the section cannot read must cost the reviewer
    the RISK and nothing else.
  */
  describe('a malformed payload', () => {
    it('does not throw when the breakdown is not an array', () => {
      const text = renderSection({
        score: { ...A_SCORE, breakdown: undefined as never },
      });

      // THE SCORE IS STILL SHOWN. The breakdown is empty, and the reviewer can still
      // read the case.
      expect(text).toContain('82.5');
    });

    it('does not throw when the numbers are missing', () => {
      const text = renderSection({
        score: {
          ...A_SCORE,
          matrixVersion: undefined as never,
          breakdown: [
            {
              factorCode: 'PROFESSION',
              factorLabel: 'Profession',
              customerValue: 'Teacher',
              valueCode: 'TEACHER',
              points: undefined as never,
              weight: undefined as never,
              subtotal: undefined as never,
              missing: false,
            },
          ],
        },
      });

      // A MISSING NUMBER IS A DASH, NOT A CRASH. A thrown error would blank the
      // customer's particulars and the decision buttons along with the risk.
      expect(text).toContain('Profession');
      expect(text).toContain('82.5');
      expect(text).toContain('High');
    });

    it('treats a payload with no grade as no score yet', () => {
      const text = renderSection({
        score: { ...A_SCORE, grade: undefined as never },
      });

      // A PAYLOAD WITHOUT A GRADE IS NOT A SCORE. Rendering it field by field would
      // show a reviewer a score of "—" beside a breakdown, which reads as a case the
      // platform examined and found nothing wrong with.
      expect(text).toContain('No risk score yet');
    });
  });
});
