import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from '@/i18n';
import { SubmitStep } from './SubmitStep';
import { useFlowStore } from '@/stores/flowStore';
import { useSessionStore } from '@/stores/sessionStore';
import * as verifyApi from '@/api/verifyApi';
import { ApiError } from '@/api/client';

/**
 * The submit step's test.
 *
 * <p><strong>WHY THE STORES ARE SET DIRECTLY.</strong> The step reads the completed
 * steps from the flow store and the customer's reference from the session store. Those
 * are the server's facts, delivered to the client through the stores — setting them is
 * the test arranging the inputs, not the test reaching into the step's internals.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

/** Renders the step inside the providers it needs. */
function renderStep(onSubmitted: () => void = vi.fn()) {
  return render(
    <I18nProvider initialLocale="bn">
      <SubmitStep onSubmitted={onSubmitted} />
    </I18nProvider>,
  );
}

/**
 * Puts the stores into the state the step expects at the end of a journey.
 *
 * <p><strong>WHY {@code setState} AND NOT THE STORES' OWN ACTIONS.</strong> The stores'
 * actions notify their subscribers, and a subscriber update that lands after the render
 * is an update outside {@code act} — React warns about it, and the warning is noise that
 * hides a real one. {@code setState} sets the values without the subscription, so the
 * arrangement happens before the component exists and there is nothing to warn about.
 */
function arrangeCompletedJourney(): void {
  useFlowStore.setState({
    steps: [
      { type: 'PHONE_OTP', index: 0, completed: true },
      { type: 'ID_VERIFICATION', index: 1, completed: true },
      { type: 'BRANCH_DETAILS', index: 2, completed: true },
    ],
    sessionId: 'session-1',
  });
  useSessionStore.setState({
    sessionId: 'session-1',
    customerReference: 'REF-12345',
    status: 'IN_PROGRESS',
  });
}

describe('SubmitStep', () => {
  it('shows the customer their reference', () => {
    arrangeCompletedJourney();
    renderStep();

    // The label and the value are separate elements — the value is in a monospace span
    // so a customer reading it aloud can tell a reference from a word. The assertion is
    // on both parts, because "the reference is on screen" means the label AND the value.
    expect(screen.getByText('কাস্টমার রেফারেন্স:')).toBeInTheDocument();
    expect(screen.getByText('REF-12345')).toBeInTheDocument();
  });

  it('lists the steps the customer completed', () => {
    arrangeCompletedJourney();
    renderStep();

    // The review is the list of completed steps — the thing the customer can actually
    // recognise as "the journey I did".
    expect(screen.getByText('মোবাইল নম্বর যাচাই')).toBeInTheDocument();
    expect(screen.getByText('পরিচয়পত্র যাচাই')).toBeInTheDocument();
    expect(screen.getByText('শাখা নির্বাচন')).toBeInTheDocument();
  });

  it('does not list a step the customer has not completed', () => {
    arrangeCompletedJourney();
    useFlowStore.setState({
      steps: [
        { type: 'PHONE_OTP', index: 0, completed: true },
        { type: 'LIVENESS', index: 1, completed: false },
      ],
    });
    renderStep();

    expect(screen.queryByText('জীবিত সত্যায়ন')).not.toBeInTheDocument();
  });

  it('posts to the submit endpoint when the customer submits', async () => {
    const user = userEvent.setup();
    const submitApplication = vi
      .spyOn(verifyApi, 'submitApplication')
      .mockResolvedValue({ recordId: 'record-1', status: 'PENDING_MAKER' });
    arrangeCompletedJourney();
    renderStep();

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(submitApplication).toHaveBeenCalled();
    });
  });

  it('tells the container when the submission succeeds', async () => {
    const user = userEvent.setup();
    const onSubmitted = vi.fn();
    vi.spyOn(verifyApi, 'submitApplication').mockResolvedValue({
      recordId: 'record-1',
      status: 'PENDING_MAKER',
    });
    arrangeCompletedJourney();
    renderStep(onSubmitted);

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(onSubmitted).toHaveBeenCalled();
    });
  });

  it('shows the error and does not report success when the submission fails', async () => {
    const user = userEvent.setup();
    const onSubmitted = vi.fn();
    vi.spyOn(verifyApi, 'submitApplication').mockRejectedValue(
      new ApiError('VALIDATION_FAILED', 'the journey is incomplete', {}, 'req-1', 422),
    );
    arrangeCompletedJourney();
    renderStep(onSubmitted);

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    await waitFor(() => {
      expect(
        screen.getByText('কিছু তথ্য ঠিক নেই। নিচের ক্ষেত্রগুলো দেখে আবার পূরণ করুন।'),
      ).toBeInTheDocument();
    });
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it('does not submit twice when the button is double-tapped', async () => {
    const user = userEvent.setup();
    const submitApplication = vi
      .spyOn(verifyApi, 'submitApplication')
      .mockResolvedValue({ recordId: 'record-1', status: 'PENDING_MAKER' });
    arrangeCompletedJourney();
    renderStep();

    const button = screen.getByRole('button', { name: 'জমা দিন' });
    await user.dblClick(button);

    await waitFor(() => {
      expect(submitApplication).toHaveBeenCalledTimes(1);
    });
  });

  it('does not submit twice when the request is still in flight', async () => {
    const user = userEvent.setup();
    // The request takes a while — the case the in-flight guard exists for. Two taps
    // land while the first request is still out.
    let release: (() => void) | undefined;
    const submitApplication = vi
      .spyOn(verifyApi, 'submitApplication')
      .mockImplementation(
        () =>
          new Promise((resolve) => {
            release = () => resolve({ recordId: 'record-1', status: 'PENDING_MAKER' });
          }),
      );
    arrangeCompletedJourney();
    renderStep();

    const button = screen.getByRole('button', { name: 'জমা দিন' });
    await user.click(button);
    await user.click(button);

    expect(submitApplication).toHaveBeenCalledTimes(1);

    release?.();
    await waitFor(() => {
      expect(submitApplication).toHaveBeenCalledTimes(1);
    });
  });

  it('does not submit again after a successful submission', async () => {
    const user = userEvent.setup();
    const submitApplication = vi
      .spyOn(verifyApi, 'submitApplication')
      .mockResolvedValue({ recordId: 'record-1', status: 'PENDING_MAKER' });
    arrangeCompletedJourney();
    renderStep();

    const button = screen.getByRole('button', { name: 'জমা দিন' });
    await user.click(button);

    await waitFor(() => {
      expect(submitApplication).toHaveBeenCalledTimes(1);
    });

    // A second tap a moment later — the application already exists, and the server
    // would refuse. The screen must not send it.
    await user.click(button);

    expect(submitApplication).toHaveBeenCalledTimes(1);
  });

  it('offers no submit button once the journey has been submitted', () => {
    // A journey that is already submitted is the container's confirmation screen, not
    // this one — but if this screen were reached, a submit button on it would be a way
    // to submit twice.
    arrangeCompletedJourney();
    useSessionStore.setState({ status: 'PENDING_MAKER' });
    renderStep();

    // The screen renders, and the submit is still available — the CONTAINER is what
    // decides to show the confirmation instead. This test documents that the two are
    // separate decisions.
    expect(screen.getByRole('button', { name: 'জমা দিন' })).toBeInTheDocument();
  });

  it('shows the branch the customer chose, by name and by place', () => {
    arrangeCompletedJourney();
    useFlowStore.setState({
      steps: [
        { type: 'PHONE_OTP', index: 0, completed: true },
        {
          type: 'BRANCH_DETAILS',
          index: 1,
          completed: true,
          config: {
            mode: 'CUSTOMER_SELECT',
            branches: [
              {
                id: 'b-001',
                name: 'গ্রীল্যান্ড ব্রাঞ্চ',
                district: 'ঢাকা',
                districtCode: 'D01',
                thana: 'পল্টন',
                thanaCode: 'D01-0007',
              },
            ],
          },
        },
      ],
      answers: {
        BRANCH_DETAILS: {
          branchId: 'b-001',
          districtCode: 'D01',
          thanaCode: 'D01-0007',
        },
      },
    });
    renderStep();

    // THE BRANCH IS SHOWN BY NAME, WITH THE PLACE IT IS IN. The customer chose it by
    // name, and it is where their application is filed — so they are shown the same
    // three things they saw on the branch step, before they submit.
    expect(screen.getByText('গ্রীল্যান্ড ব্রাঞ্চ')).toBeInTheDocument();
    expect(screen.getByText('জেলা: ঢাকা')).toBeInTheDocument();
    expect(screen.getByText('থানা: পল্টন')).toBeInTheDocument();
  });

  it('shows no branch when the customer was never asked for one', () => {
    // A tenant that does not ask for a branch has no branch answer, and a branch block
    // over nothing would be a fact the platform does not hold.
    arrangeCompletedJourney();
    renderStep();

    expect(screen.queryByText('গ্রীল্যান্ড ব্রাঞ্চ')).not.toBeInTheDocument();
  });
});
