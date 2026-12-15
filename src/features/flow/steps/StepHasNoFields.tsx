import { useTranslation } from '@/i18n';
import { StepShell } from '../StepShell';

/**
 * The props this screen needs.
 *
 * <p><strong>THERE IS NO {@code onPassed} BECAUSE THIS STEP CANNOT BE PASSED.</strong> A
 * step with nothing to fill in has no answer the server would accept, so there is no
 * "next" for it to hand the customer on to. The customer is given a way BACK, and the
 * journey continues from the step before.
 */
interface StepHasNoFieldsProps {
  /** The step's type, as the server named it. */
  stepType: string;
  /** The step's position, zero-based. */
  index: number;
  /** How many steps there are in total. */
  total: number;
  /** Called when the customer asks to go back. */
  onBack?: () => void;
  /** Called when the customer abandons the journey. */
  onCancel?: () => void;
}

/**
 * THE STEP HAS NOTHING TO SHOW — and the customer is told so, in their own language.
 *
 * <p><strong>WHY A BLANK FORM IS WORSE THAN AN HONEST MESSAGE.</strong> A step whose
 * configuration names no fields renders its title and its sentence and no inputs at all.
 * The customer sees a page with a heading and nothing to fill in — and a customer who
 * cannot tell a broken page from a page that is asking them nothing will press submit,
 * send an empty answer, and be refused with a message about fields they were never shown.
 *
 * <p>That is not a hypothetical. The {@code CUSTOMER_INFORMATION}, {@code
 * ACCOUNT_INFORMATION} and {@code SERVICE_ENROLLMENT} steps all rendered exactly this way
 * for every tenant onboarded through the platform's own default journey, because the
 * seeder wrote a step configuration for two steps and none for the rest.
 *
 * <p><strong>SO THE STEP SAYS SO, AND IT OFFERS A WAY BACK.</strong> The customer is
 * told the step is not available, in their own language, and given a Back button — so
 * they are not stranded on a dead screen. The server logs a warning naming the tenant
 * and the step, so the bank learns about it from the log rather than from a customer who
 * gave up.
 *
 * <p><strong>AND THE BACK BUTTON IS ONLY THERE WHEN THERE IS SOMEWHERE TO GO BACK TO.</strong>
 * A Back button on the first step of the journey would go nowhere.
 */
export function StepHasNoFields({
  stepType,
  index,
  total,
  onBack,
  onCancel,
}: StepHasNoFieldsProps) {
  const { t } = useTranslation();

  return (
    <StepShell
      stepType={stepType}
      index={index}
      total={total}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
    >
      <p className="notice notice--warning" role="alert">
        {t('flow.account.stepUnavailable')}
      </p>
    </StepShell>
  );
}
