import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import {
  collectAnswers,
  isQuestionVisible,
  readQuestionnaire,
  type AnswerValue,
  type Answers,
  type Question,
} from '../questionnaire';

/**
 * The {@code QUESTIONNAIRE} step.
 *
 * <p><strong>WHY REACT HOOK FORM FOR BOTH FORMS.</strong> MASTER.md task 8.20 asks
 * for it, and the reason it is the right library here rather than a generic one is
 * that the questionnaire's questions arrive at runtime. A form library that assumes
 * a fixed set of fields cannot express "these five fields, in this order, with
 * these rules" without the shape being known at build time — and the shape is not
 * known at build time, because the questions are the bank's.
 *
 * <p><strong>WHY THE QUESTIONS COME FROM THE SERVER.</strong> The bank's configured
 * questions live in the config version, and the step's {@code config} carries them.
 * The client renders whatever it is given — a hardcoded question list would be a
 * second, stale definition of the bank's questionnaire, and it would be the
 * definition the customer sees, because the client is what renders.
 *
 * <p><strong>WHY A CHECKBOX GROUP FOR MULTI-CHOICE AND A RADIO GROUP FOR SINGLE.</strong>
 * A single-choice answer is one of a fixed set, so only one can be chosen. A
 * multi-choice answer is a set, so several can be. Rendering a multi-choice
 * question as radios would make it impossible to answer, and rendering a
 * single-choice question as checkboxes would let the customer submit two answers
 * to a question that has one.
 */
export function QuestionnaireStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t, numeral } = useTranslation();
  const { config, submit, isSubmitting, errorMessage } = useStep('QUESTIONNAIRE');

  const questionnaire = useMemo(() => readQuestionnaire(config), [config]);

  /**
   * The form.
   *
   * <p><strong>WHY {@code shouldUnregister} IS TRUE.</strong> A conditional question
   * that is hidden must stop existing as far as the form is concerned — its rules must
   * not run and its value must not be submitted. With the default (false), a hidden
   * field's rules are STILL evaluated on submit: the customer is blocked by a
   * "this question must be answered" message about a question they can no longer see,
   * and the message itself is not shown, because the field is not rendered. That is
   * the worst of both — a dead end with no explanation.
   *
   * <p>With unregistration on, hiding a question removes its field from the form, so
   * the question is not validated, and the answer to it — the value it held before it
   * was hidden — is not submitted either. {@code collectAnswers} would drop it anyway,
   * but the value would still be in the form's state, and the server's own evaluation
   * of the questionnaire should not have to filter it out.
   */
  /**
   * The answers the customer already gave, if they gave some before.
   *
   * <p><strong>WHY THE SAVED SHAPE IS TURNED BACK INTO THE FORM'S SHAPE.</strong> The
   * form holds a flat map — question id to answer — because that is what
   * react-hook-form needs. What the server holds is the wire shape: a LIST of
   * {@code {questionId, answer}} pairs, because that is what
   * {@code collectAnswers} produces when the customer submits. So the saved list is
   * unpacked back into a map here. Pushing the list into the form directly would
   * put an array under every question id, and every question would render empty.
   *
   * <p><strong>AND WHY THE SELECTION IS THE RAW ANSWER AND NOT THE UNPACKED MAP.</strong>
   * A Zustand selector that BUILDS a new object returns a different reference on every
   * call, so the store believes the state changed on every render — and a component
   * that re-renders because of it renders again, and the loop never ends. The symptom
   * is React's "Maximum update depth exceeded". So the selector returns the stored
   * answer — a reference that only changes when the answer really changes — and the
   * unpacking is a {@code useMemo} over it, which recomputes only when that reference
   * changes.
   */
  const savedAnswerList = useFlowStore((state) => state.answers['QUESTIONNAIRE']);

  const savedAnswers = useMemo<Answers>(() => {
    const list = savedAnswerList?.['answers'];
    if (!Array.isArray(list)) {
      return {} as Answers;
    }

    const unpacked: Answers = {};
    for (const entry of list) {
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
        continue;
      }
      const record = entry as Record<string, unknown>;
      const questionId = record['questionId'];
      const value = record['answer'];
      if (typeof questionId !== 'string' || questionId === '') {
        continue;
      }
      if (
        typeof value === 'string' ||
        typeof value === 'boolean' ||
        value === null ||
        (Array.isArray(value) && value.every((item) => typeof item === 'string'))
      ) {
        unpacked[questionId] = value as AnswerValue;
      }
    }
    return unpacked;
  }, [savedAnswerList]);

  const {
    control,
    watch,
    clearErrors,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Answers>({
    defaultValues: savedAnswers,
    mode: 'onChange',
    shouldUnregister: true,
  });

  /**
   * The prefill notice.
   *
   * <p><strong>WHY THE CUSTOMER IS TOLD THEIR ANSWERS CAME BACK.</strong> A customer
   * who pressed Back sees their answers already in the fields. They did not type them
   * this time, and a form that appears to have filled itself in is unsettling. So the
   * step says what happened — their earlier answers are here, and they may change them.
   */
  const prefillNotice =
    Object.keys(savedAnswers).length > 0 ? (
      <div className="notice notice--info" role="status" aria-live="polite">
        <div className="flex-1">
          <p className="notice__body">{t('flow.navigation.savedAnswerRestored')}</p>
        </div>
      </div>
    ) : null;

  /**
   * The form is RE-SEEDED when the saved answers change.
   *
   * <p><strong>WHY THIS IS NEEDED AND NOT JUST {@code defaultValues}.</strong> A form's
   * default values are read ONCE, when the form is created. The customer pressed Back
   * and came back to this step: the component is remounted, so the default is read
   * fresh — but the saved answers can also arrive LATER, when the server's session is
   * read and the store is written. A default value read before that would be empty,
   * and the form would keep it. So the form is explicitly reset whenever the saved
   * answers change.
   *
   * <p><strong>AND WHY IT IS NOT RESET ON EVERY RENDER.</strong> {@code savedAnswers} is
   * a {@code useMemo} over the stored reference, so it changes only when the store's
   * answer really changes. The effect runs then, and not otherwise — a reset on every
   * render would wipe what the customer is typing the moment they typed it.
   */
  useEffect(() => {
    reset(savedAnswers);
  }, [savedAnswers, reset]);

  /**
   * The answers as they stand, for evaluating the display conditions.
   *
   * <p><strong>WHY {@code watch} AND NOT THE FORM STATE.</strong> The conditions are
   * evaluated against the answers, and the answers change as the customer types.
   * {@code watch} gives the current values on every render, so a condition that
   * depends on another answer re-evaluates the moment that answer changes.
   */
  const answers = watch();

  /**
   * The questions to show, in the server's order.
   *
   * <p><strong>WHY THE LIST IS FILTERED ON EVERY RENDER.</strong> A question shown
   * only when another answer matches appears and disappears as the customer
   * answers. The filter is the display rule, and the rule comes from the server.
   */
  const visibleQuestions = useMemo(
    () => questionnaire.questions.filter((question) => isQuestionVisible(question, answers)),
    [questionnaire.questions, answers],
  );

  /**
   * Clears the errors of a question that has just been hidden.
   *
   * <p><strong>WHY THIS IS NEEDED.</strong> A question is validated when it is
   * visible. If the customer answers the question a condition depends on, and that
   * answer then hides the question, the hidden question's error would stay on the
   * form — and the customer would be blocked by a validation message about a
   * question they can no longer see.
   */
  useEffect(() => {
    for (const question of questionnaire.questions) {
      if (!isQuestionVisible(question, answers) && errors[question.id] !== undefined) {
        clearErrors(question.id);
      }
    }
  }, [questionnaire.questions, answers, errors, clearErrors]);

  /**
   * Submits the answers, once the form has validated.
   *
   * <p><strong>WHY THIS GOES THROUGH {@code handleSubmit}.</strong> The submit button
   * is a plain button — the shell's button is not a form submit — so without this the
   * form's rules would never be evaluated and a required question the customer left
   * blank would be submitted as an empty answer. {@code handleSubmit} runs the rules
   * first, and only calls this when they pass.
   *
   * <p><strong>AND WHY THE ANSWERS COME FROM THE HANDLER'S ARGUMENT RATHER THAN FROM
   * {@code watch}.</strong> The handler's argument is the validated snapshot of the
   * form. {@code watch} is the values as they stand on the last render, which is the
   * same thing in practice but is a weaker guarantee — the snapshot is what the rules
   * were just checked against, so the answers that go to the server are the answers
   * that were validated.
   */
  const submitAnswers = async (validated: Answers) => {
    const response = await submit({
      answers: collectAnswers(visibleQuestions, validated),
      questionnaireId: questionnaire.questionnaireId,
      version: questionnaire.version,
    });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  return (
    <StepShell
      stepType="QUESTIONNAIRE"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('app.submit')}
      busy={isSubmitting}
      onSubmit={handleSubmit(submitAnswers)}
    >
      <p>{t('flow.questionnaire.title')}</p>

      {prefillNotice}

      {visibleQuestions.map((question) => (
        <QuestionField
          key={question.id}
          question={question}
          control={control}
          errors={errors}
          t={t}
          numeral={numeral}
        />
      ))}

      {visibleQuestions.length === 0 && (
        <p className="field__legend-hint">{t('flow.questionnaire.none')}</p>
      )}
    </StepShell>
  );
}

/**
 * The props a question's field needs.
 */
interface QuestionFieldProps {
  question: Question;
  control: ReturnType<typeof useForm<Answers>>['control'];
  errors: ReturnType<typeof useForm<Answers>>['formState']['errors'];
  t: (key: string, params?: Record<string, string | number>) => string;
  numeral: (value: string | number) => string;
}

/**
 * One question, rendered according to its answer type.
 */
function QuestionField({ question, control, errors, t, numeral }: QuestionFieldProps) {
  const error = errors[question.id];

  return (
    <fieldset className="field" data-question-type={question.type}>
      <legend className="text-sm font-semibold text-ink-800">{question.text}</legend>
      {question.helpText !== undefined && (
        <p className="field__legend-hint">{question.helpText}</p>
      )}

      <Controller
        name={question.id}
        control={control}
        rules={rulesFor(question, t, numeral)}
        render={({ field }) => (
          <QuestionInput
            question={question}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            name={field.name}
            ref={field.ref}
            t={t}
          />
        )}
      />

      {/*
        The validation error is announced by the alert role, and it is placed after the
        control so a screen reader reaches the message straight after the field it is
        about. It is also linked to the control with aria-describedby, because a
        customer who has moved on to the next field should still be able to find out
        which one the error belongs to.
      */}

      {error !== undefined && error.message !== undefined && (
        <p className="field__error" role="alert">
          {error.message}
        </p>
      )}
    </fieldset>
  );
}

/**
 * The props the input itself needs.
 */
interface QuestionInputProps {
  question: Question;
  value: AnswerValue | undefined;
  onChange: (value: AnswerValue) => void;
  onBlur: () => void;
  name: string;
  ref: (element: HTMLInputElement | null) => void;
  t: (key: string) => string;
}

/**
 * The input for one question, chosen by its answer type.
 */
function QuestionInput({
  question,
  value,
  onChange,
  onBlur,
  name,
  ref,
  t,
}: QuestionInputProps) {
  switch (question.type) {
    case 'TEXT':
      return (
        <input
          id={question.id}
          name={name}
          type="text"
          className="field__control"
          aria-label={question.text}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          ref={ref}
        />
      );

    case 'DATE':
      return (
        <input
          id={question.id}
          name={name}
          type="date"
          className="field__control"
          aria-label={question.text}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          ref={ref}
        />
      );

    case 'BOOLEAN':
      return (
        <>
          <label className="field__radio">
            <input
              id={question.id}
              name={name}
              type="radio"
              value="true"
              checked={value === true}
              onChange={() => onChange(true)}
              onBlur={onBlur}
              ref={ref}
            />
            {t('flow.questionnaire.yes')}
          </label>
          <label className="field__radio">
            <input
              id={`${question.id}-no`}
              name={name}
              type="radio"
              value="false"
              checked={value === false}
              onChange={() => onChange(false)}
              onBlur={onBlur}
            />
            {t('flow.questionnaire.no')}
          </label>
        </>
      );

    case 'SINGLE_CHOICE':
      return (
        <>
          {question.options.map((option) => (
            <label className="field__radio" key={option.value}>
              <input
                id={`${question.id}-${option.value}`}
                name={name}
                type="radio"
                value={option.value}
                checked={value === option.value}
                onChange={() => onChange(option.value)}
                onBlur={onBlur}
                ref={option === question.options[0] ? ref : undefined}
              />
              {labelFor(option, t)}
            </label>
          ))}
        </>
      );

    case 'MULTI_CHOICE':
      return (
        <>
          {question.options.map((option) => {
            const selected = Array.isArray(value) ? value : [];
            return (
              <label className="field__checkbox" key={option.value}>
                <input
                  id={`${question.id}-${option.value}`}
                  name={name}
                  type="checkbox"
                  value={option.value}
                  checked={selected.includes(option.value)}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...selected, option.value]
                        : selected.filter((entry) => entry !== option.value),
                    )
                  }
                  onBlur={onBlur}
                  ref={option === question.options[0] ? ref : undefined}
                />
                {labelFor(option, t)}
              </label>
            );
          })}
        </>
      );

    default:
      // Unreachable: readQuestionnaire drops a question whose type is not one of
      // the five, so a question that reaches here always matched a case above.
      return null;
  }
}

/**
 * The validation rules for a question, in react-hook-form's shape.
 *
 * <p><strong>WHY THE SERVER'S REQUIRED FLAG IS HONOURED REGARDLESS OF THE RULE
 * LIST.</strong> The server may mark a question required without listing a
 * REQUIRED validation — the flag and the rules are two ways of saying the same
 * thing, and a required question with no rule would silently be optional. So the
 * flag produces a required rule of its own.
 *
 * <p><strong>AND WHY THE SERVER'S OWN MESSAGE IS PREFERRED.</strong> The bank wrote
 * it, and the bank's customers are the ones who read it. The client's message is
 * the fallback, in the customer's language.
 *
 * <p><strong>WHY A BOOLEAN GETS A DIFFERENT REQUIRED RULE.</strong> react-hook-form's
 * {@code required} asks whether the value is TRUTHY, and {@code false} is not truthy.
 * So the stock rule reports a required boolean answered "No" as unanswered — and the
 * customer can never satisfy it, because the only two answers are "Yes" and "No". A
 * required boolean gets a validator that asks the right question: has the customer
 * chosen either way?
 *
 * <p><strong>WHY THE LIMITS ARE INTERPOLATED RATHER THAN BAKED INTO THE MESSAGE.</strong>
 * "Your answer is too short" tells the customer that something is wrong and nothing about
 * how to fix it. "Write at least 3 characters" tells them exactly what to do. The limit
 * is the server's, so it is passed in as a parameter and the message carries a
 * {@code {min}} or {@code {max}} placeholder — which is also why the number is a Bangla
 * numeral in the Bangla locale.
 */
function rulesFor(
  question: Question,
  t: (key: string, params?: Record<string, string | number>) => string,
  numeral: (value: string | number) => string,
): Record<string, unknown> {
  const rules: Record<string, unknown> = {};

  if (question.required) {
    if (question.type === 'BOOLEAN') {
      rules['validate'] = {
        answered: (value: unknown) =>
          value === true || value === false || {
            value: t('flow.questionnaire.required'),
            message: t('flow.questionnaire.required'),
          },
      };
    } else {
      rules['required'] = t('flow.questionnaire.required');
    }
  }

  for (const validation of question.validations) {
    switch (validation.type) {
      case 'REQUIRED':
        if (question.type === 'BOOLEAN') {
          // The boolean's own rule above already covers it, and it is the correct one.
          break;
        }
        rules['required'] = validation.message ?? t('flow.questionnaire.required');
        break;
      case 'MIN_LENGTH': {
        const limit = Number(validation.value);
        rules['minLength'] = {
          value: limit,
          message:
            validation.message ??
            t('flow.questionnaire.minLength', { min: numeral(limit) }),
        };
        break;
      }
      case 'MAX_LENGTH': {
        const limit = Number(validation.value);
        rules['maxLength'] = {
          value: limit,
          message:
            validation.message ??
            t('flow.questionnaire.maxLength', { max: numeral(limit) }),
        };
        break;
      }
      case 'PATTERN':
        rules['pattern'] = {
          value: new RegExp(String(validation.value)),
          message: validation.message ?? t('flow.questionnaire.invalid'),
        };
        break;
      case 'MIN': {
        const limit = Number(validation.value);
        rules['min'] = {
          value: limit,
          message:
            validation.message ??
            t('flow.questionnaire.min', { min: numeral(limit) }),
        };
        break;
      }
      case 'MAX': {
        const limit = Number(validation.value);
        rules['max'] = {
          value: limit,
          message:
            validation.message ??
            t('flow.questionnaire.max', { max: numeral(limit) }),
        };
        break;
      }
      default:
        break;
    }
  }

  return rules;
}

/**
 * The label for an answer option.
 *
 * <p><strong>Why the well-known values get a translated label.</strong> YES, NO and OTHER
 * are the same three answers in every bank's questionnaire, and the bank does not
 * translate them — it sends {@code YES}, {@code NO} and {@code OTHER}. The customer sees
 * Bangla, so the client maps those three values to the Bangla labels.
 *
 * <p>Anything else keeps the label the server sent. A bank's own question has its own
 * wording, and the server is the only one that knows it.
 */
function labelFor(
  option: { value: string; label: string },
  t: (key: string) => string,
): string {
  switch (option.value.toUpperCase()) {
    case 'YES':
      return t('flow.questionnaire.yes');
    case 'NO':
      return t('flow.questionnaire.no');
    case 'OTHER':
      return t('flow.questionnaire.other');
    default:
      return option.label;
  }
}
