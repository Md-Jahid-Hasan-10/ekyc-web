import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import { ErrorNotice } from '@/components/ErrorNotice';
import { ApiError } from '@/api/client';
import {
  RISK_OPTION_CODES,
  addRiskOption,
  deactivateRiskOption,
  getRiskOptions,
  reorderRiskOption,
  updateRiskOption,
  type RiskOption,
  type RiskOptionView,
} from '@/features/admin/riskOptionsApi';

/**
 * THE TENANT ADMINISTRATOR'S DROPDOWN OPTIONS — the answers their customers may give.
 *
 * <p><strong>THE OPTIONS ARE THE BANK'S, AND THE BANK DECIDES WHAT A CUSTOMER MAY
 * ANSWER.</strong> The platform offers the questions; the bank offers the answers. So this
 * editor is where a bank adds "Freelance Designer" to the professions, gives it three
 * points, and puts it where they want it in the list.
 *
 * <p><strong>AND EVERY CHANGE IS IMMEDIATE, BECAUSE EVERY CHANGE PUBLISHES A NEW MATRIX
 * VERSION.</strong> The server does not edit an option in place — it writes a new version
 * of the whole matrix and audits the change. So there is no "save" button here: each
 * action IS the change, and each action says what it did.
 *
 * <p><strong>AN OPTION IS DEACTIVATED, NEVER DELETED.</strong> A customer may already have
 * chosen it, and a case that chose it must still be able to say what it chose. So the row
 * survives with its label and its points; the customer simply stops being offered it.
 *
 * <p><strong>AND THE INACTIVE OPTIONS STAY VISIBLE.</strong> An administrator who has
 * deactivated three options needs to see that they are still there — they are part of the
 * matrix, and they are what the old cases were scored under.
 */

/**
 * The props the editor needs.
 */
interface RiskOptionsEditorProps {
  /** The factor whose options are being edited. */
  factorCode: string;
  /** The factor's label, in the tenant's own words. */
  factorLabel: string;
}

/**
 * One factor's options, and the editor for them.
 */
export function RiskOptionsEditor({ factorCode, factorLabel }: RiskOptionsEditorProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  /**
   * The code of the option being added, and its label and points.
   *
   * <p><strong>THE NEW OPTION IS A DRAFT, NOT A ROW.</strong> A half-typed option is not
   * an option, and the server would refuse it anyway — a code is required, and a label
   * is required, and the label has to be unique within the factor.
   */
  const [draft, setDraft] = useState({ code: '', label: '', points: '1' });

  /**
   * The option whose points are being edited inline.
   *
   * <p><strong>THE POINTS ARE EDITED WHERE THEY ARE SHOWN.</strong> An administrator
   * comparing two options wants to change one and see the other, not open a dialog and
   * come back.
   */
  const [editingPoints, setEditingPoints] = useState<string | null>(null);
  const [pointsText, setPointsText] = useState('0');

  const queryKey = ['tenant', 'risk-options', factorCode];

  const options = useQuery({
    queryKey,
    queryFn: () => getRiskOptions(factorCode),
  });

  /**
   * Every mutation writes the factor's options back into the cache, and the matrix is
   * re-read too — because every option change publishes a new matrix VERSION, and the
   * matrix page shows which version is in force.
   */
  function apply(result: RiskOptionView): void {
    queryClient.setQueryData(queryKey, result);
    void queryClient.invalidateQueries({ queryKey: ['tenant', 'risk-matrix'] });
  }

  const add = useMutation({
    mutationFn: (request: { code: string; label: string; points: number }) =>
      addRiskOption(factorCode, request),
    onSuccess: (result) => {
      apply(result);
      setDraft({ code: '', label: '', points: '1' });
    },
  });

  const update = useMutation({
    mutationFn: (request: { optionCode: string; label: string; points: number }) =>
      updateRiskOption(factorCode, request.optionCode, {
        label: request.label,
        points: request.points,
      }),
    onSuccess: apply,
  });

  const deactivate = useMutation({
    mutationFn: (optionCode: string) => deactivateRiskOption(factorCode, optionCode),
    onSuccess: apply,
  });

  const reorder = useMutation({
    mutationFn: (request: { optionCode: string; position: number }) =>
      reorderRiskOption(factorCode, request.optionCode, request.position),
    onSuccess: apply,
  });

  /**
   * The refusal the server sent, if it sent one this editor knows how to explain.
   */
  function refusalFor(error: unknown): string | null {
    if (!(error instanceof ApiError)) {
      return null;
    }

    if (error.is(RISK_OPTION_CODES.duplicateLabel)) {
      return t('admin.riskOptions.refusalDuplicateLabel');
    }
    if (error.is(RISK_OPTION_CODES.invalidPoints)) {
      return t('admin.riskOptions.refusalInvalidPoints');
    }
    if (error.is(RISK_OPTION_CODES.noActiveOption)) {
      return t('admin.riskOptions.refusalNoActiveOption');
    }
    if (error.is(RISK_OPTION_CODES.unknownOption)) {
      return t('admin.riskOptions.refusalUnknownOption');
    }
    if (error.is(RISK_OPTION_CODES.notACustomerFactor)) {
      return t('admin.riskOptions.refusalNotAFactor');
    }

    return null;
  }

  const refusal = refusalFor(add.error ?? update.error ?? deactivate.error ?? reorder.error);

  /**
   * The options, in the order the customers see them.
   *
   * <p><strong>THE SERVER ORDERS THEM, AND THE SERVER IS RIGHT.</strong> The order is
   * data — the administrator chose it — and the server holds it.
   */
  const list: RiskOption[] = options.data?.options ?? [];

  /**
   * The option the administrator is about to move.
   */
  function move(option: RiskOption, offset: number): void {
    const target = option.position + offset;
    if (target < 0 || target >= list.length) {
      return;
    }
    reorder.mutate({ optionCode: option.code, position: target });
  }

  return (
    <div className="mt-3 rounded-lg border border-ink-200 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-medium text-ink-900">{factorLabel}</h4>
        <span className="text-xs tracking-wide text-ink-500 uppercase">{factorCode}</span>
      </div>

      <p className="mt-1 text-sm text-ink-600">{t('admin.riskOptions.intro')}</p>

      {options.error !== null && options.error !== undefined ? (
        <ErrorNotice
          error={options.error}
          title={t('admin.riskOptions.loadFailed')}
          onRetry={() => void options.refetch()}
        />
      ) : null}

      {refusal !== null ? (
        <div className="notice notice--danger mt-3" role="alert" aria-live="assertive">
          <div className="flex-1">
            <p className="notice__title">{t('admin.riskOptions.changeFailed')}</p>
            <p className="notice__body">{refusal}</p>
          </div>
        </div>
      ) : null}

      <div className="table-wrap mt-3">
        <table className="table">
          <caption className="sr-only">
            {t('admin.riskOptions.optionsFor', { factor: factorLabel })}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t('admin.riskOptions.columnAnswer')}</th>
              <th scope="col">{t('admin.riskOptions.columnPoints')}</th>
              <th scope="col">{t('admin.riskOptions.columnOrder')}</th>
              <th scope="col">{t('admin.riskOptions.columnState')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((option) => (
              <tr key={option.code}>
                <th scope="row">{option.label}</th>
                <td>
                  {editingPoints === option.code ? (
                    <>
                      <input
                        className="field__control"
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        aria-label={`${t('admin.riskOptions.columnPoints')}: ${option.label}`}
                        value={pointsText}
                        onChange={(event) => setPointsText(event.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn--secondary mt-1"
                        onClick={() => {
                          const next = Number(pointsText);
                          setEditingPoints(null);
                          update.mutate({
                            optionCode: option.code,
                            label: option.label,
                            points: Number.isFinite(next) ? next : option.points,
                          });
                        }}
                      >
                        {t('admin.riskOptions.savePoints')}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--link"
                      aria-label={`${t('admin.riskOptions.columnPoints')}: ${option.label}`}
                      onClick={() => {
                        setEditingPoints(option.code);
                        setPointsText(String(option.points));
                      }}
                    >
                      {option.points}
                    </button>
                  )}
                </td>
                <td>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="btn btn--secondary"
                      aria-label={t('admin.riskOptions.moveUp', { option: option.label })}
                      disabled={option.position === 0 || reorder.isPending}
                      onClick={() => move(option, -1)}
                    >
                      {'\u2191'}
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      aria-label={t('admin.riskOptions.moveDown', { option: option.label })}
                      disabled={option.position === list.length - 1 || reorder.isPending}
                      onClick={() => move(option, 1)}
                    >
                      {'\u2193'}
                    </button>
                  </div>
                </td>
                <td>
                  {option.active ? (
                    <button
                      type="button"
                      className="btn btn--secondary"
                      disabled={deactivate.isPending}
                      onClick={() => deactivate.mutate(option.code)}
                    >
                      {t('admin.riskOptions.deactivate')}
                    </button>
                  ) : (
                    <span className="text-sm text-ink-500">
                      {t('admin.riskOptions.inactive')}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/*
        THE NEW OPTION. A draft until it is added — a half-typed option is not an option,
        and the server would refuse it.
      */}
      <div className="mt-3">
        <h5 className="text-sm font-medium text-ink-900">
          {t('admin.riskOptions.addHeading')}
        </h5>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="field">
            <label className="field__label" htmlFor={`option-code-${factorCode}`}>
              {t('admin.riskOptions.columnCode')}
            </label>
            <input
              id={`option-code-${factorCode}`}
              className="field__control"
              value={draft.code}
              onChange={(event) =>
                setDraft((current) => ({ ...current, code: event.target.value }))
              }
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`option-label-${factorCode}`}>
              {t('admin.riskOptions.columnLabel')}
            </label>
            <input
              id={`option-label-${factorCode}`}
              className="field__control"
              value={draft.label}
              onChange={(event) =>
                setDraft((current) => ({ ...current, label: event.target.value }))
              }
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`option-points-${factorCode}`}>
              {t('admin.riskOptions.columnPoints')}
            </label>
            <input
              id={`option-points-${factorCode}`}
              className="field__control"
              type="number"
              min={0}
              max={100}
              step={1}
              value={draft.points}
              onChange={(event) =>
                setDraft((current) => ({ ...current, points: event.target.value }))
              }
            />
          </div>
        </div>
        <button
          type="button"
          className="btn btn--primary mt-2"
          disabled={add.isPending || draft.code.trim() === '' || draft.label.trim() === ''}
          onClick={() => {
            const points = Number(draft.points);
            add.mutate({
              code: draft.code.trim(),
              label: draft.label.trim(),
              points: Number.isFinite(points) ? points : 0,
            });
          }}
        >
          {add.isPending ? t('app.loading') : t('admin.riskOptions.add')}
        </button>
      </div>
    </div>
  );
}

export default RiskOptionsEditor;
