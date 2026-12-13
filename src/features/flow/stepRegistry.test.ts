import { describe, expect, it } from 'vitest';

import {
  STEP_REGISTRY,
  isRegisteredStepType,
  isStubbedStepType,
  stepComponentFor,
  type KnownStepType,
} from './stepRegistry';

/**
 * The tests for the step registry.
 *
 * <p><strong>WHY THIS MATTERS MORE THAN A LOOKUP TABLE USUALLY DOES.</strong> The
 * registry is the client's half of the contract with the server's step registry. A step
 * type that the server sends and the client cannot render is a customer who is stuck,
 * and it is a failure that is invisible until a tenant enables that step — which is
 * exactly the kind of failure that reaches production.
 *
 * <p>So the tests assert against the SERVER'S list, not against the registry's own
 * contents. A test that asserted "every registered step has a component" would pass
 * even if the registry forgot a step the server knows.
 */

/**
 * The step types the contracts repo's {@code StepType} enum defines.
 *
 * <p><strong>WHY THIS LIST IS WRITTEN OUT HERE.</strong> It is the server's vocabulary,
 * and it is the thing the client has to cover. Copying it into the test rather than
 * importing it from the registry is deliberate: a test that reads the registry's own
 * list proves nothing. The test's list is a RESTATEMENT of the server's contract, and it
 * fails when the two disagree.
 */
const SERVER_STEP_TYPES: readonly string[] = [
  'PHONE_OTP',
  'ID_VERIFICATION',
  'LIVENESS',
  'FACE_MATCH',
  'QUESTIONNAIRE',
  'NID_VERIFICATION',
  'PROOF_OF_ADDRESS',
  'E_SIGNATURE',
  'EMAIL_OTP',
  'BRANCH_DETAILS',
  'FACE_VERIFICATION',
  'CUSTOMER_INFORMATION',
  'ACCOUNT_TYPE',
  'ACCOUNT_INFORMATION',
  'NOMINEE_INFORMATION',
  'SERVICE_ENROLLMENT',
];

/**
 * The step types V1 implements with a real component.
 */
const IMPLEMENTED_STEP_TYPES: readonly string[] = [
  'PHONE_OTP',
  'ID_VERIFICATION',
  'LIVENESS',
  'FACE_MATCH',
  'QUESTIONNAIRE',
  'NID_VERIFICATION',
  'EMAIL_OTP',
  'BRANCH_DETAILS',
  'FACE_VERIFICATION',
  'CUSTOMER_INFORMATION',
  'ACCOUNT_TYPE',
  'ACCOUNT_INFORMATION',
  'NOMINEE_INFORMATION',
  'SERVICE_ENROLLMENT',
];

describe('step registry — coverage of the server\'s step types', () => {
  it('has a component for EVERY step type the server can send', () => {
    for (const stepType of SERVER_STEP_TYPES) {
      expect(stepComponentFor(stepType)).toBeDefined();
    }
  });

  it('implements the fourteen step types V1 supports', () => {
    for (const stepType of IMPLEMENTED_STEP_TYPES) {
      expect(isRegisteredStepType(stepType)).toBe(true);
      expect(isStubbedStepType(stepType)).toBe(false);
    }
  });

  it('stubs the two step types the server defines but V1 does not implement', () => {
    // PROOF_OF_ADDRESS and E_SIGNATURE are in the server's enum and a tenant may
    // enable them, but V1 has no component. They must still resolve to SOMETHING —
    // a customer who hits one must be told, not shown a blank screen.
    for (const stepType of ['PROOF_OF_ADDRESS', 'E_SIGNATURE']) {
      expect(isRegisteredStepType(stepType)).toBe(false);
      expect(isStubbedStepType(stepType)).toBe(true);
      expect(stepComponentFor(stepType)).toBeDefined();
    }
  });

  it('registers exactly the fourteen implemented step types', () => {
    // If a new step is implemented, this test fails until the list above is updated —
    // which is the point. It is the check that the registry and the test agree, and
    // the test's list is the one restated from the server's contract.
    expect(Object.keys(STEP_REGISTRY).sort()).toEqual([...IMPLEMENTED_STEP_TYPES].sort());
  });
});

describe('step registry — a step type the client has never heard of', () => {
  it('resolves to the fallback rather than to nothing', () => {
    // A server that grows a new step type must not break the customer. The lookup
    // returns a component for EVERY input — there is no null case.
    const component = stepComponentFor('A_BRAND_NEW_STEP');

    expect(component).toBeDefined();
    expect(component).not.toBeNull();
  });

  it('is not registered and is not a stub', () => {
    expect(isRegisteredStepType('A_BRAND_NEW_STEP')).toBe(false);
    expect(isStubbedStepType('A_BRAND_NEW_STEP')).toBe(false);
  });

  it('resolves to the SAME component every time', () => {
    // A component created fresh on each lookup would be a new type on each render,
    // which defeats React's identity checks — the subtree would unmount and remount.
    // The fallback is a single registered component, so the identity is stable.
    expect(stepComponentFor('A_BRAND_NEW_STEP')).toBe(stepComponentFor('A_BRAND_NEW_STEP'));
  });

  it('resolves to a different component from a registered step', () => {
    // If the fallback were the same as a real step's component, the customer would be
    // shown the wrong screen — a real step's form for an unknown step.
    expect(stepComponentFor('A_BRAND_NEW_STEP')).not.toBe(stepComponentFor('PHONE_OTP'));
  });
});

describe('step registry — the lookup is stable', () => {
  it('returns the same component for the same registered step type', () => {
    for (const stepType of IMPLEMENTED_STEP_TYPES) {
      expect(stepComponentFor(stepType)).toBe(stepComponentFor(stepType));
    }
  });

  it('returns a distinct component for each implemented step type', () => {
    // Two step types sharing a component would show the phone OTP form for the email
    // OTP — a silent, data-leaking mix-up.
    const components = IMPLEMENTED_STEP_TYPES.map((stepType) => stepComponentFor(stepType));

    expect(new Set(components).size).toBe(IMPLEMENTED_STEP_TYPES.length);
  });

  it('gives every registered step the SAME props type', () => {
    // The registry's map is typed as Record<KnownStepType, StepComponent>, so
    // TypeScript already enforces this. The runtime check is that the map is not
    // empty and that every entry is a function.
    for (const stepType of Object.keys(STEP_REGISTRY)) {
      expect(typeof STEP_REGISTRY[stepType as KnownStepType]).toBe('function');
    }
  });
});
