import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider, translate, type Locale } from '@/i18n';
import { FaceMatchStep } from './FaceMatchStep';
import * as verifyApi from '@/api/verifyApi';
import { ApiError } from '@/api/client';

/**
 * The face-match step's test.
 *
 * <p><strong>WHY THIS TEST EXISTS.</strong> MASTER.md task 10.8 says, in as many words:
 * "the face match failure — this one is sensitive. Do NOT tell the customer their face
 * did not match. Say the verification could not be completed and that the bank will be
 * in touch. The internal reason code stays internal." And again: "a customer told 'your
 * face did not match' is a customer-service incident and a potential discrimination
 * complaint."
 *
 * <p>That rule was broken. Every face-match string in the catalogue said the face did not
 * match, in both languages, and the step rendered it. Nothing failed: the i18n check
 * passes on any string that exists in both locales, and the step had no test. A rule that
 * is written in a document and nowhere in the code is a rule that decays.
 *
 * <p>So the rule is a test now.
 *
 * <p><strong>WHY THE CATALOGUE IS CHECKED AND NOT ONLY THE RENDERED STEP.</strong> The
 * rendered step is the customer-visible surface, but it only shows the string for the one
 * error code it branches on. A future screen — a support page, a summary, another step —
 * could reach {@code errors.FACE_MISMATCH} or {@code flow.face.notMatched} directly and
 * never go near this component. Asserting on the catalogue catches that, and it catches
 * the leak in BOTH locales at once.
 *
 * <p><strong>WHY THE FORBIDDEN WORDS ARE CHECKED IN BOTH LANGUAGES.</strong> The leak was
 * in Bangla and in English. A check on the English string alone would have passed while
 * the Bangla — the primary locale, the one customers actually read — still said it.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

/** The props every step gets. */
const PROPS = {
  stepType: 'FACE_MATCH',
  index: 0,
  total: 3,
  onPassed: vi.fn(),
  onBack: vi.fn(),
  onCancel: vi.fn(),
};

/** Renders a step inside the providers it needs. */
function renderStep() {
  return render(
    <I18nProvider>
      <FaceMatchStep {...PROPS} />
    </I18nProvider>,
  );
}

/**
 * The words that must never appear in a customer-facing face-match message.
 *
 * <p>Each is checked as a substring, case-insensitively. These are the phrases the
 * customer reads as "your biometric did not match the bank's record" — the thing
 * MASTER.md forbids. The bank contacting the customer is not forbidden; that is the
 * message the catalogue actually uses.
 */
const FORBIDDEN = [
  'did not match',
  'does not match',
  'not match your face',
  'face mismatch',
  'face did not',
  'no match',
  'could not match',
  'মিল পাওয়া যায়নি',
  'মুখের মিল',
  'মিল করা যায়নি',
];

/**
 * The face-match messages that reach the customer, in both locales.
 *
 * <p>They are read through {@link translate} rather than by reaching into the catalogue
 * object. That is the path the app itself takes to render a message, so the test asserts
 * on what the customer is actually shown — and the catalogue's index-signature type does
 * not permit the deep property access anyway.
 */
function faceMatchMessages(): { label: string; message: string }[] {
  const locales: Locale[] = ['bn', 'en'];
  const keys = ['flow.face.notMatched', 'errors.FACE_MISMATCH'];

  return locales.flatMap((locale) =>
    keys.map((key) => ({ label: `${locale} ${key}`, message: translate(locale, key) })),
  );
}

describe('the face-match copy', () => {
  it('does not tell the customer their face did not match', () => {
    for (const { label, message } of faceMatchMessages()) {
      for (const forbidden of FORBIDDEN) {
        expect(
          message.toLowerCase().includes(forbidden.toLowerCase()),
          `${label} contains the forbidden phrase "${forbidden}": ${message}`,
        ).toBe(false);
      }
    }
  });

  it('says the verification could not be completed and that the bank will be in touch', () => {
    for (const { label, message } of faceMatchMessages()) {
      const lower = message.toLowerCase();

      const saysCouldNotComplete =
        lower.includes('could not complete') ||
        lower.includes('সম্পূর্ণ করা যায়নি') ||
        lower.includes('সম্পূর্ণ করা যায়নি।');

      const saysBankWillContact =
        lower.includes('bank') || lower.includes('ব্যাংক');

      expect(saysCouldNotComplete, `${label} does not say the verification was incomplete: ${message}`).toBe(
        true,
      );
      expect(saysBankWillContact, `${label} does not say the bank will be in touch: ${message}`).toBe(
        true,
      );
    }
  });

  it('shows the safe message, and not the internal reason, when the face match fails', async () => {
    const user = userEvent.setup();

    vi.spyOn(verifyApi, 'submitStep').mockRejectedValue(
      new ApiError('FACE_MISMATCH', 'your face did not match the record', {}, '', null),
    );

    renderStep();

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    // The message appears twice — once in the shell's error area and once in the step's
    // own note — so this asserts that it is present, not that it is unique.
    await waitFor(() => {
      expect(screen.getAllByText(/ব্যাংকের প্রতিনিধি/).length).toBeGreaterThan(0);
    });

    // The server's own message named the failure in as many words. It must not reach the
    // customer — the catalogue entry is the one that is shown.
    expect(screen.queryByText(/your face did not match the record/i)).toBeNull();
  });
});
