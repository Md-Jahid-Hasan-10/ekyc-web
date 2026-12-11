import { create } from 'zustand';
import type { ReviewField } from '@/features/flow/fieldReview';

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
/**
 * The fields the OCR read, with the corrections kept apart from the originals.
 *
 * <p><strong>WHY THE REVIEW READS THIS SHAPE RATHER THAN ITS OWN.</strong> The store
 * holds the reading and the correction, and it is the flow's state. A second type with
 * the same fields would be a second thing to keep in step, and the two would drift —
 * and the drift would show up as a field the customer cannot correct.
 */
export type OcrField = ReviewField & {
  /** What the customer corrected it to. Null when they did not correct it. */
  correctedValue: string | null;
};

/**
 * The flow state.
 */
interface FlowStore {
  /** The steps, in order, as the server returned them. */
  steps: FlowStep[];
  /**
   * The step the customer is LOOKING AT.
   *
   * <p><strong>WHY THIS IS NOT CALLED "THE CURRENT STEP".</strong> There were two things
   * called the current step's index — this one and {@code serverNextIndex} — and they
   * disagreed, which is exactly the drift this repo's comments rail against. The
   * customer's phone page and the server's idea of where they are are two different
   * facts: a customer who pressed Back is looking at a step the server considers
   * finished. So the pointer that says "what is on screen" is {@code viewingIndex},
   * and the pointer that says "where the server thinks the customer is" is
   * {@code serverNextIndex}.
   */
  viewingIndex: number;
  /**
   * The index of the step the SERVER says comes next.
   *
   * <p>Null when the server has not answered yet. This is the value the pointer is
   * compared against to decide whether the server has actually moved the customer
   * somewhere — a refresh that returns the SAME next step must not throw the customer
   * forward, because they may have deliberately pressed Back.
   */
  serverNextIndex: number | null;
  /** The answers the customer has given, keyed by step type. */
  answers: Record<string, Record<string, unknown>>;
  /** The OCR fields, with the corrections kept apart from the originals. */
  ocrFields: OcrField[];
  /**
   * Whether the document has been sent to the server.
   *
   * <p><strong>WHY THIS IS A FLAG AND NOT DERIVED FROM THE FIELDS.</strong> The server
   * may read NO fields from a document — a blurry photo, a document it could not
   * parse. "The document has been sent and there was nothing to read" and "the document
   * has not been sent yet" are different facts, and both of them have zero fields. A
   * customer whose document read as nothing must be told so and offered another
   * attempt; a customer who has not sent anything yet must not be told the platform
   * could not read a document it has never seen. So the flag is what tells the two
   * apart.
   */
  documentSubmitted: boolean;
  /** The session this flow belongs to. */
  sessionId: string | null;

  /** Replaces the step list. Called when the server's definition arrives. */
  setSteps: (steps: FlowStep[], sessionId?: string | null) => void;
  /**
   * Moves the pointer to a step index, clamped to the list.
   *
   * <p>This is the ONLY writer the customer's own navigation uses. The server's writer
   * is {@code setServerNextIndex}, which only moves the pointer when the server's next
   * step actually changed.
   */
  setViewingIndex: (index: number) => void;
  /**
   * Records where the server says the customer is.
   *
   * <p><strong>WHY THIS DOES NOT MOVE THE POINTER BY ITSELF.</strong> The server's next
   * step changes when a step completes. It does NOT change when the customer reads the
   * screen, and a refresh that returns the same next step must leave the customer where
   * they are — otherwise a customer who pressed Back would be thrown forward again by
   * the next refresh, which is the same defect as the one being fixed, in a new place.
   * So the two writers are separate, and only the response path moves the pointer
   * unconditionally.
   */
  setServerNextIndex: (index: number | null) => void;
  /** Records the answer to a step. */
  setAnswer: (stepType: string, answer: Record<string, unknown>) => void;
  /** Records a correction to an OCR field. The original is never touched. */
  correctOcrField: (field: string, correctedValue: string) => void;
  /** Replaces the OCR fields wholesale, when the server sends them. */
  setOcrFields: (fields: OcrField[]) => void;
  /** Records that the document has been sent to the server. */
  markDocumentSubmitted: () => void;
  /**
   * Throws the document away, so the customer can take it again.
   *
   * <p>The fields go with it. They were read from the photo the customer has just
   * rejected, and a field left over from a discarded photo is a field the customer
   * would be shown and asked to correct — a correction of a document that is no longer
   * the one in front of them.
   */
  discardDocument: () => void;
  /** Clears everything. */
  clear: () => void;
}

/** The initial state — no journey. */
const INITIAL_FLOW = {
  steps: [] as FlowStep[],
  viewingIndex: 0,
  serverNextIndex: null as number | null,
  answers: {} as Record<string, Record<string, unknown>>,
  ocrFields: [] as OcrField[],
  documentSubmitted: false,
  sessionId: null as string | null,
};

export const useFlowStore = create<FlowStore>((set) => ({
  ...INITIAL_FLOW,

  setSteps: (steps, sessionId) =>
    set((state) => ({
      ...state,
      steps,
      sessionId: sessionId === undefined ? state.sessionId : sessionId,
      // The pointer is clamped to the new list. A shorter step list — the server
      // sending a different journey on resume — must not leave the pointer past the end,
      // or the current step renders as undefined and the customer sees a blank screen.
      viewingIndex: Math.min(state.viewingIndex, Math.max(steps.length - 1, 0)),
    })),

  setViewingIndex: (index) =>
    set((state) => ({
      ...state,
      viewingIndex: Math.max(0, Math.min(index, Math.max(state.steps.length - 1, 0))),
    })),

  setServerNextIndex: (index) => set((state) => ({ ...state, serverNextIndex: index })),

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

  markDocumentSubmitted: () => set((state) => ({ ...state, documentSubmitted: true })),

  discardDocument: () =>
    set((state) => ({ ...state, ocrFields: [], documentSubmitted: false })),

  clear: () => set({ ...INITIAL_FLOW }),
}));
