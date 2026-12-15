import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { AccountTypeStep } from './AccountTypeStep';
import { AccountInformationStep } from './AccountInformationStep';
import { CustomerInformationStep } from './CustomerInformationStep';
import { NomineeInformationStep } from './NomineeInformationStep';
import { ServiceEnrollmentStep } from './ServiceEnrollmentStep';
import { useFlowStore } from '@/stores/flowStore';
import * as verifyApi from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import type { StepSubmissionResponse } from '@/api/verifyApi';

/**
 * The five account-opening steps' test.
 *
 * <p><strong>THE PROPERTIES THAT MATTER ARE ABOUT WHAT THE CUSTOMER IS ASKED AND WHAT
 * THE SERVER IS TOLD.</strong> These five steps collect a customer's particulars, their
 * account, their money, their nominees and their services. Three things can go wrong in
 * each of them, and each has a test here:
 *
 * <ol>
 *   <li><strong>THE FIELDS COME FROM THE BANK'S CONFIGURATION.</strong> The account
 *       types, the currencies and the services are the bank's, not the client's, so a
 *       bank that offers two account types is not offering five.</li>
 *   <li><strong>THE SERVER'S REFUSAL IS SHOWN ON THE FIELD IT NAMES.</strong> The
 *       server answers with a map of field name to what is wrong with it, and the form
 *       puts each message next to its own field — a customer who is told "three fields
 *       are wrong" has to be able to see which three.</li>
 *   <li><strong>THE NOMINEES' SHARES MUST ADD UP TO ONE HUNDRED.</strong> A nomination
 *       that accounts for ninety per cent leaves the bank with a gap it cannot pay out
 *       on, and the customer is shown the running total as they type.</li>
 * </ol>
 *
 * <p><strong>WHY THE LABELS ARE MATCHED WITH A REGEX AND NOT WITH A STRING.</strong> A
 * required field's label carries a visible asterisk — the marker is inside the
 * {@code <label>}, so the label's text is "Full name *" and not "Full name". A test that
 * matches the label exactly is asserting on the absence of a marker that the customer
 * needs, so the regex matches the label's TEXT and lets the marker be there.
 */

/** A passing step response. */
const PASSED: StepSubmissionResponse = {
  stepType: 'ACCOUNT_TYPE',
  passed: true,
  nextStep: null,
  completedSteps: ['ACCOUNT_TYPE'],
};

/**
 * Renders a step inside the providers it needs.
 */
function renderStep(
  Component: React.ComponentType<{
    stepType: string;
    index: number;
    total: number;
    onPassed: () => void;
    onBack: () => void;
    onCancel: () => void;
  }>,
  stepType: string,
) {
  return render(
    <I18nProvider initialLocale="en">
      <Component
        stepType={stepType}
        index={3}
        total={9}
        onPassed={vi.fn()}
        onBack={vi.fn()}
        onCancel={vi.fn()}
      />
    </I18nProvider>,
  );
}

/**
 * Puts a step into the flow store, as the server's step config.
 */
function arrangeStep(
  stepType: string,
  config: Record<string, unknown>,
  index = 3,
): void {
  useFlowStore.setState({
    steps: [
      { type: 'PHONE_OTP', index: 0, completed: true },
      { type: 'BRANCH_DETAILS', index: 1, completed: true },
      { type: 'NID_VERIFICATION', index: 2, completed: true },
      { type: stepType, index, completed: false, config },
    ],
  });
}

/**
 * The button that moves the customer on.
 *
 * <p>The step shell's button is "Continue" for these five steps — the label comes from
 * the step's own {@code submitLabel}, not from the shell's default.
 */
function continueButton(): HTMLElement {
  return screen.getByRole('button', { name: /^continue$/i });
}

afterEach(() => {
  vi.restoreAllMocks();
  useFlowStore.setState({ steps: [], answers: {} });
});

// ---------------------------------------------------------------------------
//  ACCOUNT_TYPE
// ---------------------------------------------------------------------------

describe('the account type step', () => {
  it('offers the account types the BANK offers, and no others', () => {
    arrangeStep('ACCOUNT_TYPE', {
      accountTypes: ['SAVINGS', 'CURRENT'],
      labels: { SAVINGS: 'সঞ্চয়', CURRENT: 'চলতি' },
      labelsEn: { SAVINGS: 'Savings account', CURRENT: 'Current account' },
    });

    renderStep(AccountTypeStep, 'ACCOUNT_TYPE');

    // THE BANK'S TWO, AND NOT THE PLATFORM'S FIVE.
    expect(screen.getByLabelText('Savings account')).toBeDefined();
    expect(screen.getByLabelText('Current account')).toBeDefined();
    expect(screen.queryByLabelText('Student account')).toBeNull();
  });

  it('shows the bank\'s LABEL, not the raw value', () => {
    arrangeStep('ACCOUNT_TYPE', {
      accountTypes: ['SAVINGS'],
      labels: { SAVINGS: 'সঞ্চয়' },
      labelsEn: { SAVINGS: 'Savings account' },
    });

    renderStep(AccountTypeStep, 'ACCOUNT_TYPE');

    // "SAVINGS" IS AN INTERNAL IDENTIFIER. The customer reads a label.
    expect(document.body.textContent ?? '').toContain('Savings account');
  });

  it('sends the account type the customer chose', async () => {
    arrangeStep('ACCOUNT_TYPE', {
      accountTypes: ['SAVINGS', 'CURRENT'],
      labels: { SAVINGS: 'সঞ্চয়', CURRENT: 'চলতি' },
      labelsEn: { SAVINGS: 'Savings account', CURRENT: 'Current account' },
    });

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);

    renderStep(AccountTypeStep, 'ACCOUNT_TYPE');

    await userEvent.click(screen.getByLabelText('Savings account'));
    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(submit).toHaveBeenCalled();
    });

    const body = JSON.stringify(
      (submit.mock.calls[0] as unknown[])[1] ?? {},
    );
    expect(body).toContain('SAVINGS');
  });

  it('shows the server\'s refusal on the field it names', async () => {
    arrangeStep('ACCOUNT_TYPE', {
      accountTypes: ['SAVINGS', 'CURRENT'],
      labels: { SAVINGS: 'সঞ্চয়', CURRENT: 'চলতি' },
      labelsEn: { SAVINGS: 'Savings account', CURRENT: 'Current account' },
    });

    // THE SERVER'S ANSWER IS A MAP OF FIELD NAME TO WHAT IS WRONG WITH IT.
    //
    // The rejection is an ApiError, because that is what the client throws — and the
    // client keeps the details only from an ApiError. A plain Error would be replaced
    // by a generic one, and the field map would be lost with it.
    vi.spyOn(verifyApi, 'submitStep').mockRejectedValue(
      new ApiError(
        'session.step_payload_invalid',
        'One field is not valid: accountType',
        { fields: { accountType: 'must be one of SAVINGS, CURRENT' } },
        'r-1',
        422,
      ),
    );

    renderStep(AccountTypeStep, 'ACCOUNT_TYPE');

    await userEvent.click(screen.getByLabelText('Savings account'));
    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain(
        'must be one of SAVINGS, CURRENT',
      );
    });
  });
});

// ---------------------------------------------------------------------------
//  ACCOUNT_INFORMATION
// ---------------------------------------------------------------------------

describe('the account information step', () => {
  it('shows the bank\'s currency and takes its default', () => {
    arrangeStep('ACCOUNT_INFORMATION', {
      currency: 'BDT',
      currencies: ['BDT', 'USD'],
    });

    renderStep(AccountInformationStep, 'ACCOUNT_INFORMATION');

    // THE CURRENCY IS THE BANK'S, AND THE DEFAULT IS ALREADY SELECTED.
    const currency = screen.getByLabelText(/currency/i) as HTMLSelectElement;
    expect(currency.value).toBe('BDT');
  });

  it('shows the maximum deposit the bank accepts', () => {
    arrangeStep('ACCOUNT_INFORMATION', {
      currency: 'BDT',
      currencies: ['BDT'],
      maximumInitialDeposit: 1000000,
    });

    renderStep(AccountInformationStep, 'ACCOUNT_INFORMATION');

    // THE LIMIT IS SHOWN TO THE CUSTOMER, IN THE CUSTOMER'S LANGUAGE'S DIGITS.
    expect(document.body.textContent ?? '').toContain('1000000');
  });

  it('offers the operating modes, and does NOT offer the removed questions', () => {
    arrangeStep('ACCOUNT_INFORMATION', {
      currency: 'BDT',
      currencies: ['BDT'],
    });

    renderStep(AccountInformationStep, 'ACCOUNT_INFORMATION');

    // A RADIO GROUP WITH NO OPTIONS IS A DEAD END — so the platform's own choices
    // stand when the bank named none.
    expect(screen.getByLabelText('SINGLE')).toBeDefined();
    expect(screen.getByLabelText('JOINT')).toBeDefined();

    // THE STATEMENT PREFERENCE AND THE SMS ALERT ARE NOT ASKED ANY MORE.
    //
    // The step does not pose the questions, so the customer is not offered them — and
    // a question with no answer would be a form the customer could not finish.
    expect(screen.queryByLabelText('E_STATEMENT')).toBeNull();
    expect(screen.queryByLabelText('PAPER')).toBeNull();
  });

  it('sends the deposit as a NUMBER', async () => {
    arrangeStep('ACCOUNT_INFORMATION', {
      currency: 'BDT',
      currencies: ['BDT'],
    });

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      stepType: 'ACCOUNT_INFORMATION',
    });

    renderStep(AccountInformationStep, 'ACCOUNT_INFORMATION');

    const deposit = screen.getByLabelText(/deposit/i);
    await userEvent.clear(deposit);
    await userEvent.type(deposit, '5000');

    // EVERY REQUIRED CHOICE IS ANSWERED — the client's own rules refuse a form that is
    // missing one, and a refusal is not a submission.
    await userEvent.click(screen.getByLabelText('SINGLE'));

    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(submit).toHaveBeenCalled();
    });

    // THE DEPOSIT IS SENT AS A NUMBER AND NOT AS THE STRING THE FIELD HELD — A STRING
    // WOULD NOT SURVIVE THE SERVER'S RANGE CHECK.
    const payload = JSON.stringify((submit.mock.calls[0] as unknown[])[1] ?? {});
    expect(payload).toContain('5000');
    expect(payload).not.toContain('"5000"');
  });

  it('does NOT submit the removed questions, even when a saved answer still holds them', async () => {
    // AN APPLICATION ANSWERED BEFORE THE REMOVAL STILL CARRIES THE OLD VALUES.
    //
    // <p><strong>AND A RESUMED CUSTOMER MUST NOT RE-SUBMIT THEM.</strong> The step no
    // longer asks the questions, so the platform must not record them as answers the
    // customer gave this time. The old answers stay where they are — on the application
    // the bank already holds.
    useFlowStore.setState({
      answers: {
        ACCOUNT_INFORMATION: {
          currency: 'BDT',
          initialDeposit: 5000,
          modeOfOperation: 'SINGLE',
          statementPreference: 'E_STATEMENT',
          smsAlert: true,
        },
      },
    });

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      stepType: 'ACCOUNT_INFORMATION',
    });

    renderStep(AccountInformationStep, 'ACCOUNT_INFORMATION');

    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(submit).toHaveBeenCalled();
    });

    const payload = JSON.stringify((submit.mock.calls[0] as unknown[])[1] ?? {});
    expect(payload).not.toContain('statementPreference');
    expect(payload).not.toContain('smsAlert');
  });
});

// ---------------------------------------------------------------------------
//  CUSTOMER_INFORMATION
// ---------------------------------------------------------------------------

describe('the customer information step', () => {
  it('prefills the name, the father, the mother and the date of birth from the card', () => {
    // THE CARD WAS READ, SO THE CUSTOMER DOES NOT TYPE WHAT THE CARD ALREADY SAYS.
    arrangeStep('CUSTOMER_INFORMATION', {
      fields: [
        { name: 'fullName', label: 'Full name', type: 'TEXT', required: true, prefilledFrom: 'fullName' },
        { name: 'fatherName', label: "Father's name", type: 'TEXT', required: true, prefilledFrom: 'fatherName' },
        { name: 'motherName', label: "Mother's name", type: 'TEXT', required: true, prefilledFrom: 'motherName' },
        { name: 'dateOfBirth', label: 'Date of birth', type: 'DATE', required: true, prefilledFrom: 'dateOfBirth' },
      ],
    });

    useFlowStore.setState({
      answers: {
        NID_VERIFICATION: {
          bypassed: false,
          fields: {
            fullName: 'Ayesha Rahman',
            fatherName: 'Karim',
            motherName: 'Nasima',
            dateOfBirth: '1994-03-17',
          },
        },
      },
    });

    renderStep(CustomerInformationStep, 'CUSTOMER_INFORMATION');

    expect((screen.getByLabelText(/^Full name/) as HTMLInputElement).value).toBe(
      'Ayesha Rahman',
    );
    expect((screen.getByLabelText(/^Father's name/) as HTMLInputElement).value).toBe(
      'Karim',
    );
    expect((screen.getByLabelText(/^Mother's name/) as HTMLInputElement).value).toBe(
      'Nasima',
    );
    expect((screen.getByLabelText(/^Date of birth/) as HTMLInputElement).value).toBe(
      '1994-03-17',
    );
  });

  it('leaves the fields EMPTY when the card was BYPASSED', () => {
    // THE BYPASS MARKER IS THE WHOLE DECISION. A bypassed card read nothing, so
    // there is nothing to prefill and the customer types it all.
    arrangeStep('CUSTOMER_INFORMATION', {
      fields: [
        { name: 'fullName', label: 'Full name', type: 'TEXT', required: true, prefilledFrom: 'fullName' },
        { name: 'fatherName', label: "Father's name", type: 'TEXT', required: true, prefilledFrom: 'fatherName' },
      ],
    });

    useFlowStore.setState({
      answers: {
        NID_VERIFICATION: {
          bypassed: true,
          fields: {
            fullName: 'Ayesha Rahman',
            fatherName: 'Karim',
          },
        },
      },
    });

    renderStep(CustomerInformationStep, 'CUSTOMER_INFORMATION');

    expect((screen.getByLabelText(/^Full name/) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText(/^Father's name/) as HTMLInputElement).value).toBe('');
  });

  it('shows the bank\'s labels in the customer\'s language', () => {
    arrangeStep('CUSTOMER_INFORMATION', {
      fields: [
        { name: 'fullName', label: 'পূর্ণ নাম', labelEn: 'Full name', type: 'TEXT', required: true },
      ],
    });

    renderStep(CustomerInformationStep, 'CUSTOMER_INFORMATION');

    // THE ENGLISH CUSTOMER MUST NOT BE SHOWN THE BANGLA LABEL.
    expect(screen.getByLabelText(/^Full name/)).toBeDefined();
    expect(screen.queryByLabelText(/পূর্ণ নাম/)).toBeNull();
  });

  it('saves the permanent address when the customer says it is the present one', async () => {
    arrangeStep('CUSTOMER_INFORMATION', {
      fields: [
        { name: 'presentAddress', label: 'Present address', type: 'TEXT', required: true },
        { name: 'permanentAddress', label: 'Permanent address', type: 'TEXT', required: true },
        {
          name: 'sameAsPresent',
          label: 'Permanent address is the same as the present address',
          type: 'BOOLEAN',
          required: false,
        },
      ],
    });

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      stepType: 'CUSTOMER_INFORMATION',
    });

    renderStep(CustomerInformationStep, 'CUSTOMER_INFORMATION');

    await userEvent.type(screen.getByLabelText(/^Present address/), 'Dhaka');

    // THE BOX IS THE CUSTOMER'S INSTRUCTION AND THE ADDRESS IS THE FACT, so the
    // "yes" that answers it is the one inside that field.
    const sameAsPresent = screen
      .getByLabelText(/^Permanent address is the same/)
      .closest('.field');
    const yes = sameAsPresent?.querySelector('input[type="radio"]');
    await userEvent.click(yes as HTMLElement);

    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(submit).toHaveBeenCalled();
    });

    // THE SERVER VALIDATES THE ADDRESS, SO IT HAS TO SEE A VALUE — AND THE VALUE IS
    // THE PRESENT ONE.
    const payload = JSON.stringify((submit.mock.calls[0] as unknown[])[1] ?? {});
    expect(payload).toContain('Dhaka');
  });

  it('offers the risk answers as DROPDOWNS, in the order the bank chose', () => {
    // THE THREE QUESTIONS THE BANK'S CUSTOMERS ANSWER ARE DROPDOWNS. The customer's
    // answer is one of the bank's own answers, so the list is the bank's and the order
    // is the bank's.
    arrangeStep('CUSTOMER_INFORMATION', {
      fields: [
        {
          name: 'profession',
          label: 'Profession',
          type: 'DROPDOWN',
          required: true,
          options: [
            { value: 'SALARIED_PRIVATE', label: 'Salaried (private)' },
            { value: 'BUSINESS_OWNER', label: 'Business owner' },
            { value: 'FARMER', label: 'Farmer' },
          ],
        },
        {
          name: 'monthlyIncome',
          label: 'Monthly income',
          type: 'DROPDOWN',
          required: true,
          options: [
            { value: 'BELOW_25K', label: 'Below 25,000' },
            { value: 'BETWEEN_25K_50K', label: '25,000 to 50,000' },
          ],
        },
        {
          name: 'sourceOfFunds',
          label: 'Source of funds',
          type: 'DROPDOWN',
          required: true,
          options: [{ value: 'SALARY', label: 'Salary' }],
        },
      ],
    });

    renderStep(CustomerInformationStep, 'CUSTOMER_INFORMATION');

    const profession = screen.getByLabelText(/^Profession/) as HTMLSelectElement;
    expect(profession.tagName).toBe('SELECT');

    // THE BANK'S ANSWERS, IN THE BANK'S ORDER. Nothing else is offered — the customer
    // cannot type a profession the bank does not offer.
    const values = Array.from(profession.options).map((option) => option.value);
    expect(values).toEqual(['', 'SALARIED_PRIVATE', 'BUSINESS_OWNER', 'FARMER']);

    // AND THE EMPTY OPTION SAYS "CHOOSE ONE". A select with no empty option opens on
    // the FIRST option, and a customer who did not mean to choose anything would
    // submit the first answer in the bank's list without reading it.
    expect(profession.options[0]?.textContent ?? '').toBe('Please choose one');
  });

  it('never shows the customer the points, the weights or the score', () => {
    // THE CUSTOMER MUST NEVER SEE THE BANK'S SCORING. The options the server sends
    // carry a value and a label and nothing else — so the client's job is to render
    // exactly what it is given and add nothing of its own.
    arrangeStep('CUSTOMER_INFORMATION', {
      fields: [
        {
          name: 'profession',
          label: 'Profession',
          type: 'DROPDOWN',
          required: true,
          options: [
            { value: 'SALARIED_PRIVATE', label: 'Salaried (private)', points: 1 },
            { value: 'POLITICIAN', label: 'Politician / senior public official', points: 5 },
          ],
        },
      ],
    });

    renderStep(CustomerInformationStep, 'CUSTOMER_INFORMATION');

    const text = document.body.textContent ?? '';
    expect(text).not.toContain('points');
    expect(text).not.toContain('weight');
    expect(text).not.toContain('risk');
    expect(text).not.toContain('score');
  });

  it('submits the option the customer chose', async () => {
    arrangeStep('CUSTOMER_INFORMATION', {
      fields: [
        {
          name: 'profession',
          label: 'Profession',
          type: 'DROPDOWN',
          required: true,
          options: [
            { value: 'SALARIED_PRIVATE', label: 'Salaried (private)' },
            { value: 'BUSINESS_OWNER', label: 'Business owner' },
          ],
        },
      ],
    });

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      stepType: 'CUSTOMER_INFORMATION',
    });

    renderStep(CustomerInformationStep, 'CUSTOMER_INFORMATION');

    await userEvent.selectOptions(screen.getByLabelText(/^Profession/), 'BUSINESS_OWNER');
    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(submit).toHaveBeenCalled();
    });

    // THE OPTION'S CODE IS WHAT GOES TO THE SERVER — not its label. The server
    // validates the code against the bank's own list.
    const body = (submit.mock.calls[0] as unknown[])[1] as {
      result: Record<string, unknown>;
    };
    expect(body.result['profession']).toBe('BUSINESS_OWNER');
  });

  it('refuses to submit a dropdown that was left empty', async () => {
    arrangeStep('CUSTOMER_INFORMATION', {
      fields: [
        {
          name: 'profession',
          label: 'Profession',
          type: 'DROPDOWN',
          required: true,
          options: [{ value: 'SALARIED_PRIVATE', label: 'Salaried (private)' }],
        },
      ],
    });

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      stepType: 'CUSTOMER_INFORMATION',
    });

    renderStep(CustomerInformationStep, 'CUSTOMER_INFORMATION');

    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(submit).not.toHaveBeenCalled();
    });
  });
});

// ---------------------------------------------------------------------------
//  NOMINEE_INFORMATION
// ---------------------------------------------------------------------------

describe('the nominee information step', () => {
  it('shows the running total of the shares as the customer types', async () => {
    arrangeStep('NOMINEE_INFORMATION', {
      minimumNominees: 1,
      maximumNominees: 4,
      totalSharePercentage: 100,
    });

    renderStep(NomineeInformationStep, 'NOMINEE_INFORMATION');

    // THE TOTAL IS SHOWN LIVE, SO A CUSTOMER SEES THE GAP BEFORE SUBMITTING.
    const total = screen.getByTestId('nominee-share-total');
    expect(total.textContent ?? '').toContain('0');
    expect(total.textContent ?? '').toContain('100');
  });

  it('refuses to submit when the shares do not add up to one hundred', async () => {
    arrangeStep('NOMINEE_INFORMATION', {
      minimumNominees: 1,
      maximumNominees: 4,
      totalSharePercentage: 100,
    });

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      stepType: 'NOMINEE_INFORMATION',
    });

    renderStep(NomineeInformationStep, 'NOMINEE_INFORMATION');

    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(submit).not.toHaveBeenCalled();
    });
  });

  it('lets the customer add and remove a nominee', async () => {
    arrangeStep('NOMINEE_INFORMATION', {
      minimumNominees: 1,
      maximumNominees: 4,
      totalSharePercentage: 100,
    });

    renderStep(NomineeInformationStep, 'NOMINEE_INFORMATION');

    // ONE NOMINEE TO START WITH — THE MINIMUM.
    expect(screen.getAllByLabelText(/share of the balance/i).length).toBe(1);

    await userEvent.click(screen.getByRole('button', { name: /add another nominee/i }));
    expect(screen.getAllByLabelText(/share of the balance/i).length).toBe(2);

    const removeButtons = screen.getAllByRole('button', { name: /remove/i });
    await userEvent.click(removeButtons[0] as HTMLElement);
    expect(screen.getAllByLabelText(/share of the balance/i).length).toBe(1);
  });
});

// ---------------------------------------------------------------------------
//  SERVICE_ENROLLMENT
// ---------------------------------------------------------------------------

describe('the service enrollment step', () => {
  it('asks every service yes or no, and none of them is pre-ticked', () => {
    arrangeStep('SERVICE_ENROLLMENT', {
      services: [
        { name: 'internetBanking', label: 'ইন্টারনেট ব্যাংকিং', labelEn: 'Internet banking' },
        { name: 'debitCard', label: 'ডেবিট কার্ড', labelEn: 'Debit card' },
        { name: 'cheque', label: 'চেক', labelEn: 'Cheque' },
      ],
    });

    renderStep(ServiceEnrollmentStep, 'SERVICE_ENROLLMENT');

    // THE ENGLISH CUSTOMER MUST NOT BE SHOWN THE BANGLA LABEL.
    for (const label of ['Internet banking', 'Debit card', 'Cheque']) {
      expect(screen.getByText(label)).toBeDefined();
    }

    // THREE SERVICES, TWO ANSWERS EACH.
    const radios = Array.from(
      document.querySelectorAll('input[type="radio"]'),
    ) as HTMLInputElement[];
    expect(radios).toHaveLength(6);

    // AND NOTHING IS PRE-TICKED — a radio group with a choice already made in it
    // records the customer's answer without the customer giving it.
    for (const radio of radios) {
      expect(radio.checked).toBe(false);
    }
  });

  it('does NOT offer the terms, and does NOT offer the removed services', () => {
    arrangeStep('SERVICE_ENROLLMENT', {
      services: [
        { name: 'internetBanking', label: 'ইন্টারনেট ব্যাংকিং', labelEn: 'Internet banking' },
        { name: 'debitCard', label: 'ডেবিট কার্ড', labelEn: 'Debit card' },
        { name: 'cheque', label: 'চেক', labelEn: 'Cheque' },
      ],
      termsAccepted: {
        label: 'শর্তাবলীতে সম্মতি আছি',
        labelEn: 'I accept the terms and conditions',
      },
    });

    renderStep(ServiceEnrollmentStep, 'SERVICE_ENROLLMENT');

    // THE TERMS BOX IS NOT ASKED ANY MORE — the step does not pose the question, so
    // the customer is not offered it.
    expect(screen.queryByLabelText(/^I accept the terms/)).toBeNull();

    // AND THE REMOVED SERVICES ARE NOT OFFERED EITHER.
    expect(screen.queryByText('Mobile banking')).toBeNull();
    expect(screen.queryByText('SMS banking')).toBeNull();
    expect(screen.queryByText('E-statement')).toBeNull();
  });

  it('will not submit until every service is answered', async () => {
    arrangeStep('SERVICE_ENROLLMENT', {
      services: [
        { name: 'internetBanking', label: 'ইন্টারনেট ব্যাংকিং', labelEn: 'Internet banking' },
        { name: 'debitCard', label: 'ডেবিট কার্ড', labelEn: 'Debit card' },
        { name: 'cheque', label: 'চেক', labelEn: 'Cheque' },
      ],
    });

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      stepType: 'SERVICE_ENROLLMENT',
    });

    renderStep(ServiceEnrollmentStep, 'SERVICE_ENROLLMENT');

    // ONLY ONE OF THE THREE IS ANSWERED. A service left unanswered is a service the
    // platform does not know about, so the client's own rule refuses the form.
    await userEvent.click(screen.getAllByLabelText('Yes')[0] as HTMLElement);

    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(submit).not.toHaveBeenCalled();
    });
  });

  it('submits each service as a BOOLEAN once every one is answered', async () => {
    arrangeStep('SERVICE_ENROLLMENT', {
      services: [
        { name: 'internetBanking', label: 'ইন্টারনেট ব্যাংকিং', labelEn: 'Internet banking' },
        { name: 'debitCard', label: 'ডেবিট কার্ড', labelEn: 'Debit card' },
        { name: 'cheque', label: 'চেক', labelEn: 'Cheque' },
      ],
    });

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      stepType: 'SERVICE_ENROLLMENT',
    });

    renderStep(ServiceEnrollmentStep, 'SERVICE_ENROLLMENT');

    const yesButtons = screen.getAllByLabelText('Yes');
    const noButtons = screen.getAllByLabelText('No');

    await userEvent.click(yesButtons[0] as HTMLElement);
    await userEvent.click(noButtons[1] as HTMLElement);
    await userEvent.click(yesButtons[2] as HTMLElement);

    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(submit).toHaveBeenCalled();
    });

    const payload = JSON.stringify((submit.mock.calls[0] as unknown[])[1] ?? {});
    expect(payload).toContain('"internetBanking":true');
    expect(payload).toContain('"debitCard":false');
    expect(payload).toContain('"cheque":true');

    // AND THE REMOVED QUESTIONS ARE NOT SUBMITTED, EVEN IF A SAVED ANSWER CARRIES THEM.
    expect(payload).not.toContain('termsAccepted');
    expect(payload).not.toContain('mobileBanking');
    expect(payload).not.toContain('smsBanking');
    expect(payload).not.toContain('eStatement');
  });

  it('does NOT submit the removed questions, even when a saved answer carries them', async () => {
    // AN APPLICATION ANSWERED BEFORE THE REMOVAL STILL CARRIES THE OLD VALUES.
    //
    // <p><strong>AND A RESUMED CUSTOMER MUST NOT RE-SUBMIT THEM.</strong> The step does
    // not ask those questions now, so the platform must not record them as answers the
    // customer gave this time. The old answers stay where they are — on the application
    // the bank already holds.
    arrangeStep('SERVICE_ENROLLMENT', {
      services: [
        { name: 'internetBanking', label: 'ইন্টারনেট ব্যাংকিং', labelEn: 'Internet banking' },
        { name: 'debitCard', label: 'ডেবিট কার্ড', labelEn: 'Debit card' },
        { name: 'cheque', label: 'চেক', labelEn: 'Cheque' },
      ],
    });

    useFlowStore.setState({
      answers: {
        SERVICE_ENROLLMENT: {
          internetBanking: true,
          debitCard: false,
          cheque: true,
          termsAccepted: true,
          mobileBanking: true,
          smsBanking: false,
          eStatement: true,
        },
      },
    });

    const submit = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      stepType: 'SERVICE_ENROLLMENT',
    });

    renderStep(ServiceEnrollmentStep, 'SERVICE_ENROLLMENT');

    await userEvent.click(continueButton());

    await waitFor(() => {
      expect(submit).toHaveBeenCalled();
    });

    const payload = JSON.stringify((submit.mock.calls[0] as unknown[])[1] ?? {});
    expect(payload).not.toContain('termsAccepted');
    expect(payload).not.toContain('mobileBanking');
    expect(payload).not.toContain('smsBanking');
    expect(payload).not.toContain('eStatement');
  });
});
