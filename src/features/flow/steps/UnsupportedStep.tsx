import { useTranslation } from '@/i18n';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';

/**
 * The step types the client does not render yet.
 *
 * <p><strong>Why these are stubbed rather than omitted.</strong> {@code PROOF_OF_ADDRESS}
 * and {@code E_SIGNATURE} are in the server's {@code StepType} enum and a tenant may
 * enable them, but V1 does not implement them. A step the client cannot render must not
 * look like a broken app — the customer has to be told what is happening, in their
 * language, and the journey must not silently skip it.
 *
 * <p>These two are marked as stubs in the enum's own javadoc, so the server knows they
 * are not really done either. The customer sees a message rather than a blank screen,
 * and the bank sees a defined state rather than an unexplained gap in the progress
 * indicator.
 *
 * <p><strong>WHY IT READS ITS OWN TYPE FROM THE PROPS.</strong> The registry hands every
 * step component the same props, including the step type. That means this component can
 * go into the registry like any other, with no binding wrapper — and the wrapper would
 * have been a component created at lookup time, which is exactly the thing that defeats
 * React's identity checks.
 */
export function UnsupportedStep({ stepType, index, total }: StepComponentProps) {
  const { t } = useTranslation();
  const steps = useFlowStore((state) => state.steps);

  const config = steps.find((step) => step.type === stepType)?.config;

  return (
    <StepShell stepType={stepType} index={index} total={total}>
      <p>{t('flow.welcome')}</p>
      {typeof config?.['description'] === 'string' ? (
        <p>{config['description']}</p>
      ) : null}
    </StepShell>
  );
}
