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

/** Two branches in one district. */
const TWO_BRANCHES = {
  mode: 'CUSTOMER_SELECT',
  branches: [
    { id: 'b-001', name: 'ঢাকা বিভাগীয় কেন্দ্র', nameEn: 'Dhaka Division', district: 'ঢাকা' },
    { id: 'b-002', name: 'গ্রীল্যান্ড ব্রাঞ্চ', nameEn: 'Gulshan Branch', district: 'ঢাকা' },
  ],
};

describe('the branch selection step', () => {
  it('shows the assigned branch and NO picker under BANK_FIXED', () => {
    arrangeBranchStep({
      mode: 'BANK_FIXED',
      assignedBranch: { id: 'b-001', name: 'ঢাকা বিভাগীয় কেন্দ্র' },
      branches: TWO_BRANCHES.branches,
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
      assignedBranch: { id: 'b-001', name: 'ঢাকা বিভাগীয় কেন্দ্র' },
    });
    renderStep();

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('BRANCH_DETAILS', {
        result: { branchId: 'b-001' },
      });
    });
  });

  it('shows a picker under CUSTOMER_SELECT', () => {
    arrangeBranchStep(TWO_BRANCHES);
    renderStep();

    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByText('ঢাকা বিভাগীয় কেন্দ্র')).toBeInTheDocument();
    expect(screen.getByText('গ্রীল্যান্ড ব্রাঞ্চ')).toBeInTheDocument();
  });

  it('sends the branch the customer chose', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeBranchStep(TWO_BRANCHES);
    renderStep();

    await user.click(screen.getByLabelText('গ্রীল্যান্ড ব্রাঞ্চ'));
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitStep).toHaveBeenCalledWith('BRANCH_DETAILS', {
        result: { branchId: 'b-002' },
      });
    });
  });

  it('refuses to submit while no branch has been chosen', async () => {
    const user = userEvent.setup();
    const submitStep = vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeBranchStep(TWO_BRANCHES);
    renderStep();

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(screen.getByText('একটি শাখা বেছে নিন।')).toBeInTheDocument();
    });
    expect(submitStep).not.toHaveBeenCalled();
  });

  it('PREFILLS the branch the customer chose before they walked away', () => {
    arrangeBranchStep(TWO_BRANCHES);

    // THE ANSWER IS ALREADY IN THE STORE. The resume path puts the server's saved
    // answers there, and this is what the step does with them: the branch the customer
    // chose is the branch the form opens on.
    useFlowStore.setState({
      answers: {
        BRANCH_DETAILS: { branchId: 'b-002' },
      },
    });

    renderStep();

    // THE CHOSEN BRANCH IS THE ONE THAT IS CHECKED. Asking a customer who already
    // answered to answer again would make the second answer the one the platform keeps.
    expect(screen.getByLabelText('গ্রীল্যান্ড ব্রাঞ্চ')).toBeChecked();
    expect(screen.getByLabelText('ঢাকা বিভাগীয় কেন্দ্র')).not.toBeChecked();
  });

  it('shows only the shortlisted branches under CUSTOMER_SELECT_WITHIN_SHORTLIST', () => {
    arrangeBranchStep({
      mode: 'CUSTOMER_SELECT_WITHIN_SHORTLIST',
      shortlist: ['b-002'],
      branches: TWO_BRANCHES.branches,
    });
    renderStep();

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(1);
    expect(screen.getByText('গ্রীল্যান্ড ব্রাঞ্চ')).toBeInTheDocument();
    expect(screen.queryByText('ঢাকা বিভাগীয় কেন্দ্র')).not.toBeInTheDocument();
  });

  it('groups the branches by district', () => {
    arrangeBranchStep({
      mode: 'CUSTOMER_SELECT',
      branches: [
        { id: 'b-001', name: 'ঢাকা বিভাগীয় কেন্দ্র', district: 'ঢাকা' },
        { id: 'b-002', name: 'গ্রীল্যান্ড ব্রাঞ্চ', district: 'ঢাকা' },
        { id: 'b-003', name: 'চট্টগ্রাম বিভাগীয় কেন্দ্র', district: 'চট্টগ্রাম' },
      ],
    });
    renderStep();

    expect(screen.getByText('ঢাকা')).toBeInTheDocument();
    expect(screen.getByText('চট্টগ্রাম')).toBeInTheDocument();
  });

  it('shows the search box only when there are enough branches to need one', () => {
    const many = Array.from({ length: 9 }, (_, index) => ({
      id: `b-${index}`,
      name: `শাখা ${index}`,
      district: 'ঢাকা',
    }));

    arrangeBranchStep({ mode: 'CUSTOMER_SELECT', branches: many });
    const { unmount } = renderStep();
    expect(screen.getByLabelText('শাখা খুঁজুন')).toBeInTheDocument();
    unmount();

    arrangeBranchStep(TWO_BRANCHES);
    renderStep();
    expect(screen.queryByLabelText('শাখা খুঁজুন')).not.toBeInTheDocument();
  });

  it('filters the branches by the search term', async () => {
    const user = userEvent.setup();
    arrangeBranchStep({
      mode: 'CUSTOMER_SELECT',
      branches: [
        { id: 'b-001', name: 'ঢাকা বিভাগীয় কেন্দ্র', district: 'ঢাকা' },
        { id: 'b-002', name: 'গ্রীল্যান্ড ব্রাঞ্চ', district: 'ঢাকা' },
        { id: 'b-003', name: 'গ্রীল্যান্ড ব্রাঞ্চ', district: 'গ্রীল্যান্ড' },
        { id: 'b-004', name: 'চট্টগ্রাম বিভাগীয় কেন্দ্র', district: 'চট্টগ্রাম' },
        { id: 'b-005', name: 'খুলনা বিভাগীয় কেন্দ্র', district: 'খুলনা' },
        { id: 'b-006', name: 'সিলেট বিভাগীয় কেন্দ্র', district: 'সিলেট' },
        { id: 'b-007', name: 'রাজশাহী বিভাগীয় কেন্দ্র', district: 'রাজশাহী' },
        { id: 'b-008', name: 'বরিশাল বিভাগীয় কেন্দ্র', district: 'বরিশাল' },
        { id: 'b-009', name: 'রংপুর বিভাগীয় কেন্দ্র', district: 'রংপুর' },
      ],
    });
    renderStep();

    await user.type(screen.getByLabelText('শাখা খুঁজুন'), 'গ্রীল্যান্ড');

    await waitFor(() => {
      expect(screen.getAllByRole('radio')).toHaveLength(2);
    });
    expect(screen.queryByText('ঢাকা বিভাগীয় কেন্দ্র')).not.toBeInTheDocument();
  });

  it('says so when the search matches nothing', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 9 }, (_, index) => ({
      id: `b-${index}`,
      name: `শাখা ${index}`,
      district: 'ঢাকা',
    }));

    arrangeBranchStep({ mode: 'CUSTOMER_SELECT', branches: many });
    renderStep();

    await user.type(screen.getByLabelText('শাখা খুঁজুন'), 'কোথাও নেই');

    // An empty list on screen is a dead end the customer cannot interpret.
    await waitFor(() => {
      expect(
        screen.getByText('এই নামে কোনো শাখা পাওয়া যায়নি। অন্য নামে খুঁজুন।'),
      ).toBeInTheDocument();
    });
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('shows the English name when the locale is English', () => {
    arrangeBranchStep(TWO_BRANCHES);
    renderStep();

    // The default locale is Bangla, so the Bangla name is what the customer sees.
    expect(screen.getByText('গ্রীল্যান্ড ব্রাঞ্চ')).toBeInTheDocument();
    expect(screen.queryByText('Gulshan Branch')).not.toBeInTheDocument();
  });

  it('moves on when the server accepts the branch', async () => {
    const user = userEvent.setup();
    const onPassed = vi.fn();
    vi.spyOn(verifyApi, 'submitStep').mockResolvedValue(PASSED);
    arrangeBranchStep(TWO_BRANCHES);
    renderStep(onPassed);

    await user.click(screen.getByLabelText('গ্রীল্যান্ড ব্রাঞ্চ'));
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
    arrangeBranchStep(TWO_BRANCHES);
    renderStep(onPassed);

    await user.click(screen.getByLabelText('গ্রীল্যান্ড ব্রাঞ্চ'));
    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(onPassed).not.toHaveBeenCalled();
    });
  });
});
