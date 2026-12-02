import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import { StepShell } from '../StepShell';

/**
 * Reads a step's config from the flow store.
 */
function useStepConfig(stepType: string): Record<string, unknown> | undefined {
  const steps = useFlowStore((state) => state.steps);
  return steps.find((step) => step.type === stepType)?.config;
}

/**
 * The {@code BRANCH_DETAILS} step.
 *
 * <p><strong>Why the branches come from the server.</strong> The branch list is the
 * bank's, and it changes. A hardcoded list would go stale the day a branch closed, and a
 * customer could not file their application there.
 */
export function BranchStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: {
  index: number;
  total: number;
  onPassed: () => void;
  onBack?: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const { submit, isSubmitting, errorMessage } = useStep('BRANCH_DETAILS');

  const [branchId, setBranchId] = useState<string>('');

  /**
   * Whether the branch was already fixed for the customer.
   *
   * <p>Some banks assign the branch from the customer's account rather than asking. The
   * server knows which case applies, and it says so in the step's config — so the client
   * renders the branch as fixed instead of offering a choice the customer cannot change.
   */
  const isFixed = useStepConfig('BRANCH_DETAILS')?.['fixed'] === true;


  const submitBranch = async () => {
    const response = await submit({ branchId });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  return (
    <StepShell
      stepType="BRANCH_DETAILS"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('app.submit')}
      busy={isSubmitting}
      onSubmit={() => void submitBranch()}
    >
      {isFixed ? <p>{t('flow.branch.fixed')}</p> : <p>{t('flow.branch.description')}</p>}

      <div className="field">
        <label htmlFor="branchId">{t('flow.branch.select')}</label>
        <input
          id="branchId"
          type="text"
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
        />
      </div>
    </StepShell>
  );
}
