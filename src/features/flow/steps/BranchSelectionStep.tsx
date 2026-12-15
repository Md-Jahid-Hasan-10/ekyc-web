import { useEffect, useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import {
  groupByPlace,
  readBranchMode,
  readBranches,
  readFixedBranch,
  readShortlist,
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
 *
 * <p><strong>AND WHY THE CUSTOMER IS ASKED THREE QUESTIONS AND NOT ONE.</strong> A
 * branch is a PLACE, and a place is a district and a thana. A customer who is asked
 * "which branch?" and shown a flat list of names has to recognise a branch they may
 * never have heard of; a customer who is asked "which district are you in?" and then
 * "which thana?" is asked a question they can answer, and then sees only the bank's
 * branches in that thana. The three answers also have to agree with each other, and
 * the server checks that they do — so the client sends all three.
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

  /**
   * The cascade — the districts, their thanas, and the branches in them.
   *
   * <p><strong>IT IS BUILT FROM THE BRANCHES THE SERVER SENT.</strong> So a district
   * this bank has no branch in is not in it, and a thana of that district in which this
   * bank has no branch is not in it either — the customer is never offered a dead end.
   */
  const districts = useMemo(() => groupByPlace(offered), [offered]);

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
  const savedAnswer = useFlowStore((state) => state.answers['BRANCH_DETAILS']);

  const savedBranchId =
    typeof savedAnswer?.['branchId'] === 'string' ? savedAnswer['branchId'] : '';

  const savedDistrictCode =
    typeof savedAnswer?.['districtCode'] === 'string' ? savedAnswer['districtCode'] : '';

  const savedThanaCode =
    typeof savedAnswer?.['thanaCode'] === 'string' ? savedAnswer['thanaCode'] : '';

  /**
   * The branch the customer saved, looked up in the offered list.
   *
   * <p><strong>NULL MEANS THE SAVED BRANCH IS NOT IN THE LIST.</strong> A branch the
   * bank has closed since the customer chose it is no longer offered — and the customer
   * is told that their saved choice is no longer available, rather than being shown a
   * form with nothing ticked and no explanation.
   */
  const savedBranch = useMemo(
    () => offered.find((branch) => branch.id === savedBranchId) ?? null,
    [offered, savedBranchId],
  );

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

  /**
   * THE SAVED BRANCH IS GONE.
   *
   * <p><strong>THE CUSTOMER IS TOLD, AND MAY CHOOSE ANOTHER.</strong> The bank closed
   * the branch, or moved it, since the customer chose it. The saved choice is still
   * their answer until they make a new one — but it cannot be submitted, because the
   * server refuses a branch the bank no longer takes applications at. So the step says
   * what happened and asks for a new choice.
   */
  const savedBranchGoneNotice =
    savedBranchId !== '' && savedBranch === null ? (
      <div className="notice notice--warning" role="status" aria-live="polite">
        <div className="flex-1">
          <p className="notice__title">{t('flow.branch.savedBranchGoneTitle')}</p>
          <p className="notice__body">{t('flow.branch.savedBranchGoneBody')}</p>
        </div>
      </div>
    ) : null;

  /**
   * The form's three fields — the district, the thana and the branch.
   */
  interface BranchForm {
    districtCode: string;
    thanaCode: string;
    branchId: string;
  }

  const { control, handleSubmit, reset, setValue, watch, formState: { errors } } =
    useForm<BranchForm>({
      defaultValues: {
        districtCode: savedDistrictCode,
        thanaCode: savedThanaCode,
        branchId: savedBranchId,
      },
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
    reset({
      districtCode: savedDistrictCode,
      thanaCode: savedThanaCode,
      branchId: savedBranchId,
    });
  }, [savedDistrictCode, savedThanaCode, savedBranchId, reset]);

  /**
   * The district the customer has chosen, and the thana of it.
   *
   * <p><strong>THE FORM IS WATCHED RATHER THAN READ FROM THE RENDER.</strong> The
   * dropdowns narrow what the next one holds, so the component has to know the current
   * district and thana on every render — and the watch is what tells it.
   */
  const chosenDistrict = watch('districtCode');
  const chosenThana = watch('thanaCode');

  /**
   * The thanas of the chosen district.
   */
  const availableThanas = useMemo(() => {
    const district = districts.find((entry) => entry.code === chosenDistrict);
    return district?.thanas ?? [];
  }, [districts, chosenDistrict]);

  /**
   * The branches of the chosen thana.
   */
  const availableBranches = useMemo(() => {
    const thana = availableThanas.find((entry) => entry.code === chosenThana);
    return thana?.branches ?? [];
  }, [availableThanas, chosenThana]);

  /**
   * Submits the chosen branch, with the district and the thana it is in.
   *
   * <p><strong>ALL THREE GO TOGETHER, BECAUSE THE SERVER CHECKS THAT THEY AGREE.</strong>
   * The customer's answer names a place and the branch names the place it is in, and a
   * branch that is not in the thana the customer named is a case whose branch
   * contradicts its own address. So the client sends the district and the thana the
   * customer chose, and the server refuses a mismatched pair.
   *
   * <p><strong>AND UNDER {@code BANK_FIXED} THERE IS NO FIELD TO READ.</strong> The
   * branch is the server's, so the payload is the fixed branch's id.
   */
  const submitBranch = async (values: BranchForm) => {
    const response = await submit({
      branchId: values.branchId,
      districtCode: values.districtCode,
      thanaCode: values.thanaCode,
    });
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  // --- BANK_FIXED: the branch is the server's, and the customer does not choose.
  //
  // AND THE BRANCH MUST ACTUALLY BE THERE. A bank that says "the branch is ours" and
  // names no branch has not assigned one, and a page that says "Your branch has already
  // been assigned" over an empty box — with a submit button that sends an empty branch
  // id — is a page the customer cannot get past. So when there is no branch to show,
  // the step says the bank has not told us one, and it does not offer a submit that
  // the server will refuse.
  if (mode === 'BANK_FIXED') {
    if (fixedBranch === null) {
      return (
        <StepShell
          stepType="BRANCH_DETAILS"
          index={index}
          total={total}
          error={errorMessage ?? null}
          canGoBack={onBack !== undefined}
          onBack={onBack}
          onCancel={onCancel}
        >
          <p>{t('flow.branch.noBranchAssigned')}</p>
        </StepShell>
      );
    }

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
        onSubmit={() =>
          void submitBranch({
            districtCode: fixedBranch.districtCode ?? '',
            thanaCode: fixedBranch.thanaCode ?? '',
            branchId: fixedBranch.id,
          })
        }
      >
        <p>{t('flow.branch.fixed')}</p>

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
      </StepShell>
    );
  }

  // --- The customer chooses, from the whole list or from a shortlist.
  //
  // AND A BANK WITH NO BRANCHES SAYS SO, RATHER THAN SHOWING AN EMPTY PICKER.
  //
  // A bank that cannot take an application is a fact the customer needs to know, and an
  // empty radio list under a "Choose a branch" heading is not that fact — it looks like
  // a broken page. The server sends an empty list for a bank with no open branches, and
  // the customer is told to contact the bank.
  if (offered.length === 0) {
    return (
      <StepShell
        stepType="BRANCH_DETAILS"
        index={index}
        total={total}
        error={errorMessage ?? null}
        canGoBack={onBack !== undefined}
        onBack={onBack}
        onCancel={onCancel}
      >
        <p>{t('flow.branch.noBranches')}</p>
      </StepShell>
    );
  }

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
      onSubmit={handleSubmit((values) => submitBranch(values))}
    >
      <p>{t('flow.branch.description')}</p>

      {prefillNotice}

      {savedBranchGoneNotice}

      {/*
        THE DISTRICT.

        The customer is asked where they are, and the list is the districts this bank
        has a branch in — so every answer leads to another answer. A district with no
        branch of this bank would be a dead end, and the customer would only find that
        out after choosing it.
      */}
      <div className="field">
        <label className="field__label" htmlFor="branchDistrict">
          {t('flow.branch.district')}
        </label>
        <Controller
          name="districtCode"
          control={control}
          rules={{ required: t('flow.branch.districtRequired') }}
          render={({ field }) => (
            <select
              id="branchDistrict"
              className="field__control"
              value={field.value}
              onBlur={field.onBlur}
              onChange={(event) => {
                field.onChange(event.target.value);
                // CHANGING THE DISTRICT CLEARS THE THANA AND THE BRANCH.
                //
                // The thana belongs to the district, and the branch to the thana. A
                // thana of the old district kept under the new one would be a choice
                // the server refuses, and a branch of the old thana under the new
                // thana would be a branch in a place the customer has left. So all
                // three are cleared together — the district, and the two answers
                // that hang off it.
                setValue('thanaCode', '');
                setValue('branchId', '');
              }}
            >
              <option value="">{t('flow.branch.chooseDistrict')}</option>
              {districts.map((district) => (
                <option key={district.code} value={district.code}>
                  {district.name}
                </option>
              ))}
            </select>
          )}
        />
        {errors['districtCode'] !== undefined &&
          errors['districtCode'].message !== undefined && (
          <p className="field__error" role="alert">
            {errors['districtCode'].message}
          </p>
        )}
      </div>

      {/*
        THE THANA OF THE CHOSEN DISTRICT.

        It is disabled until a district is chosen, and it is emptied when the district
        changes — because the list it holds belongs to the district that was chosen
        and not to the one that was chosen before.
      */}
      <div className="field">
        <label className="field__label" htmlFor="branchThana">
          {t('flow.branch.thana')}
        </label>
        <Controller
          name="thanaCode"
          control={control}
          rules={{ required: t('flow.branch.thanaRequired') }}
          render={({ field }) => (
            <select
              id="branchThana"
              className="field__control"
              disabled={chosenDistrict === ''}
              value={field.value}
              onBlur={field.onBlur}
              onChange={(event) => {
                field.onChange(event.target.value);
                // THE BRANCH BELONGS TO THE THANA, SO IT GOES TOO.
                setValue('branchId', '');
              }}
            >
              <option value="">
                {chosenDistrict === ''
                  ? t('flow.branch.chooseDistrictFirst')
                  : t('flow.branch.chooseThana')}
              </option>
              {availableThanas.map((thana) => (
                <option key={thana.code} value={thana.code}>
                  {thana.name}
                </option>
              ))}
            </select>
          )}
        />
        {errors['thanaCode'] !== undefined &&
          errors['thanaCode'].message !== undefined && (
          <p className="field__error" role="alert">
            {errors['thanaCode'].message}
          </p>
        )}
      </div>

      {/*
        THE BRANCHES OF THE CHOSEN THANA.

        A radio list, not a dropdown: a bank may have several branches in one thana,
        and the customer may want to see the addresses before choosing.

        THE CONTROLLER IS ALWAYS MOUNTED, AND ONLY ITS LIST IS CONDITIONAL. The branch
        field has to be REGISTERED for {@code setValue('branchId', '')} to reach it —
        and a Controller that unmounts with its list takes the field with it, so
        changing the thana would leave the old branch in the form. The form would then
        submit a branch from a thana the customer had already left, and the server
        would refuse the mismatched pair. So the Controller stays, and only the radio
        buttons inside it come and go.
      */}
      <div className="field">
        <span className="field__label">{t('flow.branch.branch')}</span>

        <Controller
          name="branchId"
          control={control}
          rules={{ required: t('flow.branch.required') }}
          render={({ field }) => (
            <>
              {chosenThana === '' ? (
                <p className="field__legend-hint">
                  {t('flow.branch.chooseThanaFirst')}
                </p>
              ) : availableBranches.length === 0 ? (
                <p className="field__legend-hint">{t('flow.branch.noBranches')}</p>
              ) : (
                availableBranches.map((branch) => (
                  <label className="field__radio" key={branch.id}>
                    <input
                      id={`branch-${branch.id}`}
                      name={field.name}
                      type="radio"
                      value={branch.id}
                      checked={field.value === branch.id}
                      onChange={() => field.onChange(branch.id)}
                      onBlur={field.onBlur}
                      ref={branch === availableBranches[0] ? field.ref : undefined}
                    />
                    <BranchLabel branch={branch} />
                  </label>
                ))
              )}
            </>
          )}
        />

        {errors['branchId'] !== undefined && errors['branchId'].message !== undefined && (
          <p className="field__error" role="alert">
            {errors['branchId'].message}
          </p>
        )}
      </div>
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

  const name =
    locale === 'en' && branch.nameEn !== undefined && branch.nameEn !== ''
      ? branch.nameEn
      : branch.name;

  // THE ADDRESS IS SHOWN BESIDE THE NAME, WHEN THERE IS ONE. The customer is being
  // asked to say where they are going, and the street address is the thing they can
  // check it against.
  if (branch.address === undefined || branch.address === '') {
    return <span>{name}</span>;
  }

  return (
    <span>
      {name}
      <span className="block text-xs text-ink-500">{branch.address}</span>
    </span>
  );
}
