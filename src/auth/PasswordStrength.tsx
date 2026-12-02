import { useMemo } from 'react';
import { useTranslation } from '@/i18n';

/**
 * The password strength meter.
 *
 * <p><strong>What it measures.</strong> Length first, then character classes. The order
 * matters: NIST guidance is that LENGTH dominates, and a meter that only counts character
 * classes pushes people towards {@code P@ssw0rd!} — eight characters, three classes, weak.
 * A meter that rewards length pushes towards a passphrase.
 *
 * <p><strong>Why it is advisory.</strong> The meter never blocks a submit. It tells the
 * staff user what the server will think; the server decides. A client-side rule that
 * disagreed with the server's would reject passwords the server would have accepted, and
 * the user would be stuck with a password they believe is too weak.
 */
export interface PasswordStrength {
  /** A score from 0 to 4. */
  score: 0 | 1 | 2 | 3 | 4;
  /** The label for the score. */
  label: string;
  /** Whether the password meets the server's minimum rules. */
  acceptable: boolean;
}

/**
 * The minimum the server enforces.
 */
export const MIN_PASSWORD_LENGTH = 12;

/**
 * Scores a password.
 *
 * @param password the password to score
 * @returns the score, its label, and whether it is acceptable
 */
export function scorePassword(password: string): PasswordStrength {
  let score = 0;

  if (password.length >= MIN_PASSWORD_LENGTH) {
    score += 1;
  }
  if (password.length >= 16) {
    score += 1;
  }

  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) =>
    pattern.test(password),
  ).length;

  if (classes >= 3) {
    score += 1;
  }
  if (classes >= 4 && password.length >= MIN_PASSWORD_LENGTH) {
    score += 1;
  }

  const clamped = Math.min(score, 4) as 0 | 1 | 2 | 3 | 4;

  return {
    score: clamped,
    label: STRENGTH_LABELS[clamped],
    acceptable: password.length >= MIN_PASSWORD_LENGTH && classes >= 3,
  };
}

/** The labels, by score. */
const STRENGTH_LABELS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'খুব দুর্বল',
  1: 'দুর্বল',
  2: 'মোটামুটি',
  3: 'ভালো',
  4: 'খুব শক্তিশালী',
};

/**
 * Renders the strength meter.
 */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const { t } = useTranslation();
  const strength = useMemo(() => scorePassword(password), [password]);

  return (
    <div className="password-strength">
      <div
        className="password-strength__bar"
        role="meter"
        aria-valuenow={strength.score}
        aria-valuemin={0}
        aria-valuemax={4}
        aria-label={t('auth.passwordStrength.label')}
      >
        <div
          className={`password-strength__fill password-strength__fill--${strength.score}`}
          style={{ width: `${(strength.score / 4) * 100}%` }}
        />
      </div>
      <p className="password-strength__label" aria-live="polite">
        {strength.label}
      </p>
      {password.length > 0 && !strength.acceptable ? (
        <p className="password-strength__hint">{t('auth.passwordStrength.hint')}</p>
      ) : null}
    </div>
  );
}
