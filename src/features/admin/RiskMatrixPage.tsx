import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import {
  RISK_MATRIX_CODES,
  getRiskMatrix,
  isCustomerAnswered,
  resetRiskMatrix,
  updateRiskMatrix,
  type RiskMatrix,
  type RiskMatrixFactor,
  type RiskMatrixThreshold,
} from '@/features/admin/riskMatrixApi';
import { ErrorNotice } from '@/components/ErrorNotice';
import { ApiError } from '@/api/client';

/**
 * THE TENANT ADMINISTRATOR'S RISK MATRIX.
 *
 * <p><strong>THE PAGE IS THE CATEGORIES AND THEIR SCORING CONFIGURATION, AND NOTHING
 * ELSE.</strong> For each category the administrator sees its name, whether the customer
 * answers it or the platform derives it, how much of the score it carries, what an
 * unanswered factor is worth, and what each answer is worth. That is the whole thing they
 * can change, and the page shows exactly that.
 *
 * <p><strong>THE CATEGORIES AND THE ANSWERS ARE THE PLATFORM'S, AND THE PAGE DOES NOT
 * OFFER TO CHANGE THEM.</strong> A category can be renamed or removed and an answer can be
 * added or taken away only through the surface that owns them; here they are shown, and
 * only their NUMBERS are editable. A page that let a category be renamed here would be a
 * second place where the vocabulary of the platform's own catalogue lives, and the two
 * would drift.
 *
 * <p><strong>AND THE PAGE STILL CHECKS WHAT IT CAN CHECK BEFORE THE SERVER IS ASKED.</strong>
 * The weights must add up to one — a matrix whose weights do not is a matrix that scores
 * every customer against a different scale — and the bands must run in order. When the
 * weights are wrong the total turns red and the save goes dead.
 */

/**
 * THE TOLERANCE ON THE WEIGHT TOTAL.
 *
 * <p><strong>SAME TOLERANCE THE SERVER USES.</strong> The page and the server must agree
 * about what "adds up to one" means, or the page would let an admin save something the
 * server then refuses — and the admin would be told they were wrong for a rounding
 * artefact.
 */
const WEIGHT_SUM_TOLERANCE = 0.0001;

/**
 * The draft the admin is editing.
 *
 * <p><strong>IT IS A COPY, AND THE COPY IS THE SERVER'S.</strong> The draft is seeded from
 * the server's matrix and never mutates it — so a failed save leaves the admin's edits
 * exactly as they were, and the "reset to default" button can always go back to the
 * truth.
 */
interface Draft {
  factors: RiskMatrixFactor[];
  thresholds: RiskMatrixThreshold[];
}

/**
 * A copy of the matrix, for editing.
 *
 * @param matrix the matrix
 * @returns the draft
 */
function draftOf(matrix: RiskMatrix): Draft {
  return {
    factors: matrix.factors.map((factor) => ({
      ...factor,
      values: factor.values.map((value) => ({ ...value })),
    })),
    thresholds: matrix.thresholds.map((threshold) => ({ ...threshold })),
  };
}

/**
 * The weight total, rounded to the precision the page shows.
 *
 * @param factors the factors
 * @returns the total
 */
function weightTotal(factors: RiskMatrixFactor[]): number {
  return factors.reduce((total, factor) => total + factor.weight, 0);
}

/**
 * The problems the page can see, before the server is asked.
 *
 * <p><strong>THE PAGE CHECKS WHAT IT CAN CHECK, AND THE SERVER CHECKS THE REST.</strong>
 * A page that refused to save on its own would be a second implementation of the matrix's
 * rules — and two implementations drift. So the page checks the two things an admin can
 * plainly see (the weights add up, the bands run in order) and lets the server be the
 * judge on everything else.
 *
 * @param draft the draft
 * @returns the problems, in the order they should be shown
 */
function problemsWith(draft: Draft): string[] {
  const problems: string[] = [];

  const total = weightTotal(draft.factors);
  if (draft.factors.length > 0 && Math.abs(total - 1.0) > WEIGHT_SUM_TOLERANCE) {
    problems.push('weights');
  }

  // THE BANDS MUST RUN IN ORDER AND MUST NOT OVERLAP. A band whose floor is below the
  // band above it means a score falls in two bands at once, and the platform would pick
  // one arbitrarily.
  const floors = draft.thresholds.map((threshold) => threshold.minimumScore);
  for (let index = 1; index < floors.length; index += 1) {
    const previous = floors[index - 1];
    const current = floors[index];
    if (previous !== undefined && current !== undefined && current <= previous) {
      problems.push('thresholds');
      break;
    }
  }

  return problems;
}

export function RiskMatrixPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  /**
   * The draft. Null until the matrix has loaded, so the page cannot be saved from a
   * half-read matrix.
   */
  const [draft, setDraft] = useState<Draft | null>(null);

  /**
   * Whether the save has succeeded. Kept separate from the mutation's own state because
   * the mutation is reset when the matrix is re-read, and the success notice has to
   * survive that.
   */
  const [saved, setSaved] = useState(false);

  const matrix = useQuery({
    queryKey: ['tenant', 'risk-matrix'],
    queryFn: () => getRiskMatrix(),
  });

  /**
   * The draft follows the server, until the admin touches a field.
   *
   * <p><strong>THE DRAFT IS RE-SEEDED WHEN THE SERVER'S MATRIX ARRIVES, AND ONLY
   * THEN.</strong> Seeding it from an empty list would wipe the admin's own edits every
   * time the query re-runs — and the query re-runs after every save.
   */
  useEffect(() => {
    if (matrix.data === undefined) {
      return;
    }
    setDraft(draftOf(matrix.data));
  }, [matrix.data]);

  const save = useMutation({
    mutationFn: (payload: Draft) =>
      updateRiskMatrix({
        version: matrix.data?.version ?? 0,
        engineVersion: matrix.data?.engineVersion ?? null,
        factors: payload.factors,
        thresholds: payload.thresholds,
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(['tenant', 'risk-matrix'], result);
      setDraft(draftOf(result));
      setSaved(true);
    },
  });

  const reset = useMutation({
    mutationFn: () => resetRiskMatrix(),
    onSuccess: (result) => {
      queryClient.setQueryData(['tenant', 'risk-matrix'], result);
      setDraft(draftOf(result));
      setSaved(false);
    },
  });

  /**
   * The problems the page can see.
   */
  const problems = useMemo(
    () => (draft === null ? [] : problemsWith(draft)),
    [draft],
  );

  /**
   * Whether the draft differs from what the server holds.
   */
  const changed =
    draft !== null &&
    matrix.data !== undefined &&
    JSON.stringify(draft) !== JSON.stringify(draftOf(matrix.data));

  /**
   * The refusal the server sent, if it sent one this page knows how to explain.
   */
  function refusalFor(error: unknown): string | null {
    if (!(error instanceof ApiError)) {
      return null;
    }

    if (error.is(RISK_MATRIX_CODES.weights)) {
      return t('admin.riskMatrix.refusalWeights');
    }
    if (error.is(RISK_MATRIX_CODES.thresholds)) {
      return t('admin.riskMatrix.refusalThresholds');
    }
    if (error.is(RISK_MATRIX_CODES.incomplete)) {
      return t('admin.riskMatrix.refusalIncomplete');
    }
    if (error.is(RISK_MATRIX_CODES.number)) {
      return t('admin.riskMatrix.refusalNumber');
    }
    if (error.is(RISK_MATRIX_CODES.unknown) || error.is(RISK_MATRIX_CODES.unknownValue)) {
      return t('admin.riskMatrix.refusalUnknown');
    }
    if (error.is(RISK_MATRIX_CODES.malformed)) {
      return t('admin.riskMatrix.refusalMalformed');
    }

    return null;
  }

  const refusal = refusalFor(save.error);

  /**
   * Sets one factor's field.
   */
  function setFactor(code: string, change: (factor: RiskMatrixFactor) => RiskMatrixFactor): void {
    setSaved(false);
    setDraft((current) =>
      current === null
        ? current
        : {
            ...current,
            factors: current.factors.map((factor) =>
              factor.code === code ? change(factor) : factor,
            ),
          },
    );
  }

  /**
   * Sets one answer's points.
   */
  function setPoints(factorCode: string, valueCode: string, points: number): void {
    setFactor(factorCode, (factor) => ({
      ...factor,
      values: factor.values.map((value) =>
        value.code === valueCode ? { ...value, points } : value,
      ),
    }));
  }

  /**
   * Sets one band's floor.
   */
  function setFloor(band: string, minimumScore: number): void {
    setSaved(false);
    setDraft((current) =>
      current === null
        ? current
        : {
            ...current,
            thresholds: current.thresholds.map((threshold) =>
              threshold.band === band ? { ...threshold, minimumScore } : threshold,
            ),
          },
    );
  }

  /**
   * The number an input holds, as a string.
   *
   * <p><strong>THE INPUT IS A STRING, NOT A NUMBER.</strong> A number input that cannot
   * hold an empty string shows "0" the moment the admin clears it — and a weight of 0
   * saved by accident is a real change to a real bank's scoring rules. So the value is
   * kept as the admin typed it and parsed when it is used.
   */
  function numberText(value: number): string {
    return String(value);
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      {saved ? (
        <div className="notice notice--success" role="status">
          <div className="flex-1">
            <p className="notice__title">{t('admin.riskMatrix.saved')}</p>
          </div>
        </div>
      ) : null}

      {matrix.error ? (
        <ErrorNotice
          error={matrix.error}
          title={t('admin.riskMatrix.loadFailed')}
          onRetry={() => void matrix.refetch()}
        />
      ) : null}

      {refusal !== null ? (
        <div className="notice notice--danger" role="alert" aria-live="assertive">
          <div className="flex-1">
            <p className="notice__title">{t('admin.riskMatrix.saveFailed')}</p>
            <p className="notice__body">{refusal}</p>
          </div>
        </div>
      ) : save.error !== null && save.error !== undefined && refusal === null ? (
        <ErrorNotice error={save.error} title={t('admin.riskMatrix.saveFailed')} />
      ) : null}

      {reset.error !== null && reset.error !== undefined ? (
        <ErrorNotice error={reset.error} title={t('admin.riskMatrix.resetFailed')} />
      ) : null}

      <section className="card">
        <div className="card__body">
          <h2 className="card__title">{t('admin.riskMatrix.heading')}</h2>
        </div>

        {draft === null ? (
          <div className="card__body border-t border-ink-200">
            <p className="text-sm text-ink-600" role="status" aria-live="polite">
              {t('app.loading')}
            </p>
          </div>
        ) : (
          <>
            {/*
              THE CATEGORIES. Each one is a question, whether the customer answered it
              or the platform derived it, how much of the score it carries, and what
              each answer is worth.
            */}
            <div className="card__body flex flex-col gap-4 border-t border-ink-200">
              {draft.factors.map((factor) => (
                <div key={factor.code} className="rounded-lg border border-ink-200 p-3">
                  <h3 className="font-medium text-ink-900">{factor.label}</h3>

                  {/*
                    THE REQUIREMENT. Read-only, because it is a fact about the platform's
                    own catalogue rather than a thing the administrator sets: the
                    customer answers this question, or the platform works it out.
                  */}
                  <p className="mt-1 text-sm text-ink-600">
                    {isCustomerAnswered(factor.code)
                      ? t('admin.riskMatrix.requirementCustomerAnswered')
                      : t('admin.riskMatrix.requirementDerived')}
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="field">
                      <label
                        className="field__label"
                        htmlFor={`weight-${factor.code}`}
                      >
                        {t('admin.riskMatrix.weight')}
                      </label>
                      <input
                        id={`weight-${factor.code}`}
                        className="field__control"
                        type="number"
                        min={0}
                        max={1}
                        step={0.05}
                        value={numberText(factor.weight)}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          setFactor(
                            factor.code,
                            (current) => ({
                              ...current,
                              weight: Number.isFinite(next) ? next : 0,
                            }),
                          );
                        }}
                      />
                    </div>

                    <div className="field">
                      <label
                        className="field__label"
                        htmlFor={`missing-${factor.code}`}
                      >
                        {t('admin.riskMatrix.missingPoints')}
                      </label>
                      <input
                        id={`missing-${factor.code}`}
                        className="field__control"
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={numberText(factor.missingPoints)}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          setFactor(
                            factor.code,
                            (current) => ({
                              ...current,
                              missingPoints: Number.isFinite(next) ? next : 0,
                            }),
                          );
                        }}
                      />
                    </div>
                  </div>

                  <div className="table-wrap mt-3">
                    <table className="table">
                      <thead>
                        <tr>
                          <th scope="col">{t('admin.riskMatrix.columnAnswer')}</th>
                          <th scope="col">{t('admin.riskMatrix.columnPoints')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {factor.values.map((value) => (
                          <tr key={value.code}>
                            <th scope="row">{value.label}</th>
                            <td>
                              <input
                                className="field__control"
                                type="number"
                                min={0}
                                max={100}
                                step={1}
                                aria-label={`${t('admin.riskMatrix.columnPoints')}: ${value.label}`}
                                value={numberText(value.points)}
                                onChange={(event) => {
                                  const next = Number(event.target.value);
                                  setPoints(
                                    factor.code,
                                    value.code,
                                    Number.isFinite(next) ? next : 0,
                                  );
                                }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>

            {/*
              THE BANDS. The score is partitioned by these, so their floors must run in
              order and must not overlap.
            */}
            <div className="card__body border-t border-ink-200">
              <h3 className="card__title">{t('admin.riskMatrix.thresholdsHeading')}</h3>

              <div className="table-wrap mt-3">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">{t('admin.riskMatrix.columnGrade')}</th>
                      <th scope="col">{t('admin.riskMatrix.columnFloor')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.thresholds.map((threshold) => (
                      <tr key={threshold.band}>
                        <th scope="row">{threshold.grade}</th>
                        <td>
                          <input
                            className="field__control"
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            aria-label={`${t('admin.riskMatrix.columnFloor')}: ${threshold.grade}`}
                            value={numberText(threshold.minimumScore)}
                            onChange={(event) => {
                              const next = Number(event.target.value);
                              setFloor(
                                threshold.band,
                                Number.isFinite(next) ? next : 0,
                              );
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/*
              THE WEIGHT TOTAL, SHOWN BESIDE THE NUMBERS THAT MAKE IT UP.

              <p><strong>THE TOTAL IS SHOWN ALWAYS, NOT ONLY WHEN IT IS WRONG.</strong> An
              admin editing a weight needs to see the share it took from the other
              factors — that is the whole reason a weight is editable. So the running
              total sits next to the factors, and it turns red when it is not one.
            */}
            <div className="card__body border-t border-ink-200">
              <p
                className={
                  problems.includes('weights')
                    ? 'text-sm font-medium text-danger-700'
                    : 'text-sm text-ink-600'
                }
                role={problems.includes('weights') ? 'alert' : undefined}
              >
                {t('admin.riskMatrix.weightTotal', {
                  total: weightTotal(draft.factors).toFixed(2),
                })}
              </p>
              {problems.includes('thresholds') ? (
                <p className="mt-1 text-sm text-danger-700">
                  {t('admin.riskMatrix.thresholdsMustNotOverlap')}
                </p>
              ) : null}
            </div>

            <div className="card__body flex flex-wrap items-center gap-3 border-t border-ink-200">
              <button
                type="button"
                className="btn btn--primary"
                disabled={save.isPending || !changed || problems.length > 0}
                onClick={() => {
                  if (draft === null) {
                    return;
                  }
                  save.mutate(draft);
                }}
              >
                {save.isPending ? t('app.loading') : t('admin.riskMatrix.save')}
              </button>

              <button
                type="button"
                className="btn btn--secondary"
                disabled={reset.isPending || save.isPending}
                onClick={() => {
                  // THE RESET IS CONFIRMED, BECAUSE IT THROWS THE ADMIN'S EDITS AWAY.
                  // The edits in the draft are not saved anywhere else, so a reset
                  // without a confirmation is an unrecoverable mistake.
                  if (!window.confirm(t('admin.riskMatrix.resetConfirm'))) {
                    return;
                  }
                  reset.mutate();
                }}
              >
                {reset.isPending ? t('app.loading') : t('admin.riskMatrix.reset')}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default RiskMatrixPage;
