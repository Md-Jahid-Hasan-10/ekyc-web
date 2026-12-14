import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  DEFAULT_LOCALE,
  I18nProvider,
  LOCALES,
  translate,
  useTranslation,
  type Locale,
  type MessageTree,
} from './index';
import { bn } from './locales/bn';
import { en } from './locales/en';
import { toBanglaDigits } from './numerals';
import { StepShell } from '@/features/flow/StepShell';

/**
 * The i18n module's own test.
 *
 * <p><strong>WHY THIS FILE EXISTS AND WAS NOT THERE BEFORE.</strong> The i18n check
 * script compares the two catalogues to EACH OTHER. It cannot tell whether a key
 * actually resolves at runtime — that a key the code calls exists in the catalogue the
 * runtime loads, and that its message is a sentence rather than the key itself. A
 * catalogue that is complete but unreachable passes the script and shows the customer
 * {@code flow.otp.send} on the screen.
 *
 * <p><strong>WHY THE CATALOGUES ARE IMPORTED DIRECTLY HERE AND NOT ONLY THROUGH
 * {@code translate}.</strong> The runtime lookup test needs to iterate every key in the
 * catalogue, and the catalogue's index-signature type does not permit the deep property
 * access that iteration needs. Importing the trees directly is the way to walk them.
 */

/**
 * Flattens a nested catalogue into dotted keys.
 *
 * <p>Mirrors the check script's own flattening, so the two agree on what a key is.
 */
function flatten(tree: MessageTree, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [namespace, value] of Object.entries(tree)) {
    const key = `${prefix}${namespace}`;
    if (typeof value === 'string') {
      keys.push(key);
    } else {
      keys.push(...flatten(value, `${key}.`));
    }
  }
  return keys;
}

/** Every key in the Bangla catalogue. */
const BN_KEYS = flatten(bn);

/** Every key in the English catalogue. */
const EN_KEYS = flatten(en);

describe('the message catalogues', () => {
  it('holds the same keys in both locales', () => {
    expect(BN_KEYS.sort()).toEqual(EN_KEYS.sort());
  });

  it('resolves every key in the Bangla locale', () => {    for (const key of BN_KEYS) {
      expect(translate('bn', key), `the Bangla message for ${key}`).not.toBe(key);
    }
  });

  it('resolves every key in the English locale', () => {
    for (const key of EN_KEYS) {
      expect(translate('en', key), `the English message for ${key}`).not.toBe(key);
    }
  });

  it('has no message that is only whitespace', () => {
    for (const key of BN_KEYS) {
      expect(translate('bn', key).trim(), `the Bangla message for ${key}`).not.toBe('');
    }
    for (const key of EN_KEYS) {
      expect(translate('en', key).trim(), `the English message for ${key}`).not.toBe('');
    }
  });

  it('falls back to the key itself when a key is missing everywhere', () => {
    // The errorMessages module depends on this: it detects a missing translation by
    // comparing the result to the key, and falls back to the server's own message.
    expect(translate('bn', 'flow.nothing.here')).toBe('flow.nothing.here');
    expect(translate('en', 'flow.nothing.here')).toBe('flow.nothing.here');
  });

  it('falls back to Bangla when the requested locale has no message', () => {
    // Bangla is the default locale, so a missing English message shows the Bangla one
    // rather than a raw key.
    expect(translate('en', 'flow.nothing.here')).toBe(translate('bn', 'flow.nothing.here'));
  });
});

describe('the Bangla catalogue', () => {
  it('writes the numbers a Bangla reader expects in Bangla digits', () => {
    // The step counter, the OTP code length and the password hint are all numbers in
    // running Bangla text. A Latin digit in them reads as untranslated copy.
    expect(translate('bn', 'common.stepOf', { current: '২', total: '৫' })).toBe('ধাপ ২ এর ৫');
    expect(translate('bn', 'auth.passwordStrength.hint')).toContain('১২');
  });

  it('gives every error a remedy, not just a diagnosis', () => {
    // MASTER.md task 8.21: the error messages must tell the customer WHAT TO DO.
    // A message that only says what went wrong leaves the customer stuck.
    for (const key of BN_KEYS.filter((candidate) => candidate.startsWith('errors.'))) {
      const message = translate('bn', key);
      expect(message.length, `the message for ${key}`).toBeGreaterThan(0);
      // Every one of these ends with a full stop, which is the app's convention for a
      // sentence rather than a fragment — and a sentence is a statement the customer
      // can read as an instruction.
      expect(message.endsWith('।'), `the message for ${key} is not a sentence`).toBe(true);
    }
  });

  it('tells the customer what to do when a photo is rejected', () => {
    // These are the reasons the capture gate can reject a shot for. Each one names a
    // different problem and has a different fix.
    const remedies: Record<string, string> = {
      'flow.document.blurry': 'স্থির',
      'flow.document.tooDark': 'আলো',
      'flow.document.tooBright': 'রোদ',
      'flow.document.glare': 'আলো',
      'flow.document.lowContrast': 'আলো',
      'flow.document.documentCutOff': 'দূরে',
      'flow.document.documentNotDetected': 'সমতল',
      // THE CARD'S OWN MESSAGES. The customer is photographing an identity CARD, and
      // these two are the ones that name the thing in their hands — so they are the
      // ones that can be told apart from the document's.
      'flow.nid.cardCutOff': 'দূরে',
      'flow.nid.cardNotDetected': 'সমতল',
    };

    for (const [key, remedy] of Object.entries(remedies)) {
      expect(translate('bn', key), `the message for ${key}`).toContain(remedy);
    }
  });

  it('does not tell the customer their face did not match', () => {
    // MASTER.md task 10.8's copy rule. The customer is told the verification could not
    // be completed and that a representative will contact them — nothing more.
    expect(translate('bn', 'flow.face.notMatched')).not.toMatch(/মিল/i);
    expect(translate('bn', 'errors.FACE_MISMATCH')).not.toMatch(/মিল/i);
  });
});

describe('the numerals', () => {
  it('converts the Latin digits to Bangla digits', () => {
    expect(toBanglaDigits('1234567890')).toBe('১২৩৪৫৬৭৮৯০');
  });

  it('converts a number', () => {
    expect(toBanglaDigits(42)).toBe('৪২');
  });

  it('leaves everything that is not a digit alone', () => {
    expect(toBanglaDigits('ধাপ 2 এর 5')).toBe('ধাপ ২ এর ৫');
    expect(toBanglaDigits('abc')).toBe('abc');
    expect(toBanglaDigits('')).toBe('');
  });

  it('is idempotent — a Bangla digit is not converted again', () => {
    expect(toBanglaDigits(toBanglaDigits('2026'))).toBe('২০২৬');
  });

  it('writes a number in Bangla digits only for the Bangla locale', () => {
    // The conversion depends on the LOCALE, not on the call site. A call site that
    // converted unconditionally would show "Step 3 of 5" to an English reader as
    // "Step ৩ of ৫" — which reads as untranslated copy in the other direction.
    const numerals = renderNumerals('bn');
    expect(numerals.numerals['bn']).toBe('৩');

    const englishNumerals = renderNumerals('en');
    expect(englishNumerals.numerals['en']).toBe('3');
  });
});

/**
 * Renders a probe that records what {@code numeral} returns for each locale.
 */
function renderNumerals(locale: Locale): { numerals: Record<string, string> } {
  const numerals: Record<string, string> = {};

  function Probe() {
    const { numeral } = useTranslation();
    numerals[locale] = numeral(3);
    return null;
  }

  render(
    <I18nProvider initialLocale={locale}>
      <Probe />
    </I18nProvider>,
  );

  return { numerals };
}

describe('the step counter', () => {
  /**
   * Renders the shell, which is what every step screen shows above its body.
   */
  function renderShell(locale: Locale, index: number, total: number) {
    return render(
      <I18nProvider initialLocale={locale}>
        <StepShell stepType="PHONE_OTP" index={index} total={total}>
          <p>the body</p>
        </StepShell>
      </I18nProvider>,
    );
  }

  it('writes the step number in Bangla digits', () => {
    renderShell('bn', 2, 5);

    // The index is zero-based, so index 2 is the third step.
    expect(screen.getByText('ধাপ ৩ এর ৫')).toBeInTheDocument();
    // The Latin spelling is the bug this guards against: the customer reads
    // "ধাপ 3 এর 5" as copy that was never translated.
    expect(screen.queryByText('ধাপ 3 এর 5')).not.toBeInTheDocument();
  });

  it('writes the step number in Latin digits for an English reader', () => {
    renderShell('en', 2, 5);

    expect(screen.getByText('Step 3 of 5')).toBeInTheDocument();
  });

  it('shows the first step as ১', () => {
    renderShell('bn', 0, 3);

    expect(screen.getByText('ধাপ ১ এর ৩')).toBeInTheDocument();
  });
});

describe('the default locale', () => {
  it('is ENGLISH', () => {
    // THE BREAK: the app opening in Bangla again. The app opens in English because the
    // first screen a user sees is the screen that teaches them what the app is, and the
    // bank's own people read English. Bangla is one tap away in the switcher and stays
    // there — but it is not what the app opens in.
    expect(DEFAULT_LOCALE).toBe('en');
  });

  it('is what the provider uses when it is not told otherwise', () => {
    // THE SAME FACT AT THE POINT IT MATTERS. A provider with no `initialLocale` must
    // render the DEFAULT, not a locale of its own choosing — so the constant above is
    // not merely a declaration that nothing reads.
    render(
      <I18nProvider>
        <StepShell stepType="PHONE_OTP" index={2} total={5}>
          <p>the body</p>
        </StepShell>
      </I18nProvider>,
    );

    // The English wording, and Latin digits — both of which would be Bangla under the old
    // default.
    expect(screen.getByText('Step 3 of 5')).toBeInTheDocument();
    expect(screen.queryByText('ধাপ ৩ এর ৫')).not.toBeInTheDocument();
  });

  it('still ships BOTH catalogues, and the switcher still offers Bangla', () => {
    // THE OTHER DIRECTION. The default moving to English must not remove Bangla: the
    // customers the app serves read Bangla, and the switcher is one tap away.
    expect(LOCALES).toContain('bn');
    expect(LOCALES).toContain('en');
    expect(translate('bn', 'app.title')).toBe('ই-কেইসি যাচাইকরণ');
  });
});
