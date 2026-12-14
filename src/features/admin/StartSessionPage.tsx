import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import { createKycSession, type CreatedSessionLink } from '@/features/admin/adminApi';
import { listBranches } from '@/features/admin/branchesApi';
import { ErrorNotice } from '@/components/ErrorNotice';

/**
 * THE TENANT ADMINISTRATOR'S "START SESSION" PAGE.
 *
 * <p><strong>THE ADMINISTRATOR STARTS THE JOURNEY, AND THE CUSTOMER ONLY FOLLOWS THE
 * LINK.</strong> There is no public way for a customer to start a verification, because
 * "which bank are you applying to?" is not a question a customer can answer for the
 * bank. The bank's administrator knows which customer called and which file they are
 * talking about, so the administrator opens the journey and sends the link.
 *
 * <p><strong>THE LINK IS THE ONLY THING THE CUSTOMER NEEDS, AND THE PAGE SAYS SO.</strong>
 * A bank sends this link over SMS, over WhatsApp, or hands it over on paper. The customer
 * opens it and the journey begins at step one, with the bank's own enabled steps. The note
 * under the button says exactly this, so an administrator who is about to paste the link
 * into a group chat knows what they are handing over.
 *
 * <p><strong>THE REFERENCE IS OPTIONAL, AND THE PLATFORM MINTS ONE WHEN IT IS LEFT
 * BLANK.</strong> A bank that keeps its own file references types one in — and then the
 * bank's reference is what the case shows. A bank that does not gets a generated one, and
 * the page shows it, because the reference is what a support question will quote.
 *
 * <p><strong>EVERY CLICK MAKES A NEW SESSION AND A NEW LINK.</strong> The button does not
 * disable itself after a creation, because the administrator's next customer is a
 * different person and a stale link must not be re-sent.
 *
 * <p><strong>AND THE LINK IS SHOWN, NOT COPIED FOR THEM.</strong> The page shows the URL
 * in full, because a truncated link is a broken link. The administrator copies it with
 * one click, or opens it in a new tab to see what the customer will see.
 */
export function StartSessionPage() {
  const { t } = useTranslation();

  /**
   * The reference the administrator typed, or an empty string.
   *
   * <p><strong>IT IS A STRING AND NOT A NULLABLE FIELD.</strong> An empty string and an
   * absent reference mean the same thing — "you did not type one" — and the server mints
   * one in both cases. Keeping it a string means the input is a controlled field and the
   * button's disabled state does not depend on a null check.
   */
  const [reference, setReference] = useState('');

  /**
   * The link that was just created.
   *
   * <p><strong>IT IS PAGE STATE AND NOT THE MUTATION'S DATA.</strong> The mutation's data
   * survives a re-render, but the mutation is reset when the administrator starts typing
   * again — so a link would vanish from under the administrator's cursor the moment they
   * touched the reference field. The link lives in its own state and stays put until the
   * next creation replaces it.
   */
  const [created, setCreated] = useState<CreatedSessionLink | null>(null);

  const create = useMutation({
    mutationFn: () =>
      createKycSession(reference.trim() === '' ? null : reference.trim()),
    onSuccess: (result) => {
      setCreated(result);
    },
  });

  /**
   * The bank's own branches, read to answer ONE question: can this bank offer a
   * customer a branch at all?
   *
   * <p><strong>THE BRANCH LIST IS READ HERE BECAUSE THE CUSTOMER WILL ASK FOR A
   * BRANCH.</strong> The customer's journey asks which district and which thana, so a
   * bank whose every branch is closed or has no place cannot offer one — and the
   * administrator is about to hand a customer a link that will run into that. Telling
   * them here, before the link is made, is the difference between a fixable minute and a
   * support ticket.
   *
   * <p><strong>AND THE ANSWER IS NOT "HAS THE BANK ANY BRANCHES".</strong> It is "has the
   * bank any branch the customer can actually be offered" — so a branch with no district
   * and no thana does not count, because it is in no cascade and cannot be picked.
   */
  const branches = useQuery({
    queryKey: ['tenant', 'branches'],
    queryFn: () => listBranches(),
  });

  const hasOfferableBranch = (branches.data ?? []).some(
    (branch) =>
      branch.status === 'ACTIVE' &&
      branch.districtCode !== null &&
      branch.districtCode !== '' &&
      branch.thanaCode !== null &&
      branch.thanaCode !== '',
  );

  /**
   * Whether the link has been copied.
   *
   * <p><strong>IT RESETS ITSELF AFTER A MOMENT.</strong> A "Copied" label that never goes
   * away is a label that stops meaning anything — the administrator cannot tell whether
   * the last copy worked. So it clears itself and the button returns to its normal
   * label.
   */
  const [copied, setCopied] = useState(false);

  async function copyLink(): Promise<void> {
    if (created === null) {
      return;
    }

    try {
      await navigator.clipboard.writeText(created.handoffUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // THE CLIPBOARD IS NOT ALWAYS AVAILABLE — a browser may refuse the permission, and
      // an insecure origin has no clipboard at all. The link is on the page and can be
      // selected by hand, so a failure here is not a failure of the page.
      setCopied(false);
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      {create.error ? (
        <ErrorNotice error={create.error} title={t('admin.startSession.createFailed')} />
      ) : null}

      {/*
        THE BANK HAS NO BRANCH THE CUSTOMER CAN PICK, AND THE ADMINISTRATOR IS TOLD
        BEFORE THE LINK IS MADE.

        The button is not disabled — the administrator may still want a link, and the
        journey's own steps decide what the customer is asked. But the link is about
        to be handed to a real person, and the one thing that will stop them is the
        branch step. So the message is here, where the link is made.
      */}
      {branches.isSuccess && !hasOfferableBranch ? (
        <div className="notice notice--warning" role="status">
          <div className="flex-1">
            <p className="notice__title">{t('admin.branches.noOfferableTitle')}</p>
            <p className="notice__body">{t('admin.startSession.noBranchWarning')}</p>
          </div>
        </div>
      ) : null}

      <section className="card">
        <div className="card__body">
          <h2 className="card__title">{t('admin.startSession.heading')}</h2>
          <p className="mt-1 text-sm text-ink-600">{t('admin.startSession.intro')}</p>
        </div>

        <div className="card__body border-t border-ink-200">
          <div className="field">
            <label className="field__label" htmlFor="customer-reference">
              {t('admin.startSession.reference')}
            </label>
            <input
              id="customer-reference"
              className="field__control"
              type="text"
              maxLength={200}
              autoComplete="off"
              placeholder={t('admin.startSession.referencePlaceholder')}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
            <p className="field__note">{t('admin.startSession.referenceNote')}</p>
          </div>
        </div>

        <div className="card__body flex flex-wrap items-center gap-3 border-t border-ink-200">
          <button
            type="button"
            className="btn btn--primary"
            disabled={create.isPending}
            onClick={() => {
              create.reset();
              setCreated(null);
              create.mutate();
            }}
          >
            {create.isPending ? t('app.loading') : t('admin.startSession.create')}
          </button>

          <p className="text-sm text-ink-600">{t('admin.startSession.sendNote')}</p>
        </div>
      </section>

      {created !== null ? (
        <section className="card" aria-live="polite">
          <div className="card__body">
            <h2 className="card__title">{t('admin.startSession.linkHeading')}</h2>
            <p className="mt-1 text-sm text-ink-600">{t('admin.startSession.linkNote')}</p>

            <dl className="mt-4 flex flex-col gap-3">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">
                  {t('admin.startSession.link')}
                </dt>
                <dd className="mt-1">
                  <code className="block break-all rounded-lg bg-ink-100 px-3 py-2 text-sm text-ink-900">
                    {created.handoffUrl}
                  </code>
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">
                  {t('admin.startSession.reference')}
                </dt>
                <dd className="mt-1 text-sm text-ink-900">{created.customerReference}</dd>
              </div>

              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">
                  {t('admin.startSession.expires')}
                </dt>
                <dd className="mt-1 text-sm text-ink-900">
                  {new Date(created.expiresAt).toLocaleString()}
                </dd>
              </div>
            </dl>
          </div>

          <div className="card__body flex flex-wrap items-center gap-3 border-t border-ink-200">
            <button type="button" className="btn btn--secondary" onClick={() => void copyLink()}>
              {copied ? t('admin.startSession.copied') : t('admin.startSession.copy')}
            </button>

            <a
              className="btn btn--secondary"
              href={created.handoffUrl}
              target="_blank"
              rel="noreferrer"
            >
              {t('admin.startSession.open')}
            </a>
          </div>
        </section>
      ) : null}
    </div>
  );
}

export default StartSessionPage;
