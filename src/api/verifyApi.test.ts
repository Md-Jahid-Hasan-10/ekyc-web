import { describe, expect, it } from 'vitest';
import {
  normaliseSessionState,
  normaliseStepSubmission,
} from './verifyApi';

/**
 * The client's half of the session-state contract.
 *
 * <p><strong>WHY THIS TEST EXISTS, AND WHY IT HAD TO BE WRITTEN.</strong> The customer
 * flow's client and server disagreed about the field names, and no test caught it. The
 * reason is that both halves of the test suite were written in the CLIENT's shape: the
 * unit suite mocked {@code getSessionState} with the client's names, and the e2e spec
 * scripted the server's responses with the client's names. So the client was never asked
 * to read a real server's answer, and the translation was never exercised.
 *
 * <p>This test is the client's half of the pair. The API's
 * {@code SessionContractIT} is the server's half — it asserts the wire shape from the
 * server's side. Together they mean a rename on either side fails a build.
 *
 * <p><strong>AND THE SHAPES HERE ARE THE SERVER'S, NOT THE CLIENT'S.</strong> Writing
 * these fixtures in the client's own names would reproduce the exact blind spot that
 * let the gap through: the test would hand the client its own vocabulary and pass
 * whether or not the translation worked.
 */
describe('the session state the client reads', () => {
  describe("the server's own vocabulary", () => {
    /**
     * The shape the server actually sends: the step lists are `enabled` and
     * `completed`, the next step is `next`, and a step names itself with `stepType`
     * and `position`.
     */
    const serverAnswer = {
      sessionId: 'session-1',
      customerReference: 'REF-001',
      status: 'IN_PROGRESS',
      enabled: [
        { stepType: 'PHONE_OTP', position: 0, status: 'PENDING', completed: false },
        {
          stepType: 'BRANCH_DETAILS',
          position: 1,
          status: 'PENDING',
          completed: false,
          config: {
            mode: 'CUSTOMER_SELECT',
            branches: [{ id: 'BRANCH-001', name: 'ঢাকা শাখা' }],
          },
        },
      ],
      completed: [],
      next: { stepType: 'PHONE_OTP', position: 0, status: 'PENDING', completed: false },
      progress: { completed: 0, total: 2 },
      expiresAt: '2030-01-01T00:00:00Z',
      phoneLastDigits: '5678',
    };

    it('reads the step list out of `enabled`', () => {
      const state = normaliseSessionState(serverAnswer);

      expect(state.enabledSteps).toHaveLength(2);
      expect(state.enabledSteps[0]?.type).toBe('PHONE_OTP');
      expect(state.enabledSteps[1]?.type).toBe('BRANCH_DETAILS');
    });

    it('reads the position out of `position`', () => {
      const state = normaliseSessionState(serverAnswer);

      expect(state.enabledSteps[0]?.index).toBe(0);
      expect(state.enabledSteps[1]?.index).toBe(1);
    });

    it('reads the next step out of `next`', () => {
      const state = normaliseSessionState(serverAnswer);

      expect(state.nextStep?.type).toBe('PHONE_OTP');
      expect(state.nextStep?.index).toBe(0);
    });

    it('reads the completed list out of `completed`', () => {
      const state = normaliseSessionState({ ...serverAnswer, completed: ['PHONE_OTP'] });

      expect(state.completedSteps).toEqual(['PHONE_OTP']);
    });

    it('keeps the session\'s own facts', () => {
      const state = normaliseSessionState(serverAnswer);

      expect(state.sessionId).toBe('session-1');
      expect(state.customerReference).toBe('REF-001');
      expect(state.status).toBe('IN_PROGRESS');
      expect(state.progress).toEqual({ completed: 0, total: 2 });
    });

    it('carries the step\'s configuration through', () => {
      const state = normaliseSessionState(serverAnswer);

      expect(state.enabledSteps[1]?.config).toEqual({
        mode: 'CUSTOMER_SELECT',
        branches: [{ id: 'BRANCH-001', name: 'ঢাকা শাখা' }],
      });
    });
  });

  describe("the client's own vocabulary", () => {
    /**
     * The shape the server sends now that it has been aligned with the client.
     */
    const clientAnswer = {
      sessionId: 'session-1',
      customerReference: 'REF-001',
      status: 'IN_PROGRESS',
      enabledSteps: [{ type: 'PHONE_OTP', index: 0, completed: false }],
      completedSteps: [],
      nextStep: { type: 'PHONE_OTP', index: 0, completed: false },
      progress: { completed: 0, total: 1 },
    };

    it('reads it just as well', () => {
      const state = normaliseSessionState(clientAnswer);

      expect(state.enabledSteps[0]?.type).toBe('PHONE_OTP');
      expect(state.enabledSteps[0]?.index).toBe(0);
      expect(state.nextStep?.type).toBe('PHONE_OTP');
      expect(state.completedSteps).toEqual([]);
    });
  });

  describe('the completion flag', () => {
    it('reads a step that is done from the server\'s STATUS', () => {
      const state = normaliseSessionState({
        enabled: [
          { stepType: 'PHONE_OTP', position: 0, status: 'SUCCESS' },
          { stepType: 'LIVENESS', position: 1, status: 'SKIPPED' },
          { stepType: 'FACE_MATCH', position: 2, status: 'NOT_APPLICABLE' },
          { stepType: 'QUESTIONNAIRE', position: 3, status: 'PENDING' },
          { stepType: 'EMAIL_OTP', position: 4, status: 'FAILED' },
        ],
      });

      // All three of the statuses that mean "finished" must read as finished — a
      // skipped step is done, and the customer must not be asked to do it again.
      expect(state.enabledSteps.map((step) => step.completed)).toEqual([
        true,
        true,
        true,
        false,
        false,
      ]);
    });
  });

  describe('a missing field', () => {
    it('is an empty list, not a crash', () => {
      const state = normaliseSessionState({ sessionId: 'session-1' });

      expect(state.enabledSteps).toEqual([]);
      expect(state.completedSteps).toEqual([]);
      expect(state.nextStep).toBeNull();
      expect(state.progress).toEqual({ completed: 0, total: 0 });
    });

    it('leaves the status as IN_PROGRESS rather than undefined', () => {
      // An undefined status would make the client render nothing it can explain. The
      // customer must always be able to see WHERE they are.
      const state = normaliseSessionState({ sessionId: 'session-1' });

      expect(state.status).toBe('IN_PROGRESS');
    });
  });
});

describe('the step submission the client reads', () => {
  it('reads `passed` from the server\'s status', () => {
    const submission = normaliseStepSubmission({ stepType: 'PHONE_OTP', status: 'SUCCESS' });

    expect(submission.stepType).toBe('PHONE_OTP');
    expect(submission.passed).toBe(true);
  });

  it('reads a failed attempt as not passed', () => {
    const submission = normaliseStepSubmission({ stepType: 'PHONE_OTP', status: 'FAILED' });

    expect(submission.passed).toBe(false);
  });

  it('reads the client\'s own `passed` flag', () => {
    const submission = normaliseStepSubmission({ stepType: 'PHONE_OTP', passed: true });

    expect(submission.passed).toBe(true);
  });

  it('reads the next step out of `next`', () => {
    const submission = normaliseStepSubmission({
      stepType: 'PHONE_OTP',
      status: 'SUCCESS',
      next: { stepType: 'BRANCH_DETAILS', position: 1, status: 'PENDING' },
    });

    expect(submission.nextStep?.type).toBe('BRANCH_DETAILS');
    expect(submission.nextStep?.index).toBe(1);
  });

  it('reads the OCR fields the customer reviews', () => {
    const submission = normaliseStepSubmission({
      stepType: 'ID_VERIFICATION',
      status: 'SUCCESS',
      ocrFields: [
        { field: 'nid', value: '1234567890', confidence: 0.97, critical: true },
        { field: 'name', value: 'আব্দুল করিম', confidence: 0.88, critical: false },
      ],
    });

    expect(submission.ocrFields).toHaveLength(2);
    expect(submission.ocrFields?.[0]).toEqual({
      field: 'nid',
      value: '1234567890',
      confidence: 0.97,
      critical: true,
    });
  });

  it('has no OCR fields when the server sent none', () => {
    const submission = normaliseStepSubmission({ stepType: 'PHONE_OTP', status: 'SUCCESS' });

    expect(submission.ocrFields).toEqual([]);
  });
});
