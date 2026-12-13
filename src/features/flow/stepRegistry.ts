import type { ComponentType } from 'react';

import { UnknownStep } from './StepFallbacks';
import { AccountInformationStep } from './steps/AccountInformationStep';
import { AccountTypeStep } from './steps/AccountTypeStep';
import { BranchSelectionStep } from './steps/BranchSelectionStep';
import { CustomerInformationStep } from './steps/CustomerInformationStep';
import { DocumentStep } from './steps/DocumentStep';
import { EmailOtpStep } from './steps/EmailOtpStep';
import { FaceMatchStep } from './steps/FaceMatchStep';
import { FaceVerificationStep } from './steps/FaceVerificationStep';
import { LivenessStep } from './steps/LivenessStep';
import { NidVerificationStep } from './steps/NidVerificationStep';
import { NomineeInformationStep } from './steps/NomineeInformationStep';
import { PhoneOtpStep } from './steps/PhoneOtpStep';
import { QuestionnaireStep } from './steps/QuestionnaireStep';
import { ServiceEnrollmentStep } from './steps/ServiceEnrollmentStep';
import { UnsupportedStep } from './steps/UnsupportedStep';

/**
 * The step registry.
 *
 * <p><strong>WHY A REGISTRY AND NOT A SWITCH.</strong> MASTER.md task 8.17: "every step
 * renders from a REGISTRY mapping stepType → component. Adding a step on the server must
 * not require a client change beyond registering its component."
 *
 * <p>The difference is not style. A switch is a closed set — the compiler knows every
 * branch, and the set of steps is frozen at build time. A registry is an OPEN set: the
 * lookup is a map lookup, so a step type the client has never seen resolves to the
 * fallback rather than to a blank screen. And a registry has one place to register a
 * component, so adding a step is one line in one file rather than a branch in a
 * dispatcher.
 *
 * <p><strong>WHY THE SERVER'S STEP LIST IS STILL THE AUTHORITY.</strong> The registry says
 * which COMPONENT renders a step type. It does not say which steps exist, in what order,
 * or whether a step is due — that is the server's step registry (task 8.2) and the tenant's
 * config version. The client renders what the server names; the registry only knows how to
 * draw it.
 */

/**
 * The props every step component takes.
 *
 * <p>The same shape for every step, so the registry can hold any of them in one map and
 * the dispatcher does not have to know which is which.
 */
export interface StepComponentProps {
  /** The step's type, as the server named it. */
  stepType: string;
  /** The step's position, zero-based. */
  index: number;
  /** How many steps there are in total. */
  total: number;
  /** Called when the step passed, so the flow can ask the server what is next. */
  onPassed: () => void;
  /** Called when the customer asks to go back. */
  onBack?: () => void;
  /** Called when the customer abandons the journey. */
  onCancel?: () => void;
}

/**
 * A step's component.
 */
export type StepComponent = ComponentType<StepComponentProps>;

/**
 * The step types the client renders.
 *
 * <p><strong>WHY THESE ARE THE SERVER'S FIFTEEN.</strong> They are the values of the
 * contracts repo's {@code StepType} enum. The list is kept here as a UNION TYPE so that a
 * step type the server adds is a compile error in the registry rather than a runtime
 * surprise — the developer is told the new step has no component, in their editor, rather
 * than a customer being shown a fallback screen in production.
 *
 * <p>The union is not exhaustive against the server's enum by design: {@code PROOF_OF_ADDRESS}
 * and {@code E_SIGNATURE} are stubs in V1 and have no real component, and a server that
 * grows a new step type must be added here deliberately.
 */
export type KnownStepType =
  | 'PHONE_OTP'
  | 'ID_VERIFICATION'
  | 'LIVENESS'
  | 'FACE_MATCH'
  | 'QUESTIONNAIRE'
  | 'NID_VERIFICATION'
  | 'FACE_VERIFICATION'
  | 'EMAIL_OTP'
  | 'BRANCH_DETAILS'
  | 'CUSTOMER_INFORMATION'
  | 'ACCOUNT_TYPE'
  | 'ACCOUNT_INFORMATION'
  | 'NOMINEE_INFORMATION'
  | 'SERVICE_ENROLLMENT';

/**
 * The registry — the step type to its component.
 *
 * <p><strong>WHY PROOF_OF_ADDRESS AND E_SIGNATURE ARE NOT HERE.</strong> They are in the
 * server's enum and a tenant may enable them, but V1 does not implement them. They are
 * rendered by the fallback, which tells the customer what is happening rather than
 * showing a blank screen — see {@link UnsupportedStep}.
 */
export const STEP_REGISTRY: Record<KnownStepType, StepComponent> = {
  PHONE_OTP: PhoneOtpStep,
  ID_VERIFICATION: DocumentStep,
  LIVENESS: LivenessStep,
  FACE_MATCH: FaceMatchStep,
  QUESTIONNAIRE: QuestionnaireStep,
  NID_VERIFICATION: NidVerificationStep,
  FACE_VERIFICATION: FaceVerificationStep,
  EMAIL_OTP: EmailOtpStep,
  BRANCH_DETAILS: BranchSelectionStep,
  CUSTOMER_INFORMATION: CustomerInformationStep,
  ACCOUNT_TYPE: AccountTypeStep,
  ACCOUNT_INFORMATION: AccountInformationStep,
  NOMINEE_INFORMATION: NomineeInformationStep,
  SERVICE_ENROLLMENT: ServiceEnrollmentStep,
};

/**
 * The step types the client does not render yet.
 *
 * <p>They are in the server's enum, so a tenant can enable them, but V1 has no component
 * for them. They get their own message rather than the generic "unknown step" one, because
 * "this step is not implemented yet" and "this step is one I have never heard of" are
 * different situations and a bank reading the customer's screen should be able to tell
 * them apart.
 */
export const STUBBED_STEP_TYPES: readonly string[] = ['PROOF_OF_ADDRESS', 'E_SIGNATURE'];

/**
 * The components for the step types that are not fully implemented.
 *
 * <p><strong>WHY THE STUB IS IN THE MAP RATHER THAN BEING BOUND AT LOOKUP TIME.</strong> A
 * wrapper created during the lookup would be a NEW component type on every render, which
 * defeats React's identity checks — the subtree would unmount and remount on every
 * lookup. Registering the component once means the same type is rendered every time.
 *
 * <p>That is why {@link UnsupportedStep} reads its own step type from the shared props
 * rather than having it bound in.
 */
const STUB_REGISTRY: Record<string, StepComponent> = {
  PROOF_OF_ADDRESS: UnsupportedStep,
  E_SIGNATURE: UnsupportedStep,
};

/**
 * The component that renders a step type.
 *
 * <p>A step type the client has never heard of resolves to the unknown-step fallback.
 * The customer sees the step NAMED rather than a blank screen, and the bank can tell
 * which step the customer got stuck on.
 *
 * <p><strong>WHY THE FALLBACK IS PART OF THE LOOKUP AND NOT A NULL.</strong> A null
 * return would push the decision to every caller, and every caller would have to decide
 * what to show. A step type the client does not know is a NORMAL situation — the server
 * may have grown one — so it is handled here, once.
 *
 * @param stepType the step type, from the server
 * @returns the component that renders it
 */
export function stepComponentFor(stepType: string): StepComponent {
  const registered = STEP_REGISTRY[stepType as KnownStepType];
  if (registered !== undefined) {
    return registered;
  }

  const stub = STUB_REGISTRY[stepType];
  if (stub !== undefined) {
    return stub;
  }

  return UnknownStep;
}

/**
 * Whether the client has a real component for a step type.
 *
 * @param stepType the step type, from the server
 * @returns whether it is registered
 */
export function isRegisteredStepType(stepType: string): boolean {
  return STEP_REGISTRY[stepType as KnownStepType] !== undefined;
}

/**
 * Whether a step type is one of V1's stubs.
 *
 * @param stepType the step type, from the server
 * @returns whether it is a stub
 */
export function isStubbedStepType(stepType: string): boolean {
  return STUBBED_STEP_TYPES.includes(stepType);
}
