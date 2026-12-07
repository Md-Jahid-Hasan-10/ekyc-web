import { describe, expect, it } from 'vitest';
import {
  collectAnswers,
  isQuestionVisible,
  readQuestionnaire,
  type Answers,
  type Question,
} from './questionnaire';

/**
 * The questionnaire model's test.
 *
 * <p><strong>WHY THE MODEL IS TESTED SEPARATELY FROM THE STEP.</strong> The step's
 * tests prove that the questionnaire renders and submits. These tests prove that the
 * READING of the server's config is correct — that a question with an unknown type is
 * dropped, that a condition compares what it is supposed to compare. Those are
 * decisions made in this file, and a decision made in a helper is a decision with no
 * test unless the helper is tested.
 *
 * <p><strong>AND WHY THE MALFORMED INPUTS ARE TESTED.</strong> A config is data from
 * a database. Every field here is read as {@code unknown} and narrowed, and the
 * narrowing is the code that decides what the customer is shown. A narrowing mistake
 * does not crash — it shows the wrong thing — so it needs its own test.
 */

describe('readQuestionnaire', () => {
  it('reads the questions the server sent, in order', () => {
    const questionnaire = readQuestionnaire({
      questions: [
        { id: 'a', text: 'প্রশ্ন ক', type: 'TEXT', required: true },
        { id: 'b', text: 'প্রশ্ন খ', type: 'BOOLEAN', required: false },
      ],
    });

    expect(questionnaire.questions).toHaveLength(2);
    expect(questionnaire.questions[0]?.id).toBe('a');
    expect(questionnaire.questions[0]?.required).toBe(true);
    expect(questionnaire.questions[1]?.id).toBe('b');
  });

  it('reads the questionnaire id and version', () => {
    const questionnaire = readQuestionnaire({
      questions: [],
      questionnaireId: 'q-2026-01',
      version: 3,
    });

    expect(questionnaire.questionnaireId).toBe('q-2026-01');
    expect(questionnaire.version).toBe(3);
  });

  it('reads an empty questionnaire from a config with no questions', () => {
    // A tenant with no questionnaire configured is a valid configuration, not a broken
    // one, so this is an empty questionnaire and not an error.
    expect(readQuestionnaire(undefined).questions).toEqual([]);
    expect(readQuestionnaire({}).questions).toEqual([]);
    expect(readQuestionnaire({ questions: 'not an array' }).questions).toEqual([]);
  });

  it('drops a question with no id', () => {
    // The id is what the answer is submitted under. A question with no id cannot be
    // answered, and a required one would block the customer forever.
    const questionnaire = readQuestionnaire({
      questions: [{ text: 'প্রশ্ন', type: 'TEXT', required: true }],
    });

    expect(questionnaire.questions).toHaveLength(0);
  });

  it('drops a question whose type it does not implement', () => {
    const questionnaire = readQuestionnaire({
      questions: [
        { id: 'a', text: 'প্রশ্ন', type: 'HOLOGRAM' },
        { id: 'b', text: 'প্রশ্ন', type: 'text' },
      ],
    });

    // The unknown type is dropped. The lowercase spelling of a known type is kept.
    expect(questionnaire.questions).toHaveLength(1);
    expect(questionnaire.questions[0]?.id).toBe('b');
    expect(questionnaire.questions[0]?.type).toBe('TEXT');
  });

  it('drops an entry that is not an object', () => {
    const questionnaire = readQuestionnaire({
      questions: [null, 'nonsense', 42, { id: 'a', text: 'প্রশ্ন', type: 'TEXT' }],
    });

    expect(questionnaire.questions).toHaveLength(1);
    expect(questionnaire.questions[0]?.id).toBe('a');
  });

  it('falls back to the id when the question has no text', () => {
    const questionnaire = readQuestionnaire({
      questions: [{ id: 'occupation', type: 'TEXT' }],
    });

    expect(questionnaire.questions[0]?.text).toBe('occupation');
  });

  it('reads the options of a choice question', () => {
    const questionnaire = readQuestionnaire({
      questions: [
        {
          id: 'a',
          text: 'প্রশ্ন',
          type: 'SINGLE_CHOICE',
          options: [
            { value: 'YES', label: 'হ্যাঁ' },
            { value: 'NO' },
            { label: 'কোনো value নেই' },
            'nonsense',
          ],
        },
      ],
    });

    // The option with no label falls back to its value; the ones with no value and the
    // non-object are dropped.
    expect(questionnaire.questions[0]?.options).toEqual([
      { value: 'YES', label: 'হ্যাঁ' },
      { value: 'NO', label: 'NO' },
    ]);
  });

  it('drops a validation rule whose type it does not implement', () => {
    const questionnaire = readQuestionnaire({
      questions: [
        {
          id: 'a',
          text: 'প্রশ্ন',
          type: 'TEXT',
          validations: [
            { type: 'MIN_LENGTH', value: 3 },
            { type: 'MUST_BE_A_PALINDROME' },
            { value: 5 },
          ],
        },
      ],
    });

    expect(questionnaire.questions[0]?.validations).toHaveLength(1);
    expect(questionnaire.questions[0]?.validations[0]?.type).toBe('MIN_LENGTH');
  });

  it('drops a condition whose operator it does not implement', () => {
    const questionnaire = readQuestionnaire({
      questions: [
        {
          id: 'a',
          text: 'প্রশ্ন',
          type: 'TEXT',
          conditions: [
            { questionId: 'b', operator: 'EQUALS', value: 'x' },
            { questionId: 'b', operator: 'SOUNDS_LIKE' },
            { operator: 'EQUALS' },
          ],
        },
      ],
    });

    expect(questionnaire.questions[0]?.conditions).toHaveLength(1);
  });
});

describe('isQuestionVisible', () => {
  /**
   * A question with the given conditions.
   */
  function question(conditions: Question['conditions']): Question {
    return {
      id: 'a',
      text: 'প্রশ্ন',
      type: 'TEXT',
      required: false,
      options: [],
      conditions,
      validations: [],
    };
  }

  it('shows a question with no conditions', () => {
    // The conditions are the only thing that hides a question. A rule that hid a
    // question with no conditions would hide every question the bank forgot to
    // write a condition for.
    expect(isQuestionVisible(question([]), {})).toBe(true);
  });

  it('shows a question whose EQUALS condition matches', () => {
    const q = question([{ questionId: 'b', operator: 'EQUALS', value: 'x' }]);
    expect(isQuestionVisible(q, { b: 'x' })).toBe(true);
    expect(isQuestionVisible(q, { b: 'y' })).toBe(false);
  });

  it('shows a question whose EQUALS condition matches any of several values', () => {
    const q = question([{ questionId: 'b', operator: 'EQUALS', value: ['x', 'y'] }]);
    expect(isQuestionVisible(q, { b: 'y' })).toBe(true);
    expect(isQuestionVisible(q, { b: 'z' })).toBe(false);
  });

  it('hides a question whose NOT_EQUALS condition matches', () => {
    const q = question([{ questionId: 'b', operator: 'NOT_EQUALS', value: 'x' }]);
    expect(isQuestionVisible(q, { b: 'x' })).toBe(false);
    expect(isQuestionVisible(q, { b: 'y' })).toBe(true);
  });

  it('treats a multi-choice answer as "includes"', () => {
    // A multi-choice answer is a set, so "is 'SMOKER' among the things selected?" is
    // the question a conditional rule means. Comparing the whole set to one value
    // would be false for every multi-choice answer but a one-element set.
    const q = question([{ questionId: 'b', operator: 'EQUALS', value: 'SMOKER' }]);
    expect(isQuestionVisible(q, { b: ['SMOKER', 'ALCOHOL'] })).toBe(true);
    expect(isQuestionVisible(q, { b: ['ALCOHOL'] })).toBe(false);
  });

  it('compares a boolean answer against its string form', () => {
    const q = question([{ questionId: 'b', operator: 'EQUALS', value: 'true' }]);
    expect(isQuestionVisible(q, { b: true })).toBe(true);
    expect(isQuestionVisible(q, { b: false })).toBe(false);
  });

  it('treats an unanswered question as not matching an EQUALS', () => {
    const q = question([{ questionId: 'b', operator: 'EQUALS', value: 'x' }]);
    expect(isQuestionVisible(q, {})).toBe(false);
    expect(isQuestionVisible(q, { b: '' })).toBe(false);
    expect(isQuestionVisible(q, { b: [] })).toBe(false);
  });

  it('shows a question whose ANSWERED condition holds', () => {
    const q = question([{ questionId: 'b', operator: 'ANSWERED' }]);
    expect(isQuestionVisible(q, { b: 'x' })).toBe(true);
    expect(isQuestionVisible(q, { b: '' })).toBe(false);
    expect(isQuestionVisible(q, {})).toBe(false);
  });

  it('shows a question whose NOT_ANSWERED condition holds', () => {
    const q = question([{ questionId: 'b', operator: 'NOT_ANSWERED' }]);
    expect(isQuestionVisible(q, {})).toBe(true);
    expect(isQuestionVisible(q, { b: 'x' })).toBe(false);
  });

  it('shows a question only when EVERY condition holds', () => {
    // ANDing is the conservative reading: showing a question the server did not ask
    // for puts an answer in front of risk that they never expected, while hiding one
    // they did is a customer who is stuck.
    const q = question([
      { questionId: 'b', operator: 'EQUALS', value: 'x' },
      { questionId: 'c', operator: 'ANSWERED' },
    ]);

    expect(isQuestionVisible(q, { b: 'x', c: 'y' })).toBe(true);
    expect(isQuestionVisible(q, { b: 'x' })).toBe(false);
    expect(isQuestionVisible(q, { c: 'y' })).toBe(false);
  });
});

describe('collectAnswers', () => {
  const answers: Answers = {
    text: 'প্রকৌশলী',
    empty: '',
    list: ['a', 'b'],
    emptyList: [],
    bool: false,
  };

  /**
   * A question with the given id and no conditions.
   */
  function question(id: string): Question {
    return {
      id,
      text: 'প্রশ্ন',
      type: 'TEXT',
      required: false,
      options: [],
      conditions: [],
      validations: [],
    };
  }

  it('collects the answered questions, under their ids', () => {
    expect(
      collectAnswers([question('text'), question('bool')], answers),
    ).toEqual([
      { questionId: 'text', answer: 'প্রকৌশলী' },
      { questionId: 'bool', answer: false },
    ]);
  });

  it('skips an unanswered question', () => {
    expect(
      collectAnswers(
        [question('empty'), question('emptyList')],
        answers,
      ),
    ).toEqual([]);
  });

  it('skips a question the customer was not shown', () => {
    // A hidden question was not asked, so its answer is not part of the questionnaire.
    // A stale answer is worse than no answer.
    const hidden: Question = {
      ...question('text'),
      conditions: [{ questionId: 'other', operator: 'EQUALS', value: 'x' }],
    };

    expect(collectAnswers([hidden], answers)).toEqual([]);
  });
});
