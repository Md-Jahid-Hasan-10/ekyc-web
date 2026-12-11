import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import {
  readBranchMode,
  readBranches,
  readFixedBranch,
  readShortlist,
  searchBranches,
  selectableBranches,
  type Branch,
} from '../branchSelection';

/**
 * The {@code BRANCH_DETAILS} step.
 *
 * <p><strong>WHY THE MODE DECIDES WHETHER THERE IS A PICKER AT ALL.</strong> Under
 * {@code BANK_FIXED} the branch is bound at session creation and immutable after
 * that — the PRD says so explicitly. So the customer does not choose: the branch is
 * server-populated, and the client shows it as read-only. A picker under this mode
 * would collect an answer the server discards, and the customer would believe they
 * had chosen.
 *
 * <p><strong>WHY THE MODE IS NEVER GUESSED.</strong> It is read from the step's
 * config, which the server fills. See {@code branchSelection.ts} for what happens
 * when the server sends a mode this client does not recognise — it falls back to
 * the mode where the customer does not choose, because that is the one where a
 * mistake is visible rather than silent.
 *
 * <p><strong>WHY THE BRANCH LIST IS SERVER-POPULATED.</strong> The branches are the
 * bank's, and they change. A hardcoded list would go stale the day a branch
 * closed, and a customer could not file their application there.
 */
export function BranchSelectionStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t } = useTranslation();
  const { config, submit, isSubmitting, errorMessage } = useStep('BRANCH_DETAILS');

  const mode = useMemo(() => readBranchMode(config), [config]);
  const branches = useMemo(() => readBranches(config), [config]);
  const shortlist = useMemo(() => readShortlist(config), [config]);
  const fixedBranch = useMemo(() => readFixedBranch(config), [config]);

  const offered = useMemo(
    () => selectableBranches(mode, branches, shortlist),
    [mode, branches, shortlist],
  );

  const [searchTerm, setSearchTerm] = useState('');

  /**
   * The branch the customer already chose, if they chose one before.
   *
   * <p><strong>WHY THE FORM IS PREFILLED FROM THE STORE.</strong> A customer who
   * comes back to an unfinished journey has already chosen a branch, and the server
   * kept their answer. Asking them to choose it again would be asking a question
   * they have already answered, and the answer they give the second time would be
   * the second answer the platform holds for that step. So the saved branch is read
   * out of the store and used as the form's starting value.
   *
   * <p><strong>AND WHY IT IS READ FROM THE STORE RATHER THAN FROM A PROP.</strong> The
   * store is where both writers put their answers — the submit path and the resume
   * path — and the component is rendered by the registry, which has no answer-shaped
   * props to pass.
   */
  const savedBranchId = useFlowStore((state) => {
    const answer = state.answers['BRANCH_DETAILS'];
    const branchId = answer?.['branchId'];
    return typeof branchId === 'string' ? branchId : '';
  });

  /**
   * The prefill notice.
   *
   * <p><strong>WHY THE CUSTOMER IS TOLD THEIR ANSWER CAME BACK.</strong> A customer
   * who pressed Back sees a radio button already ticked. They did not tick it this
   * time, and a form that appears to have filled itself in is unsettling. So the step
   * says what happened — their earlier answer is here, and they may change it.
   */
  const prefillNotice =
    savedBranchId !== '' ? (
      <div className="notice notice--info" role="status" aria-live="polite">
        <div className="flex-1">
          <p className="notice__body">{t('flow.navigation.savedAnswerRestored')}</p>
        </div>
      </div>
    ) : null;

  const { control, handleSubmit, reset, formState: { errors } } = useForm<{ branchId: string }>({
    defaultValues: { branchId: savedBranchId },
    mode: 'onChange',
  });

  /**
   * The form is RE-SEEDED when the saved answer changes.
   *
   * <p><strong>WHY THIS IS NEEDED AND NOT JUST {@code defaultValues}.</strong> A form's
   * default values are read ONCE, when the form is created. The customer pressed Back
   * and came back to this step: the component is remounted, so the default is read
   * fresh — but the saved answer can also arrive LATER, when the server's session is
   * read and the store is written. A default value read before that would be empty,
   * and the form would keep it. So the form is explicitly reset whenever the saved
   * answer changes.
   *
   * <p><strong>AND WHY IT IS NOT RESET ON EVERY RENDER.</strong> The saved value is the
   * effect's key, so it runs when the saved value CHANGES and not otherwise. A reset on
   * every render would wipe what the customer is typing the moment they typed it.
   */
  useEffect(() => {
    reset({ branchId: savedBranchId });
  }, [savedBranchId, reset]);

  /**
   * The branches to show, filtered by the search term and grouped by district.
   */
  const grouped = useMemo(() => searchBranches(offered, searchTerm), [offered, searchTerm]);

  /**
   * Submits the chosen branch.
   *
   * <p><strong>WHY THE PAYLOAD IS BUILT HERE AND NOT AT THE CALL SITE.</strong> Under
   * {@code BANK_FIXED} there is no field to read — the branch is the server's — so the
   * payload is the fixed branch's id. Under the other two modes it is whatever the
   * customer chose.
   */
  const submitBranch = async (branchId: string) => {
    const response = await submit({ branchId });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  // --- BANK_FIXED: the branch is the server's, and the customer does not choose.
  if (mode === 'BANK_FIXED') {
    return (
      <StepShell
        stepType="BRANCH_DETAILS"
        index={index}
        total={total}
        error={errorMessage ?? null}
        canGoBack={onBack !== undefined}
        onBack={onBack}
        onCancel={onCancel}
        submitLabel={t('app.submit')}
        busy={isSubmitting}
        onSubmit={() => void submitBranch(fixedBranch?.id ?? '')}
      >
        <p>{t('flow.branch.fixed')}</p>

        {fixedBranch !== null && (
          <div className="field">
            <label className="field__label" htmlFor="branchId">
              {t('flow.branch.select')}
            </label>
            <input
              id="branchId"
              className="field__control"
              type="text"
              value={fixedBranch.name}
              readOnly
            />
          </div>
        )}
      </StepShell>
    );
  }

  // --- The customer chooses, from the whole list or from a shortlist.
  return (
    <StepShell
      stepType="BRANCH_DETAILS"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('app.submit')}
      busy={isSubmitting}
      onSubmit={handleSubmit((values) => submitBranch(values['branchId']))}
    >
      <p>{t('flow.branch.description')}</p>

      {prefillNotice}

      {offered.length > 8 && (
        <div className="field">
          <label className="field__label" htmlFor="branchSearch">
            {t('flow.branch.search')}
          </label>
          <input
            id="branchSearch"
            className="field__control"
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>
      )}

      <Controller
        name="branchId"
        control={control}
        rules={{ required: t('flow.branch.required') }}
        render={({ field }) => (
          <>
            {/*
              A search that matches nothing must SAY so. An empty list on screen is a
              dead end the customer cannot interpret — they typed a branch name and
              the form appears to have stopped working.
            */}
            {grouped.length === 0 && (
              <p className="field__legend-hint">{t('flow.branch.noResults')}</p>
            )}

            {grouped.map((group) => (
              <fieldset className="field" key={group.district}>
                {group.district !== '' && (
                  <legend className="text-sm font-semibold text-ink-800">
                    {group.district}
                  </legend>
                )}
                {group.branches.map((branch) => (
                  <label className="field__radio" key={branch.id}>
                    <input
                      id={`branch-${branch.id}`}
                      name={field.name}
                      type="radio"
                      value={branch.id}
                      checked={field.value === branch.id}
                      onChange={() => field.onChange(branch.id)}
                      onBlur={field.onBlur}
                      ref={branch === group.branches[0] ? field.ref : undefined}
                    />
                    <BranchLabel branch={branch} />
                  </label>
                ))}
              </fieldset>
            ))}
          </>
        )}
      />

      {errors['branchId'] !== undefined && errors['branchId'].message !== undefined && (
        <p className="field__error" role="alert">
          {errors['branchId'].message}
        </p>
      )}
    </StepShell>
  );
}

/**
 * A branch's name, in the customer's language.
 *
 * <p><strong>WHY THE BANLA NAME COMES FIRST.</strong> Bangla is the default locale,
 * and the branch's name is a thing the customer reads on a sign outside the
 * building. The English name is there for the bank's staff and for a customer who
 * has switched to English, so it follows the Bangla one rather than replacing it.
 */
function BranchLabel({ branch }: { branch: Branch }) {
  const { locale } = useTranslation();

  if (locale === 'en' && branch.nameEn !== undefined && branch.nameEn !== '') {
    return <span>{branch.nameEn}</span>;
  }
  return <span>{branch.name}</span>;
}
