import { useEffect, useMemo, useState } from 'react';

import { useTranslation } from '@/i18n';
import { useStep } from '@/hooks/useStep';
import { useFlowStore } from '@/stores/flowStore';
import type { StepComponentProps } from '../stepRegistry';
import { StepShell } from '../StepShell';
import {
  emptyNominee,
  isUnderAge,
  readFieldErrors,
  readNominees,
  totalShare,
  type Nominee,
} from './accountSteps';

/**
 * The {@code NOMINEE_INFORMATION} step — the people the customer nominates.
 *
 * <p><strong>WHY THE FORM IS A LIST AND NOT A FIXED SET OF FIELDS.</strong> A customer
 * may nominate one person or four, and the number is theirs. So the step holds a list,
 * the customer adds to it and removes from it, and the list is what is submitted.
 *
 * <p><strong>WHY THE RUNNING TOTAL IS SHOWN WHILE THE CUSTOMER IS STILL TYPING.</strong>
 * The shares must add up to one hundred, and a customer who cannot see the total has no
 * way to know whether they are two per cent short. The total is shown after every
 * change, so the customer can adjust before submitting rather than after being refused.
 *
 * <p><strong>AND WHY THE TOTAL IS NOT ENOUGH ON ITS OWN.</strong> The client shows the
 * running total as a convenience, but the server decides whether the nomination is
 * acceptable. A client that accepted any total would let a customer submit a nomination
 * the bank cannot pay out on — so the client refuses the same totals the server does,
 * and the server refuses them again.
 */
export function NomineeInformationStep({
  index,
  total,
  onPassed,
  onBack,
  onCancel,
}: StepComponentProps) {
  const { t, numeral } = useTranslation();
  const { config, submit, isSubmitting, error, errorMessage } = useStep('NOMINEE_INFORMATION');

  const minimumNominees = useMemo(() => {
    const value = config?.['minimumNominees'];
    return typeof value === 'number' && Number.isFinite(value) ? value : 1;
  }, [config]);

  const maximumNominees = useMemo(() => {
    const value = config?.['maximumNominees'];
    return typeof value === 'number' && Number.isFinite(value) ? value : 4;
  }, [config]);

  const requiredTotal = useMemo(() => {
    // THE KEY IS THE CONFIGURATION'S OWN NAME — the one the seeder and the bank write.
    // A different name here would read as absent and fall back to 100 — which happens
    // to be right, so the defect would be invisible for the default bank and wrong for
    // every bank that configured something else.
    const value = config?.['totalSharePercentage'];
    return typeof value === 'number' && Number.isFinite(value) ? value : 100;
  }, [config]);

  const guardianAge = useMemo(() => {
    const value = config?.['guardianAge'];
    return typeof value === 'number' && Number.isFinite(value) ? value : 18;
  }, [config]);

  const savedAnswer = useFlowStore((state) => state.answers['NOMINEE_INFORMATION']);

  const savedNominees = useMemo(() => readNominees(savedAnswer), [savedAnswer]);

  /**
   * The nominees as the form holds them.
   *
   * <p><strong>WHY THE LIST IS STATE AND NOT A FORM.</strong> A react-hook-form form
   * holds a flat map of field names to values, and a list of nominees is not that — it
   * is a list of records, each with its own fields. A form would have to flatten the
   * list into indexed field names, and the indices would have to be renumbered every
   * time a nominee is removed. So the list is the component's own state, and the form
   * is not used for it.
   *
   * <p><strong>AND WHY THE LIST STARTS WITH THE MINIMUM.</strong> The bank requires at
   * least one nominee, so the step opens with one — an empty list would open the step
   * already in error, with a red message and nothing to fix. The customer's first
   * screen of a step should not be a complaint about it.
   */
  const [nominees, setNominees] = useState<Nominee[]>(() =>
    savedNominees.length > 0
      ? savedNominees
      : Array.from({ length: Math.max(minimumNominees, 1) }, emptyNominee),
  );

  /**
   * The form is RE-SEEDED when the saved answers change.
   *
   * <p><strong>AND THE SEED IS NOT REPLACED BY AN EMPTY LIST.</strong> A customer who
   * removes every nominee and then revisits the step must not have one silently put
   * back — but a customer who has NEVER answered must not find it empty either. So the
   * seed is the minimum, and it is applied only when there is nothing saved at all.
   */
  useEffect(() => {
    setNominees(
      savedNominees.length > 0
        ? savedNominees
        : Array.from({ length: Math.max(minimumNominees, 1) }, emptyNominee),
    );
  }, [savedNominees, minimumNominees]);

  const serverErrors = readFieldErrors(error?.details);

  const shareTotal = totalShare(nominees);
  const totalIsRight = shareTotal === requiredTotal;

  const updateNominee = (index: number, changes: Partial<Nominee>) => {
    setNominees((current) =>
      current.map((nominee, position) =>
        position === index ? { ...nominee, ...changes } : nominee,
      ),
    );
  };

  const addNominee = () => {
    setNominees((current) => (current.length >= maximumNominees ? current : [...current, emptyNominee()]));
  };

  const removeNominee = (index: number) => {
    setNominees((current) => current.filter((_, position) => position !== index));
  };

  /**
   * The client's own refusal of a nomination that cannot be accepted.
   *
   * <p>The server refuses the same things, so the customer is not told a nomination is
   * acceptable and then have it refused. But the client's refusal happens FIRST and
   * names the field, so the customer is not left with a round trip to find out.
   */
  const localError = (): string | null => {
    if (nominees.length < minimumNominees) {
      return t('flow.account.nominee.minimum', { count: numeral(minimumNominees) });
    }
    if (nominees.length > maximumNominees) {
      return t('flow.account.nominee.maximum', { count: numeral(maximumNominees) });
    }
    if (!totalIsRight) {
      return t('flow.account.nominee.totalMismatch', {
        total: numeral(shareTotal),
        required: numeral(requiredTotal),
      });
    }
    for (const nominee of nominees) {
      if (isUnderAge(nominee.dateOfBirth, guardianAge, new Date())) {
        if (nominee.guardianName.trim() === '' || nominee.guardianRelationship.trim() === '') {
          return t('flow.account.nominee.guardianRequired');
        }
      }
    }
    return null;
  };

  const submitNominees = async () => {
    const refusal = localError();
    if (refusal !== null) {
      return;
    }

    const payload = {
      nominees: nominees.map((nominee) => ({
        ...nominee,
        sharePercentage: Number(nominee.sharePercentage),
      })),
    };

    const response = await submit(payload);
    if (response !== null && (response.passed || response.alreadyCompleted === true)) {
      onPassed();
    }
  };

  return (
    <StepShell
      stepType="NOMINEE_INFORMATION"
      index={index}
      total={total}
      error={errorMessage ?? null}
      canGoBack={onBack !== undefined}
      onBack={onBack}
      onCancel={onCancel}
      submitLabel={t('flow.account.next')}
      busy={isSubmitting}
      onSubmit={() => void submitNominees()}
    >
      <p>
        {t('flow.account.nominee.description', { required: numeral(requiredTotal) })}
      </p>

      {savedNominees.length > 0 ? (
        <div className="notice notice--info" role="status" aria-live="polite">
          <div className="flex-1">
            <p className="notice__body">{t('flow.navigation.savedAnswerRestored')}</p>
          </div>
        </div>
      ) : null}

      {nominees.map((nominee, index) => (
        <NomineeCard
          key={index}
          nominee={nominee}
          index={index}
          guardianAge={guardianAge}
          serverErrors={serverErrors}
          t={t}
          onChange={(changes) => updateNominee(index, changes)}
          onRemove={() => removeNominee(index)}
          canRemove={nominees.length > minimumNominees}
        />
      ))}

      {/*
        THE RUNNING TOTAL.

        The customer sees the sum after every change, and the sum is compared with what
        the bank requires — so the customer knows whether they are done before they
        submit, not after.
      */}
      <div
        className={`notice ${totalIsRight ? 'notice--success' : 'notice--warning'}`}
        role="status"
        aria-live="polite"
        data-testid="nominee-share-total"
      >
        <div className="flex-1">
          <p className="notice__title">
            {t('flow.account.nominee.total', {
              total: numeral(shareTotal),
              required: numeral(requiredTotal),
            })}
          </p>
          {!totalIsRight ? (
            <p className="notice__body">
              {t('flow.account.nominee.totalHint', { required: numeral(requiredTotal) })}
            </p>
          ) : null}
        </div>
      </div>

      {localError() !== null ? (
        <p className="field__error" role="alert">
          {localError()}
        </p>
      ) : null}

      {serverErrors['nominees'] !== undefined ? (
        <p className="field__error" role="alert">
          {serverErrors['nominees']}
        </p>
      ) : null}

      {nominees.length < maximumNominees ? (
        <button type="button" className="btn btn--secondary btn--block" onClick={addNominee}>
          {t('flow.account.nominee.add')}
        </button>
      ) : null}
    </StepShell>
  );
}

/**
 * The props one nominee's card needs.
 */
interface NomineeCardProps {
  /** The nominee. */
  nominee: Nominee;
  /** Which nominee this is, for the label. */
  index: number;
  /** The age at which a guardian is required. */
  guardianAge: number;
  /** The server's field errors. */
  serverErrors: Record<string, string>;
  /** The translation function. */
  t: (key: string, params?: Record<string, string | number>) => string;
  /** Called when a field changes. */
  onChange: (changes: Partial<Nominee>) => void;
  /** Called when the customer removes this nominee. */
  onRemove: () => void;
  /** Whether the customer may remove this nominee. */
  canRemove: boolean;
}

/**
 * One nominee's fields.
 */
function NomineeCard({
  nominee,
  index,
  guardianAge,
  serverErrors,
  t,
  onChange,
  onRemove,
  canRemove,
}: NomineeCardProps) {
  const isMinor = isUnderAge(nominee.dateOfBirth, guardianAge, new Date());

  const field = (
    name: keyof Nominee,
    label: string,
    type: string,
    required: boolean,
  ) => (
    <div className="field" data-field-name={`${name}-${index}`}>
      <label className="field__label" htmlFor={`nominee-${index}-${name}`}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <input
        id={`nominee-${index}-${name}`}
        name={`nominee-${index}-${name}`}
        type={type}
        className="field__control"
        aria-invalid={serverErrors[`${name}-${index}`] !== undefined}
        value={nominee[name]}
        onChange={(event) => onChange({ [name]: event.target.value } as Partial<Nominee>)}
      />
      {serverErrors[`${name}-${index}`] !== undefined ? (
        <p className="field__error" role="alert">
          {serverErrors[`${name}-${index}`]}
        </p>
      ) : null}
    </div>
  );

  return (
    <fieldset className="card card__body" data-testid={`nominee-${index}`}>
      <legend className="card__title">{t('flow.account.nominee.title', { index: index + 1 })}</legend>

      {field('fullName', t('flow.account.nominee.fullName'), 'text', true)}
      {field('relationship', t('flow.account.nominee.relationship'), 'text', true)}
      {field('dateOfBirth', t('flow.account.nominee.dateOfBirth'), 'date', true)}
      {field(
        'nidOrBirthCertificateNo',
        t('flow.account.nominee.nidOrBirthCertificateNo'),
        'text',
        true,
      )}
      {field('address', t('flow.account.nominee.address'), 'text', true)}
      {field('sharePercentage', t('flow.account.nominee.sharePercentage'), 'number', true)}

      {/*
        THE GUARDIAN'S FIELDS APPEAR ONLY FOR A NOMINEE UNDER THE AGE.

        The fields are shown when they are needed, so a customer naming an adult does
        not have to wonder what a guardian is. The server still requires them, and the
        client's own check refuses a nomination that is missing them.
      */}
      {isMinor ? (
        <>
          {field('guardianName', t('flow.account.nominee.guardianName'), 'text', true)}
          {field(
            'guardianRelationship',
            t('flow.account.nominee.guardianRelationship'),
            'text',
            true,
          )}
        </>
      ) : null}

      {canRemove ? (
        <button
          type="button"
          className="btn btn--ghost btn--block"
          onClick={onRemove}
        >
          {t('flow.account.nominee.remove')}
        </button>
      ) : null}
    </fieldset>
  );
}
