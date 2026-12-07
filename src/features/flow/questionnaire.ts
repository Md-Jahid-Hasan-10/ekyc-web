/**
 * The server-driven questionnaire model.
 *
 * <p><strong>WHY THE QUESTIONS ARE A MODEL AND NOT A HARD-CODED LIST.</strong> The
 * questionnaire belongs to the bank, not to this app. PRD §10 says the questions are
 * per-tenant, referenced by the pinned config version, and that a customer resuming
 * three days later gets the questionnaire they started with. A hardcoded list in the
 * client would be a second, stale definition of the bank's questionnaire — and it
 * would be the definition that the customer sees, because the client is what renders.
 *
 * <p>So everything in this file is a READING of what the server sent. The client
 * decides how to render a question; it never decides what the questions are.
 *
 * <p><strong>THE ANSWER TYPES.</strong> PRD §10 leaves the exact answer types as an
 * open question ("to be defined in UX/technical design"), and MASTER.md task 8.20
 * names the V1 set: text, single choice, multi choice, boolean, date. This module
 * implements exactly that set and nothing more — a sixth type would be a guess, and
 * a guess in a contract is a guess the bank would have to work around.
 *
 * <p><strong>THE READING IS DEFENSIVE, DELIBERATELY.</strong> A config is data from
 * a database, not a type-checked object. Every field is read as `unknown` and
 * narrowed, so a malformed question is dropped rather than crashing the journey at
 * the moment a customer is halfway through it. A question that cannot be understood
 * is not shown; it is not shown badly.
 */

/**
 * The answer types the V1 questionnaire supports.
 *
 * <p>These are the wire values. They are the server's, not the client's — the server
 * sends {@code SINGLE_CHOICE}, and the client renders a radio group.
 */
export type AnswerType =
  | 'TEXT'
  | 'SINGLE_CHOICE'
  | 'MULTI_CHOICE'
  | 'BOOLEAN'
  | 'DATE';

/**
 * One answer option for a choice question.
 */
export interface QuestionOption {
  /** The value submitted for this option. */
  value: string;
  /** The label to show. The bank's own wording, unless it is a well-known value. */
  label: string;
}

/**
 * A condition that decides whether a question is shown.
 *
 * <p><strong>THE RULE IS EVALUATED CLIENT-SIDE, BUT THE RULE COMES FROM THE
 * SERVER.</strong> MASTER.md task 8.20 is explicit: "conditional rules are evaluated
 * client-side for display (a question shown only when another answer matches) — the
 * rule definitions come from the server". The client evaluates; it does not author.
 *
 * <p>The condition is a single comparison against one other question's answer. That is
 * deliberately narrow. A richer rule language would need its own evaluator, and an
 * evaluator written for a rule language nobody has specified is where a subtle
 * disagreement with the server's own evaluation would come from — and a question
 * shown or hidden differently on the two sides is a customer who sees a question the
 * server never asked, or misses one it did.
 */
export interface Condition {
  /** The question whose answer is examined. */
  questionId: string;
  /**
   * How the other answer is compared.
   *
   * <ul>
   *   <li>{@code EQUALS} — the other answer equals the value(s). For a multi-choice
   *       question, this means "the other question's answer INCLUDES the value".</li>
   *   <li>{@code NOT_EQUALS} — the negation of {@code EQUALS}.</li>
   *   <li>{@code ANSWERED} — the other question has any answer at all.</li>
   *   <li>{@code NOT_ANSWERED} — the other question has no answer.</li>
   * </ul>
   */
  operator: 'EQUALS' | 'NOT_EQUALS' | 'ANSWERED' | 'NOT_ANSWERED';
  /** The value(s) to compare against. Ignored by {@code ANSWERED}. */
  value?: string | string[];
}

/**
 * A validation rule on a question's answer.
 */
export interface ValidationRule {
  /** The rule's kind. */
  type: 'REQUIRED' | 'MIN_LENGTH' | 'MAX_LENGTH' | 'PATTERN' | 'MIN' | 'MAX';
  /** The bound, for the rules that have one. */
  value?: string | number;
  /** The message to show, as the server wrote it. */
  message?: string;
}

/**
 * One question, as the server described it.
 */
export interface Question {
  /** The question's id. The answer is submitted under it. */
  id: string;
  /** The question's text, in the bank's own wording. */
  text: string;
  /** The answer type. */
  type: AnswerType;
  /** Whether the customer must answer it. */
  required: boolean;
  /** The options, for a choice question. */
  options: QuestionOption[];
  /** The conditions that decide whether the question is shown. */
  conditions: Condition[];
  /** The validation rules on the answer. */
  validations: ValidationRule[];
  /** A hint to show under the question. */
  helpText?: string;
  /** Whether the question accepts a free-text answer alongside a choice. */
  allowOther?: boolean;
}

/**
 * The questionnaire, as the server described it.
 */
export interface Questionnaire {
  /** The questions, in the order the server gave them. */
  questions: Question[];
  /** The questionnaire's id, for the log and for the submission. */
  questionnaireId?: string;
  /** The questionnaire's version. */
  version?: number;
}

/**
 * An answer, as the client collects it.
 *
 * <p><strong>WHY THE VALUE IS A UNION AND NOT A STRING.</strong> A multi-choice
 * answer is a SET, and a boolean is a boolean. Flattening them to strings would
 * mean encoding a set into a string and decoding it again on the way out, and the
 * decoding is where "was that a comma or part of a label?" bugs live.
 */
export type AnswerValue = string | string[] | boolean | null;

/**
 * The answers, keyed by question id.
 */
export type Answers = Record<string, AnswerValue>;

/**
 * Reads a questionnaire out of a step's config.
 *
 * <p><strong>WHY A CONFIG WITHOUT QUESTIONS IS AN EMPTY QUESTIONNAIRE AND NOT AN
 * ERROR.</strong> PRD §5.2 makes the QUESTIONNAIRE step optional, and the contract
 * says a tenant with no questionnaire configured has a null reference — which is a
 * valid configuration, not a broken one. So a config with no questions renders an
 * empty questionnaire, and the customer submits nothing.
 *
 * @param config the step's config, as the server sent it
 * @returns the questionnaire
 */
export function readQuestionnaire(config: Record<string, unknown> | undefined): Questionnaire {
  const raw = config?.['questions'];
  if (!Array.isArray(raw)) {
    return { questions: [] };
  }

  const questions: Question[] = [];
  for (const entry of raw) {
    const question = readQuestion(entry);
    if (question !== null) {
      questions.push(question);
    }
  }

  const questionnaireId = config?.['questionnaireId'];
  const version = config?.['version'];

  return {
    questions,
    questionnaireId: typeof questionnaireId === 'string' ? questionnaireId : undefined,
    version: typeof version === 'number' ? version : undefined,
  };
}

/**
 * Reads one question, or returns null if it cannot be understood.
 *
 * <p><strong>WHY A QUESTION WITH NO ID IS DROPPED.</strong> The id is what the
 * answer is submitted under. A question with no id has no answer, so it cannot be
 * answered and cannot be validated — and a required question that cannot be
 * answered would block the customer forever.
 */
function readQuestion(entry: unknown): Question | null {
  if (typeof entry !== 'object' || entry === null) {
    return null;
  }
  const record = entry as Record<string, unknown>;

  const id = record['id'];
  const text = record['text'];
  if (typeof id !== 'string' || id.length === 0) {
    return null;
  }

  const type = readAnswerType(record['type']);
  if (type === null) {
    return null;
  }

  return {
    id,
    text: typeof text === 'string' ? text : id,
    type,
    required: record['required'] === true,
    options: readOptions(record['options']),
    conditions: readConditions(record['conditions']),
    validations: readValidations(record['validations'] ?? record['validation']),
    helpText: typeof record['helpText'] === 'string' ? record['helpText'] : undefined,
    allowOther: record['allowOther'] === true,
  };
}

/**
 * Reads the answer type, or returns null if it is not one of the V1 types.
 *
 * <p><strong>WHY AN UNKNOWN TYPE DROPS THE QUESTION.</strong> The alternative is to
 * render it as a text field — which is what a lenient client does, and what produces
 * an answer the server cannot read. The server sent a type this client does not
 * implement; the honest response is to not show it, so the customer is not asked a
 * question that cannot be answered in a form the server understands.
 */
function readAnswerType(raw: unknown): AnswerType | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const upper = raw.toUpperCase();
  switch (upper) {
    case 'TEXT':
      return 'TEXT';
    case 'SINGLE_CHOICE':
      return 'SINGLE_CHOICE';
    case 'MULTI_CHOICE':
      return 'MULTI_CHOICE';
    case 'BOOLEAN':
      return 'BOOLEAN';
    case 'DATE':
      return 'DATE';
    default:
      return null;
  }
}

/**
 * Reads the options of a choice question.
 */
function readOptions(raw: unknown): QuestionOption[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const options: QuestionOption[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const option = entry as Record<string, unknown>;
    const value = option['value'];
    if (typeof value !== 'string') {
      continue;
    }
    options.push({
      value,
      label: typeof option['label'] === 'string' ? option['label'] : value,
    });
  }
  return options;
}

/**
 * Reads the display conditions of a question.
 */
function readConditions(raw: unknown): Condition[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const conditions: Condition[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const condition = entry as Record<string, unknown>;
    const questionId = condition['questionId'];
    const operator = condition['operator'];
    if (typeof questionId !== 'string' || typeof operator !== 'string') {
      continue;
    }
    switch (operator.toUpperCase()) {
      case 'EQUALS':
      case 'NOT_EQUALS':
      case 'ANSWERED':
      case 'NOT_ANSWERED':
        break;
      default:
        continue;
    }
    const value = condition['value'];
    conditions.push({
      questionId,
      operator: operator.toUpperCase() as Condition['operator'],
      value:
        typeof value === 'string' || Array.isArray(value)
          ? (value as string | string[])
          : undefined,
    });
  }
  return conditions;
}

/**
 * Reads the validation rules of a question.
 */
function readValidations(raw: unknown): ValidationRule[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const rules: ValidationRule[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const rule = entry as Record<string, unknown>;
    const type = rule['type'];
    if (typeof type !== 'string') {
      continue;
    }
    switch (type.toUpperCase()) {
      case 'REQUIRED':
      case 'MIN_LENGTH':
      case 'MAX_LENGTH':
      case 'PATTERN':
      case 'MIN':
      case 'MAX':
        break;
      default:
        continue;
    }
    const value = rule['value'];
    rules.push({
      type: type.toUpperCase() as ValidationRule['type'],
      value:
        typeof value === 'string' || typeof value === 'number'
          ? (value as string | number)
          : undefined,
      message: typeof rule['message'] === 'string' ? rule['message'] : undefined,
    });
  }
  return rules;
}

/**
 * Whether a question should be shown, given the answers so far.
 *
 * <p><strong>WHY A QUESTION WITH NO CONDITIONS IS ALWAYS SHOWN.</strong> The
 * conditions are the only thing that hides a question, so a question with none is
 * unconditional. A rule that hid a question with no conditions would hide every
 * question the bank forgot to write a condition for.
 *
 * <p><strong>AND WHY THE CONDITIONS ARE ANDED.</strong> A question with two
 * conditions is shown when BOTH hold. That is the conservative reading: showing a
 * question the server did not ask for puts an answer in front of risk and screening
 * that they never expected, while hiding one they did is a question that goes
 * unanswered and a customer who is stuck.
 *
 * @param question the question
 * @param answers the answers so far
 * @returns whether to show the question
 */
export function isQuestionVisible(question: Question, answers: Answers): boolean {
  return question.conditions.every((condition) => evaluateCondition(condition, answers));
}

/**
 * Evaluates one condition against the answers so far.
 */
function evaluateCondition(condition: Condition, answers: Answers): boolean {
  const answer = answers[condition.questionId];
  const answered = answer !== undefined && answer !== null && answer !== '' &&
    !(Array.isArray(answer) && answer.length === 0);

  if (condition.operator === 'ANSWERED') {
    return answered;
  }
  if (condition.operator === 'NOT_ANSWERED') {
    return !answered;
  }

  const expected = condition.value === undefined
    ? []
    : Array.isArray(condition.value)
      ? condition.value
      : [condition.value];

  const matches = expected.some((value) => answerMatches(answer, value));

  return condition.operator === 'EQUALS' ? matches : !matches;
}

/**
 * Whether an answer matches a comparison value.
 *
 * <p><strong>WHY A MULTI-CHOICE ANSWER IS "INCLUDES" RATHER THAN "EQUALS".</strong> A
 * multi-choice question's answer is a set. "Is 'SMOKER' among the things selected?"
 * is the question a conditional rule means. Comparing the whole set to a single
 * value would be false for every multi-choice answer except a one-element set, and
 * the question would never be shown.
 */
function answerMatches(answer: AnswerValue | undefined, value: string): boolean {
  if (answer === undefined || answer === null) {
    return false;
  }
  if (Array.isArray(answer)) {
    return answer.includes(value);
  }
  if (typeof answer === 'boolean') {
    return String(answer) === value;
  }
  return answer === value;
}

/**
 * The answers to submit: only the questions that are visible and answered.
 *
 * <p><strong>WHY HIDDEN QUESTIONS ARE NOT SUBMITTED.</strong> A hidden question was
 * not asked, so its answer is not part of the questionnaire. Submitting it — with
 * the value it happened to have before it was hidden — sends an answer to a
 * question the customer was never shown, and a stale answer is worse than no
 * answer.
 *
 * @param questions the questions
 * @param answers the answers
 * @returns the answers to submit
 */
export function collectAnswers(
  questions: Question[],
  answers: Answers,
): Array<{ questionId: string; answer: AnswerValue }> {
  const collected: Array<{ questionId: string; answer: AnswerValue }> = [];
  for (const question of questions) {
    if (!isQuestionVisible(question, answers)) {
      continue;
    }
    const answer = answers[question.id];
    if (answer === undefined || answer === null || answer === '') {
      continue;
    }
    if (Array.isArray(answer) && answer.length === 0) {
      continue;
    }
    collected.push({ questionId: question.id, answer });
  }
  return collected;
}
