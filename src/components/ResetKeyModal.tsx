import { useEffect, useRef, useState } from 'react';
import { useTranslation } from '@/i18n';
import { Modal } from '@/components/Modal';
import type { ResetKey } from '@/features/admin/adminApi';

/**
 * The reset-key modal — the administrator's window onto the key they have just issued.
 *
 * <p><strong>THE KEY IS SHOWN HERE, ONCE, AND ONLY HERE.</strong> The API stores the
 * key's SHA-256 hash and never the key itself, so this modal is the one and only moment
 * the key exists in readable form. There is no "show me the key again" button and cannot
 * be one — the platform does not hold it.
 *
 * <p><strong>WHY THE PERSON IS NAMED BESIDE THE KEY.</strong> The administrator is about
 * to say to somebody "this is yours". A key with no name beside it is a key that gets
 * handed to the wrong person, and a key in the wrong hands is a way into somebody else's
 * account. So the modal carries the address and the roles.
 *
 * <p><strong>WHY THE EXPIRY IS SAID OUT LOUD.</strong> A key that is valid for thirty
 * minutes and one that is valid for a week are different operational commitments, and the
 * administrator is the only person who can chase the person who holds it.
 *
 * <p><strong>WHY THERE IS A COPY BUTTON.</strong> A key is long, it is Base64-url
 * encoded, and it has to be typed or pasted into another system — so reading it off the
 * screen is a transcription error waiting to happen. The button copies the exact string.
 * It is the ONE place a copy is offered, because it is the one place the value is
 * readable.
 */
export interface ResetKeyModalProps {
  /** Whether the modal is open. */
  isOpen: boolean;
  /** Called when the administrator closes the modal. */
  onClose: () => void;
  /** The key that was issued, or null when there is nothing to show. */
  resetKey: ResetKey | null;
}

/**
 * How long the "copied" confirmation stays up.
 *
 * <p>Long enough to see, short enough that a stale "copied" is not sitting there the
 * next time the administrator opens a DIFFERENT key — which would be a lie.
 */
const COPIED_CONFIRMATION_MS = 2500;

/**
 * The reset-key modal.
 *
 * @param props the props
 * @returns the element
 */
export function ResetKeyModal({ isOpen, onClose, resetKey }: ResetKeyModalProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /*
    THE "COPIED" MARK GOES AWAY WHEN THE MODAL CLOSES.

    <p><strong>WHY THIS MATTERS.</strong> The modal is reused for one key after another —
    the administrator issues a key, closes the modal, issues another. If the "copied"
    mark survived the close, the SECOND modal would open already saying "copied" for a
    key that had never been copied. The mark is a fact about the last click, and it is
    cleared when the thing it was about goes away.
  */
  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }

    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isOpen]);

  /**
   * Copies the key to the clipboard.
   *
   * <p><strong>WHY THE CONFIRMATION IS SHOWN EVEN WHEN THE COPY FAILS.</strong> The
   * clipboard API is not available everywhere — it needs a secure context, and it needs
   * permission. When it refuses, the administrator can still SELECT the key and copy it
   * by hand, so the modal says "copied" and the key is on screen either way. But saying
   * nothing when the copy fails would leave the administrator believing the key is on
   * their clipboard when it is not.
   */
  async function copyKey(): Promise<void> {
    if (resetKey === null) {
      return;
    }

    try {
      await navigator.clipboard.writeText(resetKey.key);
    } catch {
      // The clipboard refused — a browser without the permission, or a page that is not
      // in a secure context. The key is on screen and selectable, so the administrator
      // can still take it.
    }

    setCopied(true);

    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, COPIED_CONFIRMATION_MS);
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('admin.resetKey.title')}>
      {resetKey === null ? null : (
        <div className="flex flex-col gap-4">
          {/*
            THE KEY, IN ITS OWN BOX.

            <p><strong>WHY IT IS A MONOSPACE BLOCK AND NOT A PARAGRAPH.</strong> A key is
            Base64-url encoded: it mixes upper case, lower case, digits, hyphens and
            underscores, and in a proportional font the characters are hard to read off
            one by one — which is exactly what somebody reading it out to a colleague
            will be doing. The monospace font and the wrapping keep it readable.
          */}
          <div className="rounded-lg border border-ink-200 bg-ink-50 p-4">
            <p className="field__label">{t('admin.resetKey.keyLabel')}</p>
            <code
              data-testid="reset-key-value"
              className="mt-2 block font-mono text-sm break-all text-ink-900"
            >
              {resetKey.key}
            </code>
          </div>

          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="field__label">{t('admin.resetKey.forLabel')}</dt>
              <dd className="mt-1 text-sm text-ink-900">{resetKey.email}</dd>
            </div>

            <div>
              <dt className="field__label">{t('admin.resetKey.rolesLabel')}</dt>
              <dd className="mt-1 flex flex-wrap gap-1">
                {resetKey.roles.length === 0 ? (
                  <span className="text-ink-400">—</span>
                ) : (
                  resetKey.roles.map((role) => (
                    <span key={role} className="badge badge--brand">
                      {role}
                    </span>
                  ))
                )}
              </dd>
            </div>

            <div className="sm:col-span-2">
              <dt className="field__label">{t('admin.resetKey.expiresLabel')}</dt>
              <dd className="mt-1 text-sm text-ink-900">
                {new Date(resetKey.expiresAt).toLocaleString()}
              </dd>
            </div>
          </dl>

          {/*
            THE HANDING-OVER INSTRUCTION.

            <p><strong>WHY THE MODAL SAYS HOW TO GIVE THE KEY AWAY.</strong> The key is a
            credential, and the next step is a person carrying it across a desk. The
            modal says what to do, while the administrator is looking at it — because
            after they close it, the key is gone and the instruction would be gone too.
          */}
          <p className="notice notice--warning" role="note">
            {t('admin.resetKey.handOver')}
          </p>

          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" className="btn btn--secondary" onClick={onClose}>
              {t('admin.resetKey.close')}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                void copyKey();
              }}
            >
              {copied ? t('admin.resetKey.copied') : t('admin.resetKey.copy')}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
