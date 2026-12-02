import { create } from 'zustand';

/**
 * The customer's journey state.
 *
 * <p><strong>This store is in memory only.</strong> Everything in it is the customer's
 * journey: the steps, the answers they gave, and the corrections they made to the OCR
 * output. None of it is written to {@code localStorage}, {@code sessionStorage} or
 * IndexedDB. On reload it is gone, and the customer resumes through their resume link —
 * the server holds the truth, not the browser.
 *
 * <p><strong>Why the step list comes from the server and is never hardcoded.</strong> The
 * tenant configures which steps their customers go through, and in what order. A hardcoded
 * list in the frontend would be a second, stale, competing definition of the journey — and
 * the frontend's would be the one the customer sees, because the frontend renders it. The
 * server's list is the only one that can be right.
 *
 * <p><strong>Why the OCR original and the correction are kept apart.</strong> The original
 * OCR value is a regulatory record. Task 8.12 requires that a correction never overwrites
 * it, because "what the document said" and "what the customer said it said" are different
 * facts and the difference is what an auditor asks about. So the correction lives in a
 * SEPARATE field, and the original is never mutated.
 */

/**
 * One step in the customer's journey, as the server defined it.
 */
export interface FlowStep {
  /** The step's type, e.g. {@code PHONE_OTP}. */
  type: string;
  /** The step's position, zero-based. */
  index: number;
  /** Whether the customer has already completed it. */
  completed: boolean;
  /** The step's configuration, as the server sent it. */
  config?: Record<string, unknown>;
}

/**
 * A field the OCR read, and what the customer corrected it to.
 *
 * <p><strong>The two values are separate on purpose.</strong> {@code ocrValue} is what the
 * OCR read and is never modified. {@code correctedValue} is what the customer says it
 * should be, and is null until they change it. A field the customer did NOT correct has a
 * null {@code correctedValue} and the original stands.
 */
export interface OcrField {
  /** The field's name, e.g. {@code documentNumber}. */
  field: string;
  /** What the OCR read. Never modified. */
  ocrValue: string;
  /** What the customer corrected it to. Null when they did not correct it. */
  correctedValue: string | null;
  /** Whether this field is critical — a correction to a critical field raises the risk. */
  critical: boolean;
}

/**
 * The flow state.
 */
interface FlowStore {
  /** The steps, in order, as the server returned them. */
  steps: FlowStep[];
  /** The current step's index. */
  currentStepIndex: number;
  /** The answers the customer has given, keyed by step type. */
  answers: Record<string, Record<string, unknown>>;
  /** The OCR fields, with the corrections kept apart from the originals. */
  ocrFields: OcrField[];
  /** The session this flow belongs to. */
  sessionId: string | null;

  /** Replaces the step list. Called when the server's definition arrives. */
  setSteps: (steps: FlowStep[], sessionId?: string | null) => void;
  /** Moves to a step index, clamped to the list. */
  setCurrentStepIndex: (index: number) => void;
  /** Records the answer to a step. */
  setAnswer: (stepType: string, answer: Record<string, unknown>) => void;
  /** Records a correction to an OCR field. The original is never touched. */
  correctOcrField: (field: string, correctedValue: string) => void;
  /** Replaces the OCR fields wholesale, when the server sends them. */
  setOcrFields: (fields: OcrField[]) => void;
  /** Clears everything. */
  clear: () => void;
}

/** The initial state — no journey. */
const INITIAL_FLOW = {
  steps: [] as FlowStep[],
  currentStepIndex: 0,
  answers: {} as Record<string, Record<string, unknown>>,
  ocrFields: [] as OcrField[],
  sessionId: null as string | null,
};

export const useFlowStore = create<FlowStore>((set) => ({
  ...INITIAL_FLOW,

  setSteps: (steps, sessionId) =>
    set((state) => ({
      ...state,
      steps,
      sessionId: sessionId === undefined ? state.sessionId : sessionId,
      // The current index is clamped to the new list. A shorter step list — the server
      // sending a different journey on resume — must not leave the pointer past the end,
      // or the current step renders as undefined and the customer sees a blank screen.
      currentStepIndex: Math.min(state.currentStepIndex, Math.max(steps.length - 1, 0)),
    })),

  setCurrentStepIndex: (index) =>
    set((state) => ({
      ...state,
      currentStepIndex: Math.max(0, Math.min(index, Math.max(state.steps.length - 1, 0))),
    })),

  setAnswer: (stepType, answer) =>
    set((state) => ({
      ...state,
      answers: { ...state.answers, [stepType]: answer },
    })),

  correctOcrField: (field, correctedValue) =>
    set((state) => ({
      ...state,
      ocrFields: state.ocrFields.map((existing) =>
        existing.field === field ? { ...existing, correctedValue } : existing,
      ),
    })),

  setOcrFields: (fields) => set((state) => ({ ...state, ocrFields: fields })),

  clear: () => set({ ...INITIAL_FLOW }),
}));
