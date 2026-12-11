import { describe, expect, it } from 'vitest';
import { useFlowStore, type OcrField } from './flowStore';

/**
 * The tests for the flow store.
 *
 * <p><strong>Why the OCR test is the important one.</strong> The original OCR value is a
 * regulatory record. A correction records what the customer says the document said, and
 * the two are DIFFERENT facts — the difference between them is exactly what an auditor
 * asks about. So a correction must never overwrite the original, and the test asserts
 * that the original survives.
 */
describe('flowStore — the step list comes from the server', () => {
  it('holds the steps it was given', () => {
    useFlowStore.getState().setSteps([
      { type: 'PHONE_OTP', index: 0, completed: false },
      { type: 'ID_VERIFICATION', index: 1, completed: false },
    ]);

    expect(useFlowStore.getState().steps).toHaveLength(2);
    expect(useFlowStore.getState().steps[0]?.type).toBe('PHONE_OTP');
  });

  it('clamps the current index when the list gets shorter', () => {
    useFlowStore.getState().setSteps([
      { type: 'A', index: 0, completed: true },
      { type: 'B', index: 1, completed: true },
      { type: 'C', index: 2, completed: false },
    ]);
    useFlowStore.getState().setViewingIndex(2);

    // The server sends a shorter list on resume. The pointer must not be left past the
    // end, or the current step renders as undefined and the customer sees a blank
    // screen.
    useFlowStore.getState().setSteps([{ type: 'A', index: 0, completed: true }]);

    expect(useFlowStore.getState().viewingIndex).toBe(0);
  });

  it('clamps an out-of-range index set directly', () => {
    useFlowStore.getState().setSteps([{ type: 'A', index: 0, completed: false }]);

    useFlowStore.getState().setViewingIndex(99);
    expect(useFlowStore.getState().viewingIndex).toBe(0);

    useFlowStore.getState().setViewingIndex(-5);
    expect(useFlowStore.getState().viewingIndex).toBe(0);
  });

  it('does not let a negative index through', () => {
    useFlowStore.getState().setSteps([{ type: 'A', index: 0, completed: false }]);
    useFlowStore.getState().setViewingIndex(-1);

    expect(useFlowStore.getState().viewingIndex).toBe(0);
  });
});

/**
 * <p><strong>WHY THE TWO POINTERS ARE SEPARATE.</strong> The pointer the customer is
 * looking at and the pointer the server thinks the customer is at are different facts.
 * A customer who pressed Back is looking at step 0 while the server's next step is
 * step 1. So the server's index is recorded on its own, and recording it does not move
 * the customer's pointer — otherwise the next refresh would throw them forward again,
 * which is the same defect as the one this change fixes, in a new place.
 */
describe('flowStore — the server index and the viewing index are different facts', () => {
  it('records the server index without moving the viewing pointer', () => {
    useFlowStore.getState().setSteps([
      { type: 'PHONE_OTP', index: 0, completed: true },
      { type: 'BRANCH_DETAILS', index: 1, completed: false },
    ]);
    useFlowStore.getState().setViewingIndex(0);

    useFlowStore.getState().setServerNextIndex(1);

    expect(useFlowStore.getState().serverNextIndex).toBe(1);
    // THE CUSTOMER IS STILL LOOKING AT STEP 0. They pressed Back.
    expect(useFlowStore.getState().viewingIndex).toBe(0);
  });

  it('clears the server index when the server names no next step', () => {
    useFlowStore.getState().setServerNextIndex(2);
    useFlowStore.getState().setServerNextIndex(null);

    expect(useFlowStore.getState().serverNextIndex).toBeNull();
  });
});

describe('flowStore — the OCR original is never overwritten', () => {
  const fields: OcrField[] = [
    {
      field: 'documentNumber',
      ocrValue: '1234567890',
      correctedValue: null,
      critical: true,
      confidence: 0.95,
    },
    {
      field: 'name',
      ocrValue: 'আব্দুল করিম',
      correctedValue: null,
      critical: false,
      confidence: 0.9,
    },
  ];

  it('records a correction in a separate field', () => {
    useFlowStore.getState().setOcrFields(fields);
    useFlowStore.getState().correctOcrField('documentNumber', '1234567891');

    const corrected = useFlowStore
      .getState()
      .ocrFields.find((field) => field.field === 'documentNumber');

    // The original stands.
    expect(corrected?.ocrValue).toBe('1234567890');
    // The correction is beside it.
    expect(corrected?.correctedValue).toBe('1234567891');
  });

  it('leaves the critical flag alone', () => {
    useFlowStore.getState().setOcrFields(fields);
    useFlowStore.getState().correctOcrField('documentNumber', '1234567891');

    const corrected = useFlowStore
      .getState()
      .ocrFields.find((field) => field.field === 'documentNumber');

    // The critical flag is what makes a correction raise the risk downstream, so a
    // correction must not be able to clear it.
    expect(corrected?.critical).toBe(true);
  });

  it('leaves the other fields untouched', () => {
    useFlowStore.getState().setOcrFields(fields);
    useFlowStore.getState().correctOcrField('documentNumber', '1234567891');

    const name = useFlowStore.getState().ocrFields.find((field) => field.field === 'name');
    expect(name?.ocrValue).toBe('আব্দুল করিম');
    expect(name?.correctedValue).toBeNull();
  });

  it('keeps the original when the fields are replaced wholesale', () => {
    useFlowStore.getState().setOcrFields(fields);
    useFlowStore.getState().correctOcrField('documentNumber', '1234567891');

    // The server re-sends the OCR fields. The original it sends is authoritative, and
    // the correction the customer already made is preserved on top of it.
    useFlowStore.getState().setOcrFields([
      {
        field: 'documentNumber',
        ocrValue: '1234567890',
        correctedValue: null,
        critical: true,
        confidence: 0.95,
      },
    ]);

    const field = useFlowStore
      .getState()
      .ocrFields.find((entry) => entry.field === 'documentNumber');
    expect(field?.ocrValue).toBe('1234567890');
  });
});

describe('flowStore — the answers are kept per step', () => {
  it('records an answer under its step type', () => {
    useFlowStore.getState().setAnswer('PHONE_OTP', { phone: '+8801712345678' });

    expect(useFlowStore.getState().answers['PHONE_OTP']).toEqual({
      phone: '+8801712345678',
    });
  });

  it('does not lose the answer to another step when one is recorded', () => {
    useFlowStore.getState().setAnswer('PHONE_OTP', { phone: '+8801712345678' });
    useFlowStore.getState().setAnswer('QUESTIONNAIRE', { answers: [] });

    expect(useFlowStore.getState().answers['PHONE_OTP']).toBeDefined();
    expect(useFlowStore.getState().answers['QUESTIONNAIRE']).toBeDefined();
  });
});

describe('flowStore — the clear', () => {
  it('empties everything', () => {
    useFlowStore.getState().setSteps([{ type: 'PHONE_OTP', index: 0, completed: false }]);
    useFlowStore.getState().setAnswer('PHONE_OTP', { phone: '+8801712345678' });
    useFlowStore.getState().setOcrFields([
      {
        field: 'x',
        ocrValue: '1',
        correctedValue: null,
        critical: false,
        confidence: 0.9,
      },
    ]);

    useFlowStore.getState().clear();

    const state = useFlowStore.getState();
    expect(state.steps).toEqual([]);
    expect(state.answers).toEqual({});
    expect(state.ocrFields).toEqual([]);
    expect(state.viewingIndex).toBe(0);
    expect(state.serverNextIndex).toBeNull();
  });
});
