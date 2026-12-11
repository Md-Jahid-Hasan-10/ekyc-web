import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import {
  getKycSteps,
  updateKycSteps,
  type KycStep,
} from '@/features/admin/adminApi';
import { ErrorNotice } from '@/components/ErrorNotice';
import { ApiError } from '@/api/client';

/**
 * THE TENANT ADMINISTRATOR'S KYC-STEPS SETTINGS.
 *
 * <p><strong>THE TENANT CHOOSES WHICH STEPS RUN; THE PLATFORM DECIDES THE ORDER THEY RUN
 * IN.</strong> So this page is a list of switches and NOT a list of draggable rows. A bank
 * that does not ask for a national identity card does not get a shorter journey — it gets
 * the same journey with that step taken out of it, and the order of the rest is exactly
 * what it was before.
 *
 * <p><strong>THE PHONE STEP IS ON, LOCKED, AND SAYS WHY.</strong> The mobile number is how
 * the platform knows it is talking to a customer, and it is the anchor the "continue your
 * verification" path uses to find a journey again. A journey without it is not a journey
 * the platform can complete or resume, so the switch is disabled rather than merely
 * refused — and the note under it says so, because a control that cannot be moved and
 * gives no reason reads as a broken page.
 *
 * <p><strong>THE SERVER IS THE AUTHORITY, AND THIS PAGE IS NOT THE JUDGE.</strong> The
 * switch for a locked step is disabled here, and the API refuses the change as well. The
 * two have to agree: a page that offers a switch the server refuses is a broken promise,
 * and a page that hides a switch the server allows is a page nobody can use. The
 * server-side check is the one that counts — it is what a maker calling the API directly
 * meets.
 *
 * <p><strong>AND THE DRAFT IS LOCAL UNTIL THE ADMIN SAVES IT.</strong> Switching a toggle
 * does not change anything until the save button is pressed, and the confirmation says
 * exactly what a change does: NEW customers see the new steps, and customers already in
 * progress keep the list they started with — because the journey is snapshotted onto the
 * session when it is created.
 */

/**
 * The server's code for a request that names a step the platform does not offer.
 */
const UNKNOWN_STEP_CODE = 'client.unknown_kyc_step';

/**
 * The server's code for a request that leaves out the mandatory step.
 */
const MANDATORY_STEP_MISSING_CODE = 'client.mandatory_kyc_step_missing';

/**
 * The step's own description, as the page shows it under the switch.
 *
 * <p><strong>THE DESCRIPTIONS ARE THE PAGE'S OWN, NOT THE API's.</strong> The API's
 * {@code displayName} is the platform's name for the step, used by the customer's journey
 * and by the reviewer's case detail. This page is the bank's own console and it explains
 * the step in the bank's terms — what the customer is actually asked for.
 *
 * @param stepId the step's id
 * @returns the translation key for its description
 */
function descriptionKey(stepId: string): string {
  return `admin.kycSteps.descriptions.${stepId}`;
}

/**
 * The names of the steps in the draft, in the order they run.
 *
 * <p><strong>THE ORDER IS THE SERVER'S, NOT THE DRAFT'S.</strong> The switches are a list
 * of eight rows in a fixed order; the draft is a set of names. So the list the page sends
 * is built by walking the rows in order — which means the order the server receives is
 * the order the platform decided, whatever order the admin clicked the switches in.
 *
 * @param steps the rows, in the fixed order
 * @param enabled the ids that are on in the draft
 * @returns the enabled ids, in the fixed order
 */
function enabledInOrder(steps: KycStep[], enabled: Set<string>): string[] {
  return steps.filter((step) => enabled.has(step.id)).map((step) => step.id);
}

export function KycStepsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  /**
   * The draft. Null until the setting has loaded, so the page cannot be saved from a
   * half-read list.
   */
  const [draft, setDraft] = useState<Set<string> | null>(null);

  /**
   * Whether the save has succeeded. Kept separate from the mutation's own state because
   * the mutation is reset when the setting is re-read, and the success notice has to
   * survive that.
   */
  const [saved, setSaved] = useState(false);

  const setting = useQuery({
    queryKey: ['tenant', 'kyc-steps'],
    queryFn: () => getKycSteps(),
  });

  const steps = setting.data?.steps ?? [];

  /**
   * The draft follows the server, until the admin touches a switch.
   *
   * <p><strong>THE DRAFT IS RE-SEEDED WHEN THE SERVER'S LIST ARRIVES, AND ONLY THEN.</strong>
   * Seeding it from an empty list would wipe the admin's own choices every time the
   * query re-runs — and the query re-runs after every save.
   */
  useEffect(() => {
    if (setting.data === undefined) {
      return;
    }
    setDraft(new Set(setting.data.steps.filter((step) => step.enabled).map((step) => step.id)));
  }, [setting.data]);

  const save = useMutation({
    mutationFn: (enabledSteps: string[]) => updateKycSteps(enabledSteps),
    onSuccess: (result) => {
      queryClient.setQueryData(['tenant', 'kyc-steps'], result);
      setDraft(new Set(result.steps.filter((step) => step.enabled).map((step) => step.id)));
      setSaved(true);
    },
  });

  /**
   * Whether the draft differs from what the server holds.
   */
  const changed =
    draft !== null &&
    setting.data !== undefined &&
    enabledInOrder(steps, draft).join('|') !==
      enabledInOrder(steps, new Set(steps.filter((step) => step.enabled).map((step) => step.id))).join('|');

  /**
   * Whether the admin has switched everything optional off.
   *
   * <p><strong>THIS IS ALLOWED, AND THE PAGE SAYS SO RATHER THAN REFUSING IT.</strong> A
   * bank that only wants to verify a mobile number is entitled to that. But it is a
   * decision worth making knowingly, so the page names what it means instead of blocking
   * it.
   */
  const onlyMandatory =
    draft !== null &&
    steps.length > 0 &&
    steps.every((step) => step.mandatory || !draft.has(step.id));

  /**
   * The refusal the server sent, if it sent one this page knows how to explain.
   */
  function refusalFor(error: unknown): string | null {
    if (!(error instanceof ApiError)) {
      return null;
    }

    if (error.is(MANDATORY_STEP_MISSING_CODE)) {
      return t('admin.kycSteps.mandatoryMissing');
    }

    if (error.is(UNKNOWN_STEP_CODE)) {
      return t('admin.kycSteps.unknownStep');
    }

    return null;
  }

  const refusal = refusalFor(save.error);

  return (
    <div className="mt-6 flex flex-col gap-6">
      {saved ? (
        <div className="notice notice--success" role="status">
          <div className="flex-1">
            <p className="notice__title">{t('admin.kycSteps.saved')}</p>
            <p className="notice__body">{t('admin.kycSteps.savedBody')}</p>
          </div>
        </div>
      ) : null}

      {onlyMandatory ? (
        <div className="notice notice--warning" role="status">
          <div className="flex-1">
            <p className="notice__title">{t('admin.kycSteps.phoneOnlyTitle')}</p>
            <p className="notice__body">{t('admin.kycSteps.phoneOnlyBody')}</p>
          </div>
        </div>
      ) : null}

      {setting.error ? (
        <ErrorNotice
          error={setting.error}
          title={t('admin.kycSteps.loadFailed')}
          onRetry={() => void setting.refetch()}
        />
      ) : null}

      {refusal !== null ? (
        <div className="notice notice--danger" role="alert" aria-live="assertive">
          <div className="flex-1">
            <p className="notice__title">{t('admin.kycSteps.saveFailed')}</p>
            <p className="notice__body">{refusal}</p>
          </div>
        </div>
      ) : save.error !== null && save.error !== undefined && refusal === null ? (
        <ErrorNotice error={save.error} title={t('admin.kycSteps.saveFailed')} />
      ) : null}

      <section className="card">
        <div className="card__body">
          <h2 className="card__title">{t('admin.kycSteps.heading')}</h2>
          <p className="mt-1 text-sm text-ink-600">{t('admin.kycSteps.intro')}</p>
        </div>

        <ul className="card__body flex flex-col gap-3 border-t border-ink-200">
          {steps.map((step, index) => {
            const on = draft?.has(step.id) ?? step.enabled;

            return (
              <li key={step.id}>
                <label className="field__checkbox">
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 rounded border-ink-300 accent-brand-600"
                    checked={on}
                    disabled={step.mandatory || draft === null}
                    onChange={(event) => {
                      const next = event.target.checked;
                      setSaved(false);
                      setDraft((current) => {
                        const updated = new Set(current ?? []);
                        if (next) {
                          updated.add(step.id);
                        } else {
                          updated.delete(step.id);
                        }
                        return updated;
                      });
                    }}
                  />

                  <span className="flex-1">
                    <span className="block font-medium text-ink-900">
                      <span className="text-ink-400">{index + 1}.</span>{' '}
                      {step.mandatory
                        ? t(`flow.steps.${step.id}`)
                        : (step.displayName || t(`flow.steps.${step.id}`))}
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-600">
                      {t(descriptionKey(step.id))}
                    </span>
                  </span>

                  {step.mandatory ? (
                    <span className="badge badge--brand shrink-0">
                      {t('admin.kycSteps.required')}
                    </span>
                  ) : null}
                </label>

                {step.mandatory ? (
                  <p className="mt-1 pl-8 text-xs text-ink-500">
                    {t('admin.kycSteps.requiredNote')}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>

        <div className="card__body flex flex-wrap items-center gap-3 border-t border-ink-200">
          <button
            type="button"
            className="btn btn--primary"
            disabled={save.isPending || draft === null || !changed}
            onClick={() => {
              if (draft === null) {
                return;
              }
              save.mutate(enabledInOrder(steps, draft));
            }}
          >
            {save.isPending ? t('app.loading') : t('admin.kycSteps.save')}
          </button>

          <p className="text-sm text-ink-600">{t('admin.kycSteps.saveNote')}</p>
        </div>
      </section>
    </div>
  );
}

export default KycStepsPage;
