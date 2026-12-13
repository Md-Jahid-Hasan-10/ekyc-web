import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { QuestionnaireStep } from './QuestionnaireStep';
import { useFlowStore } from '@/stores/flowStore';
import * as verifyApi from '@/api/verifyApi';
import type { StepSubmissionResponse } from '@/api/verifyApi';

/**
 * The questionnaire step's test.
 *
 * <p><strong>WHY THE QUESTIONS COME FROM THE STORE, NOT FROM THE COMPONENT.</strong> The
 * questions are the bank's, and they live in the pinned config version the server sent.
 * The test puts them in the flow store exactly as the server would, so the component
 * under test has no idea what the questions are — which is the property being tested. A
 * test that hardcoded the questions in the component would pass, and the bank would find
 * out in production.
 *
 * <p><strong>WHY THE API IS STUBBED AT THE MODULE BOUNDARY.</strong> What is under test
 * is the STEP — that it sends the answers under the ids the server gave, that it shows
 * a conditional question only when the rule holds, and that it refuses to submit a
 * required question that has not been answered. The server decides whether an answer is
 * acceptable; the client's job is to collect and send what it was told to.
 */

afterEach(() => {
  vi.restoreAllMocks();
  // THE ANSWERS ARE RESET TOO, AND THEY HAVE TO BE.
  //
  // The step PREFILLS its form from the store's answers, so an answer left behind by
  // one test is an answer already given in the next one — and the test that asks what
  // happens when a required question is unanswered would find it answered. The store is
  // a module-level singleton, so it carries its state between tests unless it is
  // cleared.
  useFlowStore.setState({ steps: [], answers: {} });
});

/** A passing step response. */
const PASSED: StepSubmissionResponse = {
  stepType: 'QUESTIONNAIRE',
  passed: true,
  nextStep: null,
  completedSteps: ['QUESTIONNAIRE'],
};

/** Renders the step inside the providers it needs. */
function renderStep() {
  return render(
    <I18nProvider initialLocale="bn">
      <QuestionnaireStep
        stepType="QUESTIONNAIRE"
        index={3}
        total={5}
        onPassed={vi.fn()}
        onBack={vi.fn()}
        onCancel={vi.fn()}
      />
    </I18nProvider>,
  );
}

/**
 * Puts the questionnaire into the flow store, as the server's step config.
 *
 * <p><strong>WHY {@code setState} AND NOT THE STORES' OWN ACTIONS.</strong> The stores'
 * actions notify their subscribers, and a subscriber update that lands after the render
 * is an update outside {@code act} — React warns about it, and the warning is noise that
 * hides a real one.
 */
function arrangeQuestionnaire(config: Record<string, unknown>): void {
  useFlowStore.setState({
    steps: [
      { type: 'PHONE_OTP', index: 0, completed: true },
      {
        type: 'QUESTIONNAIRE',
        index: 3,
        completed: false,
        config,
      },
    ],
  });
}

/** A text question. */
const TEXT_QUESTION = {
  id: 'occupation',
  text: 'আপনার পেশা কী?',
  type: 'TEXT',
  required: true,
};

/** A single-choice question. */
const SINGLE_QUESTION = {
  id: 'accountType',
  text: 'আপনার অ্যাকাউন্টের ধরন?',
  type: 'SINGLE_CHOICE',
  required: true,
  options: [
    { value: 'SAVINGS', label: 'সঞ্চয়' },
    { value: 'CURRENT', label: 'চলতি' },
  ],
};

describe('the questionnaire step', () => {
  it('shows the questions the server sent, in the server\'s order', () => {
    arrangeQuestionnaire({
      questions: [TEXT_QUESTION, SINGLE_QUESTION],
    });
    renderStep();

    expect(screen.getByText('আপনার পেশা কী?')).toBeInTheDocument();
    expect(screen.getByText('আপনার অ্যাকাউন্টের ধরন?')).toBeInTheDocument();

    const legends = screen.getAllByRole('group').map((group) => group.textContent ?? '');
    expect(legends[0]).toContain('আপনার পেশা কী?');
    expect(legends[1]).toContain('আপনার অ্যাকাউন্টের ধরন?');
  });

  it('PREFILLS the answers the customer gave before they walked away', () => {
    arrangeQuestionnaire({ questions: [TEXT_QUESTION, SINGLE_QUESTION] });

    // THE ANSWERS ARE ALREADY IN THE STORE, IN THE SERVER'S WIRE SHAPE.
    //
    // The resume path puts the server's saved answers there, and the server stores a
    // LIST of {questionId, answer} pairs — because that is what the step endpoint
    // records. The form holds a flat map, so the step has to unpack the list. If it did
    // not, every question would render empty and the customer would answer again what
    // they had already answered.
    useFlowStore.setState({
      answers: {
        QUESTIONNAIRE: {
          answers: [
            { questionId: 'occupation', answer: 'প্রকৌশলী' },
            { questionId: 'accountType', answer: 'SAVINGS' },
          ],
        },
      },
    });

    renderStep();

    // THE TEXT ANSWER IS IN THE FIELD.
    expect(screen.getByLabelText('আপনার পেশা কী?')).toHaveValue('প্রকৌশলী');

    // AND THE CHOSEN OPTION IS THE ONE THAT IS CHECKED.
    expect(screen.getByLabelText('সঞ্চয়')).toBeChecked();
  });

  it('shows no questions when the server sent none', () => {
    arrangeQuestionnaire({ questions: [] });
    renderStep();

    expect(screen.getByText('এই মুহূর্তে কোনো প্রশ্ন নেই। জমা দিয়ে এগিয়ে যান।')).toBeInTheDocument();
  });

  it('drops a question whose type the client does not implement', () => {
    arrangeQuestionnaire({
      questions: [
        TEXT_QUESTION,
        { id: 'weird', text: 'অজানা প্রশ্ন', type: 'HOLOGRAM' },
      ],
    });
    renderStep();

    expect(screen.getByText('আপনার পেশা কী?')).toBeInTheDocument();
    expect(screen.queryByText('অজানা প্রশ্ন')).not.toBeInTheDocument();
  });

  it('sends the answer under the question id the server gave', async () => {
    const user = userEvent.setup();
    const submitStep = vi
      .spyOn(verifyApi, 'submitStep')
      .mockResolvedValue(PASSED);
    arrangeQuestionnaire({
      questionnaireId: 'q-2026-01',
      version: 3,
      questions: [TEXT_QUESTION],
    });
    renderStep();

    await user.type(screen.getByLabelText('আপনার পেশা কী?'), 'প্রকৌশলী');
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('QUESTIONNAIRE', {
        result: {
          answers: [{ questionId: 'occupation', answer: 'প্রকৌশলী' }],
          questionnaireId: 'q-2026-01',
          version: 3,
        },
      });
    });
  });

  it('refuses to submit while a required question is unanswered', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeQuestionnaire({ questions: [TEXT_QUESTION] });
    renderStep();

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(screen.getByText('এই প্রশ্নের উত্তর দিন।')).toBeInTheDocument();
    });
    expect(submitStep).not.toHaveBeenCalled();
  });

  it('shows a single-choice question as radio buttons and sends the chosen value', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeQuestionnaire({ questions: [SINGLE_QUESTION] });
    renderStep();

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(2);

    await user.click(screen.getByLabelText('সঞ্চয়'));
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('QUESTIONNAIRE', {
        result: {
          answers: [{ questionId: 'accountType', answer: 'SAVINGS' }],
          questionnaireId: undefined,
          version: undefined,
        },
      });
    });
  });

  it('shows a multi-choice question as checkboxes and sends every selected value', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeQuestionnaire({
      questions: [
        {
          id: 'documents',
          text: 'কোন ডকুমেন্ট আছে?',
          type: 'MULTI_CHOICE',
          required: true,
          options: [
            { value: 'NID', label: 'জাতীয় পরিচয়পত্র' },
            { value: 'PASSPORT', label: 'পাসপোর্ট' },
          ],
        },
      ],
    });
    renderStep();

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);

    await user.click(screen.getByLabelText('জাতীয় পরিচয়পত্র'));
    await user.click(screen.getByLabelText('পাসপোর্ট'));
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('QUESTIONNAIRE', {
        result: {
          answers: [{ questionId: 'documents', answer: ['NID', 'PASSPORT'] }],
          questionnaireId: undefined,
          version: undefined,
        },
      });
    });
  });

  it('shows a boolean question as a yes and a no, and sends the boolean', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeQuestionnaire({
      questions: [
        {
          id: 'isStudent',
          text: 'আপনি কি শিক্ষার্থী?',
          type: 'BOOLEAN',
          required: true,
        },
      ],
    });
    renderStep();

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(2);

    await user.click(screen.getByLabelText('হ্যাঁ'));
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('QUESTIONNAIRE', {
        result: {
          answers: [{ questionId: 'isStudent', answer: true }],
          questionnaireId: undefined,
          version: undefined,
        },
      });
    });
  });

  it('accepts "No" as an answer to a required boolean', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeQuestionnaire({
      questions: [
        {
          id: 'isStudent',
          text: 'আপনি কি শিক্ষার্থী?',
          type: 'BOOLEAN',
          required: true,
        },
      ],
    });
    renderStep();

    // "No" is a real answer. react-hook-form's stock `required` rule asks whether the
    // value is truthy, and `false` is not — so the stock rule reports a required
    // boolean answered "No" as unanswered, and the customer can never get past it.
    await user.click(screen.getByLabelText('না'));
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('QUESTIONNAIRE', {
        result: {
          answers: [{ questionId: 'isStudent', answer: false }],
          questionnaireId: undefined,
          version: undefined,
        },
      });
    });
    expect(screen.queryByText('এই প্রশ্নের উত্তর দিন।')).not.toBeInTheDocument();
  });

  it('shows a date question as a date field', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeQuestionnaire({
      questions: [
        {
          id: 'dob',
          text: 'আপনার জন্ম তারিখ?',
          type: 'DATE',
          required: true,
        },
      ],
    });
    renderStep();

    const field = screen.getByLabelText('আপনার জন্ম তারিখ?');
    expect(field).toHaveAttribute('type', 'date');

    await user.type(field, '1990-01-15');
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('QUESTIONNAIRE', {
        result: {
          answers: [{ questionId: 'dob', answer: '1990-01-15' }],
          questionnaireId: undefined,
          version: undefined,
        },
      });
    });
  });

  it('translates the well-known choice values but keeps the bank\'s own wording', () => {
    arrangeQuestionnaire({
      questions: [
        {
          id: 'smoker',
          text: 'আপনি কি ধূমপান করেন?',
          type: 'SINGLE_CHOICE',
          required: false,
          options: [
            { value: 'YES', label: 'Yes' },
            { value: 'NO', label: 'No' },
            { value: 'OTHER', label: 'Other' },
            { value: 'OCCASIONALLY', label: 'মাঝে মাঝে' },
          ],
        },
      ],
    });
    renderStep();

    expect(screen.getByLabelText('হ্যাঁ')).toBeInTheDocument();
    expect(screen.getByLabelText('না')).toBeInTheDocument();
    expect(screen.getByLabelText('অন্যান্য')).toBeInTheDocument();
    // The bank's own wording is kept — the server is the only one that knows it.
    expect(screen.getByLabelText('মাঝে মাঝে')).toBeInTheDocument();
  });

  it('hides a conditional question until the answer it depends on matches', async () => {
    const user = userEvent.setup();
    arrangeQuestionnaire({
      questions: [
        {
          id: 'hasJob',
          text: 'আপনার কি চাকরি আছে?',
          type: 'BOOLEAN',
          required: true,
        },
        {
          id: 'employer',
          text: 'কোথায় চাকরি করেন?',
          type: 'TEXT',
          required: false,
          conditions: [
            { questionId: 'hasJob', operator: 'EQUALS', value: 'true' },
          ],
        },
      ],
    });
    renderStep();

    expect(screen.queryByText('কোথায় চাকরি করেন?')).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('হ্যাঁ'));

    await waitFor(() => {
      expect(screen.getByText('কোথায় চাকরি করেন?')).toBeInTheDocument();
    });
  });

  it('hides the conditional question again when the answer stops matching', async () => {
    const user = userEvent.setup();
    arrangeQuestionnaire({
      questions: [
        {
          id: 'hasJob',
          text: 'আপনার কি চাকরি আছে?',
          type: 'BOOLEAN',
          required: true,
        },
        {
          id: 'employer',
          text: 'কোথায় চাকরি করেন?',
          type: 'TEXT',
          required: false,
          conditions: [
            { questionId: 'hasJob', operator: 'EQUALS', value: 'true' },
          ],
        },
      ],
    });
    renderStep();

    await user.click(screen.getByLabelText('হ্যাঁ'));
    await waitFor(() => {
      expect(screen.getByText('কোথায় চাকরি করেন?')).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText('না'));

    await waitFor(() => {
      expect(screen.queryByText('কোথায় চাকরি করেন?')).not.toBeInTheDocument();
    });
  });

  it('does not submit an answer to a question that has been hidden', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeQuestionnaire({
      questions: [
        {
          id: 'hasJob',
          text: 'আপনার কি চাকরি আছে?',
          type: 'BOOLEAN',
          required: true,
        },
        {
          id: 'employer',
          text: 'কোথায় চাকরি করেন?',
          type: 'TEXT',
          required: false,
          conditions: [
            { questionId: 'hasJob', operator: 'EQUALS', value: 'true' },
          ],
        },
      ],
    });
    renderStep();

    await user.click(screen.getByLabelText('হ্যাঁ'));
    await waitFor(() => {
      expect(screen.getByText('কোথায় চাকরি করেন?')).toBeInTheDocument();
    });
    await user.type(screen.getByLabelText('কোথায় চাকরি করেন?'), 'ঢাকা');

    // The customer changes their mind — the question goes away.
    await user.click(screen.getByLabelText('না'));
    await waitFor(() => {
      expect(screen.queryByText('কোথায় চাকরি করেন?')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('QUESTIONNAIRE', {
        result: {
          answers: [{ questionId: 'hasJob', answer: false }],
          questionnaireId: undefined,
          version: undefined,
        },
      });
    });
  });

  it('clears the error of a question that has just been hidden', async () => {
    const user = userEvent.setup();
    arrangeQuestionnaire({
      questions: [
        {
          id: 'hasJob',
          text: 'আপনার কি চাকরি আছে?',
          type: 'BOOLEAN',
          required: true,
        },
        {
          id: 'employer',
          text: 'কোথায় চাকরি করেন?',
          type: 'TEXT',
          required: true,
          conditions: [
            { questionId: 'hasJob', operator: 'EQUALS', value: 'true' },
          ],
        },
      ],
    });
    renderStep();

    await user.click(screen.getByLabelText('হ্যাঁ'));
    await waitFor(() => {
      expect(screen.getByText('কোথায় চাকরি করেন?')).toBeInTheDocument();
    });

    // The employer question is required and unanswered, so submitting raises an error
    // on it.
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));
    await waitFor(() => {
      expect(screen.getByText('এই প্রশ্নের উত্তর দিন।')).toBeInTheDocument();
    });

    // The customer hides the question. Its error must go with it, or the customer is
    // blocked by a message about a question they can no longer see.
    await user.click(screen.getByLabelText('না'));

    await waitFor(() => {
      expect(screen.queryByText('এই প্রশ্নের উত্তর দিন।')).not.toBeInTheDocument();
    });
  });

  it('shows the server\'s own validation message when it sent one', async () => {
    const user = userEvent.setup();
    arrangeQuestionnaire({
      questions: [
        {
          id: 'occupation',
          text: 'আপনার পেশা কী?',
          type: 'TEXT',
          required: true,
          validations: [
            { type: 'MIN_LENGTH', value: 3, message: 'কমপক্ষে তিন অক্ষর লিখুন।' },
          ],
        },
      ],
    });
    renderStep();

    await user.type(screen.getByLabelText('আপনার পেশা কী?'), 'ক');
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(screen.getByText('কমপক্ষে তিন অক্ষর লিখুন।')).toBeInTheDocument();
    });
  });

  it('falls back to the client\'s message when the server sent no message', async () => {
    const user = userEvent.setup();
    arrangeQuestionnaire({
      questions: [
        {
          id: 'occupation',
          text: 'আপনার পেশা কী?',
          type: 'TEXT',
          required: true,
          validations: [{ type: 'MIN_LENGTH', value: 3 }],
        },
      ],
    });
    renderStep();

    await user.type(screen.getByLabelText('আপনার পেশা কী?'), 'ক');
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(screen.getByText('কমপক্ষে ৩ অক্ষর লিখুন।')).toBeInTheDocument();
    });
  });

  it('shows a question\'s help text', () => {
    arrangeQuestionnaire({
      questions: [{ ...TEXT_QUESTION, helpText: 'যেমন: শিক্ষক, ডাক্তার' }],
    });
    renderStep();

    expect(screen.getByText('যেমন: শিক্ষক, ডাক্তার')).toBeInTheDocument();
  });

  it('moves on when the server accepts the answers', async () => {
    const user = userEvent.setup();
    const onPassed = vi.fn();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeQuestionnaire({ questions: [TEXT_QUESTION] });

    render(
      <I18nProvider initialLocale="bn">
        <QuestionnaireStep
          stepType="QUESTIONNAIRE"
          index={3}
          total={5}
          onPassed={onPassed}
        />
      </I18nProvider>,
    );

    await user.type(screen.getByLabelText('আপনার পেশা কী?'), 'প্রকৌশলী');
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(onPassed).toHaveBeenCalled();
    });
  });

  it('does not move on when the server rejects the answers', async () => {
    const user = userEvent.setup();
    const onPassed = vi.fn();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      passed: false,
    });
    arrangeQuestionnaire({ questions: [TEXT_QUESTION] });

    render(
      <I18nProvider initialLocale="bn">
        <QuestionnaireStep
          stepType="QUESTIONNAIRE"
          index={3}
          total={5}
          onPassed={onPassed}
        />
      </I18nProvider>,
    );

    await user.type(screen.getByLabelText('আপনার পেশা কী?'), 'প্রকৌশলী');
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(onPassed).not.toHaveBeenCalled();
    });
  });
});
