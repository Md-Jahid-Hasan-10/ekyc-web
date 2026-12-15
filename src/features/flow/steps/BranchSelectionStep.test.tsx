import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { BranchSelectionStep } from './BranchSelectionStep';
import { useFlowStore } from '@/stores/flowStore';
import * as verifyApi from '@/api/verifyApi';
import type { StepSubmissionResponse } from '@/api/verifyApi';

/**
 * The branch-selection step's test.
 *
 * <p><strong>WHY THE MODE IS ARRANGED RATHER THAN ASSUMED.</strong> The mode comes from
 * the tenant's config, and MASTER.md task 8.20 is explicit that the client must not
 * hardcode it. So the tests arrange the mode in the flow store, in both the contracts'
 * spelling and the API's, and assert what each one means.
 *
 * <p><strong>AND WHY THE BANK_FIXED CASE IS THE IMPORTANT ONE.</strong> Under
 * {@code BANK_FIXED} the branch is bound at session creation and immutable after that.
 * A picker shown under this mode collects an answer the server discards, and the
 * customer believes they chose. So the test asserts that no picker is rendered at all.
 *
 * <p><strong>AND WHY EVERY BRANCH IN THESE FIXTURES CARRIES A PLACE.</strong> The
 * customer is asked which district and which thana, and the cascade is built from the
 * branches. A branch with no district and no thana is in no cascade — so a fixture
 * without one would produce a step with nothing to choose, and every assertion about
 * the cascade would be vacuous.
 */

afterEach(() => {
  vi.restoreAllMocks();
  // THE ANSWERS ARE RESET TOO, AND THEY HAVE TO BE.
  //
  // The step PREFILLS its form from the store's answers, so an answer left behind by
  // one test is a branch chosen in the next one — and the test that asks what happens
  // when no branch has been chosen would find one already chosen. The store is a
  // module-level singleton, so it carries its state between tests unless it is cleared.
  useFlowStore.setState({ steps: [], answers: {} });
});

/** A passing step response. */
const PASSED: StepSubmissionResponse = {
  stepType: 'BRANCH_DETAILS',
  passed: true,
  nextStep: null,
  completedSteps: ['BRANCH_DETAILS'],
};

/** Renders the step inside the providers it needs. */
function renderStep(onPassed: () => void = vi.fn()) {
  return render(
    <I18nProvider initialLocale="bn">
      <BranchSelectionStep
        stepType="BRANCH_DETAILS"
        index={2}
        total={4}
        onPassed={onPassed}
        onBack={vi.fn()}
        onCancel={vi.fn()}
      />
    </I18nProvider>,
  );
}

/**
 * Puts the branch step into the flow store, as the server's step config.
 *
 * <p><strong>WHY {@code setState} AND NOT THE STORES' OWN ACTIONS.</strong> The stores'
 * actions notify their subscribers, and a subscriber update that lands after the render
 * is an update outside {@code act} — React warns about it, and the warning is noise that
 * hides a real one.
 */
function arrangeBranchStep(config: Record<string, unknown>): void {
  useFlowStore.setState({
    steps: [
      { type: 'PHONE_OTP', index: 0, completed: true },
      {
        type: 'BRANCH_DETAILS',
        index: 2,
        completed: false,
        config,
      },
    ],
  });
}

/**
 * Two branches in one thana of one district, and one in another district.
 *
 * <p><strong>THE PLACES ARE REAL CODES, BECAUSE THE CODES ARE WHAT IS SUBMITTED.</strong>
 * The customer reads a name and sends a code, and the server checks the code against
 * the reference data — so a fixture with no codes could not prove that the right code
 * was sent.
 */
const THREE_BRANCHES = {
  mode: 'CUSTOMER_SELECT',
  branches: [
    {
      id: 'b-001',
      name: 'ঢাকা বিভাগীয় কেন্দ্র',
      nameEn: 'Dhaka Division',
      district: 'ঢাকা',
      districtCode: 'D01',
      thana: 'ধানমন্ডি',
      thanaCode: 'D01-0007',
    },
    {
      id: 'b-002',
      name: 'গ্রীল্যান্ড ব্রাঞ্চ',
      nameEn: 'Gulshan Branch',
      district: 'ঢাকা',
      districtCode: 'D01',
      thana: 'গুলশান',
      thanaCode: 'D01-0012',
    },
    {
      id: 'b-003',
      name: 'চট্টগ্রাম বিভাগীয় কেন্দ্র',
      nameEn: 'Chattogram Division',
      district: 'চট্টগ্রাম',
      districtCode: 'C01',
      thana: 'কোটবালী',
      thanaCode: 'C01-0003',
    },
  ],
};

/**
 * Picks a district and then a thana, in the form.
 *
 * <p><strong>THE THANA IS PICKED AFTER THE DISTRICT.</strong> The thana list belongs to
 * the district that was chosen, so the helper cannot pick a thana before a district.
 *
 * @param user     the user event
 * @param district the district's code
 * @param thana    the thana's code
 */
async function choosePlace(
  user: ReturnType<typeof userEvent.setup>,
  district: string,
  thana: string,
): Promise<void> {
  const districtField = (await screen.findByLabelText('জেলা')) as HTMLSelectElement;
  await user.selectOptions(districtField, district);

  const thanaField = (await screen.findByLabelText('থানা')) as HTMLSelectElement;
  await waitFor(() => {
    expect(
      Array.from(thanaField.options).some((option) => option.value === thana),
    ).toBe(true);
  });
  await user.selectOptions(thanaField, thana);
}

describe('the branch selection step', () => {
  it('shows the assigned branch and NO picker under BANK_FIXED', () => {
    arrangeBranchStep({
      mode: 'BANK_FIXED',
      assignedBranch: { id: 'b-001', name: 'ঢাকা বিভাগীয় কেন্দ্র' },
      branches: THREE_BRANCHES.branches,
    });
    renderStep();

    // The branch is shown, read-only.
    expect(screen.getByDisplayValue('ঢাকা বিভাগীয় কেন্দ্র')).toBeInTheDocument();

    // And there is nothing to choose. A radio here would collect an answer the server
    // is going to discard.
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('shows no picker under the API\'s FIXED spelling either', () => {
    arrangeBranchStep({
      mode: 'FIXED',
      assignedBranch: { id: 'b-001', name: 'ঢাকা বিভাগীয় কেন্দ্র' },
    });
    renderStep();

    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('shows no picker under the API\'s AUTO_ASSIGN spelling either', () => {
    arrangeBranchStep({
      mode: 'AUTO_ASSIGN',
      assignedBranch: { id: 'b-001', name: 'ঢাকা বিভাগীয় কেন্দ্র' },
    });
    renderStep();

    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('shows no picker when the mode is one the client does not recognise', () => {
    arrangeBranchStep({
      mode: 'SOMETHING_ELSE',
      assignedBranch: { id: 'b-001', name: 'ঢাকা বিভাগীয় কেন্দ্র' },
    });
    renderStep();

    // The conservative fallback: a mistake is visible rather than silent.
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('sends the assigned branch under BANK_FIXED', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeBranchStep({
      mode: 'BANK_FIXED',
      assignedBranch: {
        id: 'b-001',
        name: 'ঢাকা বিভাগীয় কেন্দ্র',
        districtCode: 'D01',
        thanaCode: 'D01-0007',
      },
    });
    renderStep();

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('BRANCH_DETAILS', {
        result: { branchId: 'b-001', districtCode: 'D01', thanaCode: 'D01-0007' },
      });
    });
  });

  it('BREAK: the customer is asked for the DISTRICT first, and only the bank\'s own districts are offered', () => {
    arrangeBranchStep(THREE_BRANCHES);
    renderStep();

    const district = screen.getByLabelText('জেলা') as HTMLSelectElement;
    const codes = Array.from(district.options).map((option) => option.value);

    // THE BANKS' OWN DISTRICTS — NOT THE COUNTRY'S SIXTY-FOUR.
    //
    // A district in which this bank has no branch would be a dead end: the next
    // question could not be answered.
    expect(codes).toEqual(['', 'D01', 'C01']);
  });

  it('BREAK: the THANA list holds only the chosen DISTRICT\'s thanas', async () => {
    const user = userEvent.setup();
    arrangeBranchStep(THREE_BRANCHES);
    renderStep();

    const district = screen.getByLabelText('জেলা') as HTMLSelectElement;
    await user.selectOptions(district, 'D01');

    const thana = screen.getByLabelText('থানা') as HTMLSelectElement;
    await waitFor(() => {
      expect(
        Array.from(thana.options).map((option) => option.value),
      ).toEqual(['', 'D01-0007', 'D01-0012']);
    });

    // A thana of ANOTHER district is not in the list.
    expect(
      Array.from(thana.options).map((option) => option.value),
    ).not.toContain('C01-0003');
  });

  it('BREAK: the BRANCH list holds only the chosen THANa\'s branches', async () => {
    const user = userEvent.setup();
    arrangeBranchStep(THREE_BRANCHES);
    renderStep();

    await choosePlace(user, 'D01', 'D01-0007');

    await waitFor(() => {
      expect(screen.getAllByRole('radio')).toHaveLength(1);
    });
    expect(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র')).toBeInTheDocument();
    expect(screen.queryByLabelText('গ্রীল্যান্ড ব্রাঞ্চ')).not.toBeInTheDocument();
  });

  it('BREAK: changing the DISTRICT clears the THANa and the BRANCH', async () => {
    const user = userEvent.setup();
    arrangeBranchStep(THREE_BRANCHES);
    renderStep();

    await choosePlace(user, 'D01', 'D01-0007');
    await user.click(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র'));

    await waitFor(() => {
      expect(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র')).toBeChecked();
    });

    // THE ADMINISTRATOR — ER, THE CUSTOMER — CHANGES THEIR MIND ABOUT THE DISTRICT.
    const district = screen.getByLabelText('জেলা') as HTMLSelectElement;
    await user.selectOptions(district, 'C01');

    // THE THANa IS GONE. D01-0007 is a thana of Dhaka; keeping it under Chattogram
    // would be a choice the server refuses, and one the customer would read as a place
    // in a district they had already left.
    await waitFor(() => {
      expect((screen.getByLabelText('থানা') as HTMLSelectElement).value).toBe('');
    });

    // AND THE BRANCH IS GONE WITH IT.
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('BREAK: changing the THANa clears the BRANCH', async () => {
    const user = userEvent.setup();
    arrangeBranchStep(THREE_BRANCHES);
    renderStep();

    await choosePlace(user, 'D01', 'D01-0007');
    await user.click(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র'));

    await waitFor(() => {
      expect(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র')).toBeChecked();
    });

    const thana = screen.getByLabelText('থানা') as HTMLSelectElement;
    await user.selectOptions(thana, 'D01-0012');

    // THE NEW THANa's BRANCHES ARE OFFERED — but the old choice is GONE.
    //
    // The old branch is in the old thana, so keeping it would submit a branch from a
    // thana the customer had already left — and the server refuses that pair.
    await waitFor(() => {
      expect(screen.getByLabelText('গ্রীল্যান্ড ব্রাঞ্চ')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('গ্রীল্যান্ড ব্রাঞ্চ')).not.toBeChecked();
    expect(screen.queryByLabelText('ঢাকা বিভাগীয় কেন্দ্র')).not.toBeInTheDocument();
  });

  it('sends the branch, the district AND the thana the customer chose', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeBranchStep(THREE_BRANCHES);
    renderStep();

    await choosePlace(user, 'D01', 'D01-0012');
    await user.click(screen.getByLabelText('গ্রীল্যান্ড ব্রাঞ্চ'));
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    // ALL THREE, BECAUSE THE SERVER CHECKS THAT THEY AGREE. A branch that is not in
    // the thana the customer named is a case whose branch contradicts its own address.
    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('BRANCH_DETAILS', {
        result: {
          branchId: 'b-002',
          districtCode: 'D01',
          thanaCode: 'D01-0012',
        },
      });
    });
  });

  it('refuses to submit while no branch has been chosen', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeBranchStep(THREE_BRANCHES);
    renderStep();

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(screen.getByText('একটি শাখা বেছে নিন।')).toBeInTheDocument();
    });
    expect(submitStep).not.toHaveBeenCalled();
  });

  it('BREAK: refuses to submit while no DISTRICT has been chosen', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeBranchStep(THREE_BRANCHES);
    renderStep();

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(screen.getByText('আপনার জেলা বেছে নিন।')).toBeInTheDocument();
    });
    expect(submitStep).not.toHaveBeenCalled();
  });

  it('PREFILLS the district, the thana and the branch the customer chose before they walked away', async () => {
    arrangeBranchStep(THREE_BRANCHES);

    // THE ANSWER IS ALREADY IN THE STORE. The resume path puts the server's saved
    // answers there, and this is what the step does with them: the place and the
    // branch the customer chose are what the form opens on.
    useFlowStore.setState({
      answers: {
        BRANCH_DETAILS: {
          branchId: 'b-002',
          districtCode: 'D01',
          thanaCode: 'D01-0012',
        },
      },
    });

    renderStep();

    // THE CHOSEN BRANCH IS THE ONE THAT IS CHECKED. Asking a customer who already
    // answered to answer again would make the second answer the one the platform keeps.
    await waitFor(() => {
      expect(screen.getByLabelText('গ্রীল্যান্ড ব্রাঞ্চ')).toBeChecked();
    });
    // THE OTHER BRANCH OF THE SAME DISTRICT IS NOT OFFERED, because it is in
    // another thana — and it is certainly not checked. Only the branch of the
    // thana the customer chose is on the form at all.
    expect(screen.queryByLabelText('ঢাকা বিভাগীয় কেন্দ্র')).not.toBeInTheDocument();
    expect((screen.getByLabelText('জেলা') as HTMLSelectElement).value).toBe('D01');
    expect((screen.getByLabelText('থানা') as HTMLSelectElement).value).toBe('D01-0012');
  });

  it('BREAK: a SAVED branch the bank has since closed is shown as gone, and may be changed', () => {
    arrangeBranchStep(THREE_BRANCHES);

    // THE CUSTOMER SAVED A BRANCH THAT IS NO LONGER OFFERED.
    //
    // The bank closed it after the customer chose it. Their answer is still what the
    // platform holds until they make a new one — but it cannot be submitted, because
    // the server refuses a branch the bank no longer takes applications at.
    useFlowStore.setState({
      answers: {
        BRANCH_DETAILS: {
          branchId: 'b-999',
          districtCode: 'D01',
          thanaCode: 'D01-0007',
        },
      },
    });

    renderStep();

    expect(
      screen.getByText('আপনার বেছে নেওয়া শাখাটি আর নেই'),
    ).toBeInTheDocument();
    // AND THE CUSTOMER MAY CHOOSE ANOTHER.
    expect(screen.getByLabelText('জেলা')).toBeInTheDocument();
  });

  it('shows only the shortlisted branches under CUSTOMER_SELECT_WITHIN_SHORTLIST', async () => {
    const user = userEvent.setup();
    arrangeBranchStep({
      mode: 'CUSTOMER_SELECT_WITHIN_SHORTLIST',
      shortlist: ['b-002'],
      branches: THREE_BRANCHES.branches,
    });
    renderStep();

    await choosePlace(user, 'D01', 'D01-0012');

    await waitFor(() => {
      expect(screen.getAllByRole('radio')).toHaveLength(1);
    });
    expect(screen.getByText('গ্রীল্যান্ড ব্রাঞ্চ')).toBeInTheDocument();
    expect(screen.queryByText('ঢাকা বিভাগীয় কেন্দ্র')).not.toBeInTheDocument();
  });

  it('shows the English name when the locale is English', async () => {
    const user = userEvent.setup();
    arrangeBranchStep(THREE_BRANCHES);
    render(
      <I18nProvider initialLocale="en">
        <BranchSelectionStep
          stepType="BRANCH_DETAILS"
          index={2}
          total={4}
          onPassed={vi.fn()}
          onBack={vi.fn()}
          onCancel={vi.fn()}
        />
      </I18nProvider>,
    );

    const district = screen.getByLabelText('District') as HTMLSelectElement;
    await user.selectOptions(district, 'D01');

    const thana = screen.getByLabelText('Thana') as HTMLSelectElement;
    await waitFor(() => {
      expect(thana.options.length).toBeGreaterThan(1);
    });
    await user.selectOptions(thana, 'D01-0007');

    await waitFor(() => {
      expect(screen.getByText('Dhaka Division')).toBeInTheDocument();
    });
    expect(screen.queryByText('ঢাকা বিভাগীয় কেন্দ্র')).not.toBeInTheDocument();
  });

  it('moves on when the server accepts the branch', async () => {
    const user = userEvent.setup();
    const onPassed = vi.fn();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeBranchStep(THREE_BRANCHES);
    renderStep(onPassed);

    await choosePlace(user, 'D01', 'D01-0007');
    await user.click(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র'));
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(onPassed).toHaveBeenCalled();
    });
  });

  it('does not move on when the server rejects the branch', async () => {
    const user = userEvent.setup();
    const onPassed = vi.fn();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue({
      ...PASSED,
      passed: false,
    });
    arrangeBranchStep(THREE_BRANCHES);
    renderStep(onPassed);

    await choosePlace(user, 'D01', 'D01-0007');
    await user.click(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র'));
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(onPassed).not.toHaveBeenCalled();
    });
  });

  // ---------------------------------------------------------------------
  //  THE BUG: A CONFIG WITH A BRANCH LIST AND NO MODE
  // ---------------------------------------------------------------------

  it('BREAK: shows the picker when the config carries branches and NO mode', async () => {
    // THE SERVER SENDS THE BRANCH LIST AND NO MODE.
    //
    // A tenant whose published configuration named no branch mode still gets the
    // tenant's live branches, and the branches are the bank's list of the places it
    // takes applications — so the customer is the one who chooses among them.
    //
    // Before the fix, the client fell back to BANK_FIXED: it showed "Your branch has
    // already been assigned", rendered NO picker, and submitted an empty branch id. The
    // server refused that with "branchId — is required", and the customer was stuck on
    // a step they could not complete and could not see.
    arrangeBranchStep({
      branches: THREE_BRANCHES.branches,
    });
    renderStep();

    expect(screen.getByLabelText('জেলা')).toBeInTheDocument();
    expect(screen.queryByText('আপনার শাখা ইতিমধ্যে নির্ধারিত।')).not.toBeInTheDocument();
  });

  it('BREAK: sends the branch the customer chose when the config carried NO mode', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeBranchStep({
      branches: THREE_BRANCHES.branches,
    });
    renderStep();

    await choosePlace(user, 'D01', 'D01-0007');
    await user.click(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র'));
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    // THE BRANCH ID IS SENT — NOT AN EMPTY STRING.
    //
    // An empty branch id is what the server refused with "branchId — is required", and
    // it is what the broken page sent.
    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('BRANCH_DETAILS', {
        result: {
          branchId: 'b-001',
          districtCode: 'D01',
          thanaCode: 'D01-0007',
        },
      });
    });
  });

  // ---------------------------------------------------------------------
  //  A BANK WITH NO BRANCHES
  // ---------------------------------------------------------------------

  it('BREAK: says the bank has no branches, rather than showing an empty picker', () => {
    arrangeBranchStep({
      mode: 'CUSTOMER_SELECT',
      branches: [],
    });
    renderStep();

    // AN EMPTY RADIO LIST UNDER "CHOOSE A BRANCH" LOOKS LIKE A BROKEN PAGE.
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(
      screen.getByText('এই ব্যাংকে এখনো কোনো শাখা নেই। অনুগ্রহ করে ব্যাংকের সাথে যোগাযোগ করুন।'),
    ).toBeInTheDocument();
  });

  it('BREAK: offers no submit button when the bank has no branches', () => {
    arrangeBranchStep({
      mode: 'CUSTOMER_SELECT',
      branches: [],
    });
    renderStep();

    // A SUBMIT THE SERVER WILL REFUSE IS NOT A SUBMIT.
    expect(screen.queryByRole('button', { name: 'জমা দিন' })).not.toBeInTheDocument();
  });

  it('BREAK: a LEGACY branch with no place is not offered to the customer', () => {
    // THE BRANCH IS IN THE TABLE BUT IT IS IN NOWHERE.
    //
    // The cascade offers the bank's branches in a thana, and a branch that names no
    // district and no thana is in no thana. So it cannot be offered under any answer —
    // and the customer must not be shown a district that leads nowhere.
    arrangeBranchStep({
      mode: 'CUSTOMER_SELECT',
      branches: [
        {
          id: 'BRANCH-001',
          name: 'ঢাকা বিভাগীয় শাখা',
          district: 'ঢাকা',
        },
      ],
    });
    renderStep();

    const district = screen.getByLabelText('জেলা') as HTMLSelectElement;
    expect(Array.from(district.options).map((option) => option.value)).toEqual(['']);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('BREAK: says no branch was assigned, rather than claiming one was', () => {
    // THE BANK SAID "THE BRANCH IS OURS" AND NAMED NONE.
    //
    // A page that says "Your branch has already been assigned" over an empty box, with
    // a submit button that sends an empty branch id, is a page the customer cannot get
    // past — and the message claims a fact that is not true of anything.
    arrangeBranchStep({
      mode: 'BANK_FIXED',
    });
    renderStep();

    expect(
      screen.getByText(
        'ব্যাংক এখনো কোন শাখা ব্যবহার করতে হবে তা জানায়নি। অনুগ্রহ করে ব্যাংকের সাথে যোগাযোগ করুন।',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('আপনার শাখা ইতিমধ্যে নির্ধারিত।')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'জমা দিন' })).not.toBeInTheDocument();
  });
});
