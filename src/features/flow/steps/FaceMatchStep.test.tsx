import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider, translate, type Locale } from '@/i18n';
import { FaceMatchStep } from './FaceMatchStep';
import * as verifyApi from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import { installFakeCamera, stubCanvas2d, stubVideoSize, type FakeCamera } from '@/test/fakeCamera';
import { DARK_FACE_TONES, LOW_CONTRAST_FACE_TONES, paintFace } from '@/test/fakeCamera';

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

/**
 * The fake camera, installed for every test in this file.
 *
 * <p><strong>WHY IT IS INSTALLED FOR EVERY TEST, NOT ONLY THE FAILURE ONE.</strong> A
 * step whose camera never opens renders with a DISABLED submit button. A click on a
 * disabled button does nothing, so a test that clicks it is testing nothing at all — it
 * would fail for the wrong reason, or (worse) pass because the assertion it made was
 * about something the click never reached. Installing the camera makes the button live
 * and makes every click mean what it says.
 */
let camera: FakeCamera;
let restoreCanvas: () => void;

beforeEach(() => {
  camera = installFakeCamera();
  stubVideoSize();
  restoreCanvas = stubCanvas2d();
});

afterEach(() => {
  camera.restore();
  restoreCanvas();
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
    <I18nProvider initialLocale="bn">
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

    // The step now takes a selfie before it can submit, so the flow has two presses.
    // The selfie press is what moves the step to its "shot taken" state, where the
    // submit button lives; the submit press is what raises the rejection.
    await user.click(screen.getByRole('button', { name: 'সেলফি তুলুন' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'জমা দিন' })).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: 'জমা দিন' }));

    // The message appears twice — once in the shell's error area and once in the step's
    // own note — so this asserts that it is present, not that it is unique.
    await waitFor(() => {
      expect(screen.getAllByText(/ব্যাংকের প্রতিনিধি/).length).toBeGreaterThan(0);
    });

    // The step's OWN note carries it too, and that is the branch the failure actually
    // happens in — the selfie is taken first, and the match is decided on the submit
    // that follows. A test that only checked "somewhere on the screen" would pass even
    // if the note were missing from the branch the customer is looking at.
    const notes = document.querySelectorAll('.field__note');
    const noteTexts = Array.from(notes).map((note) => note.textContent ?? '');
    expect(
      noteTexts.some((text) => text.includes('ব্যাংকের প্রতিনিধি')),
      `the step's own note does not carry the safe message: ${JSON.stringify(noteTexts)}`,
    ).toBe(true);

    // The server's own message named the failure in as many words. It must not reach the
    // customer — the catalogue entry is the one that is shown.
    expect(screen.queryByText(/your face did not match the record/i)).toBeNull();
  });

  /**
   * <p><strong>WHY THE CAMERA IS ASSERTED ON AT ALL.</strong> The step used to be two
   * text boxes — {@code captureId} and {@code livenessId} — that the customer typed in.
   * That is not a capture UI, and worse, a customer who typed ANYTHING into it passed a
   * face-match check that never happened. The step now opens the front camera. If that
   * wiring is ever removed and the boxes come back, this test must fail.
   */
  it('opens the front camera instead of asking the customer to type identifiers', async () => {
    renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    // The selfie must come from the FRONT camera — the customer is holding the phone
    // up to their own face, not photographing the room.
    expect(camera.lastConstraints()?.video).toEqual({ facingMode: 'user' });

    // And there is no box the customer can type an identifier into.
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByLabelText(/captureId|livenessId/i)).toBeNull();
  });

  /**
   * <p><strong>WHY THE STREAM IS STOPPED WHEN THE STEP IS LEFT.</strong> The camera
   * light stays on until every track is stopped. A customer who navigates away with the
   * stream still running leaves their camera recording into a component that is no
   * longer on screen — the difference between a customer who felt in control and one who
   * felt watched.
   */
  it('stops the camera when the step is taken off the screen', async () => {
    const { unmount } = renderStep();

    await waitFor(() => {
      expect(camera.callCount()).toBeGreaterThan(0);
    });

    unmount();

    expect(camera.allStopped()).toBe(true);
  });
});

/**
 * The face-match step, judged as a FACE.
 *
 * <p><strong>WHY THIS BLOCK EXISTS.</strong> This step used to show ONE flat generic
 * message for every capture failure, and — before that — it judged the selfie with the
 * DOCUMENT gate, so the customer could be told "One edge of the document is outside the
 * photo" on a selfie screen. The step now declares that it is photographing a face, and
 * the message it shows comes from the face's own vocabulary.
 *
 * <p><strong>WHY THE FRAME IS A FACE AND NOT A DOCUMENT.</strong> The document painter
 * produces a rectangle with a dark outline, and the document detector FINDS it — so a
 * test that painted a document would pass even if this step were still wired to the
 * document path. The face painter draws an oval, which the detector has no business
 * finding, and which therefore exercises the face path's own behaviour.
 *
 * <p><strong>WHY THE LOCALE IS BANGLA.</strong> The rest of this file renders in Bangla,
 * and Bangla is the primary locale — the one the customers actually read. A check that
 * only ever ran in English would leave the Bangla screen untested, and the leak this
 * block exists to catch was in both languages.
 */
describe('the face-match step, judged as a face', () => {
  it('never tells the customer that a DOCUMENT edge is outside the photo', async () => {
    const user = userEvent.setup();
    // THE LOW-CONTRAST FACE, NOT A GOOD ONE.
    //
    // The point of this test is what the customer is TOLD, and a face that passes the
    // gate produces NO message at all — so the assertion would pass for the wrong
    // reason, proving only that the screen is empty. A face that FAILS the gate
    // produces the message, and the message is what this test is about.
    //
    // <p><strong>WHY LOW-CONTRAST AND NOT BLURRY.</strong> The two vocabularies have to
    // be told apart, and the "blurry" message cannot do it: the English is word-for-word
    // the same for a document and for a face. The low-contrast pair can be told apart in
    // BOTH languages — the document says "the WRITING", the face says "YOUR FACE".
    restoreCanvas = stubCanvas2d(paintFace(LOW_CONTRAST_FACE_TONES));

    renderStep();

    await user.click(screen.getByRole('button', { name: 'সেলফি তুলুন' }));

    // The step moves to its "shot taken" half, where the quality note is shown.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'জমা দিন' })).toBeEnabled();
    });

    // THE FACE'S OWN MESSAGE, IN BANGLA. It says "আপনার মুখ" (your face), where the
    // document's message for the same reason says "পরিষ্কার লেখা" (clear writing).
    await waitFor(() => {
      expect(document.body.textContent ?? '').toContain('আপনার মুখ');
    });

    const text = document.body.textContent ?? '';

    // Not just the one English string from the bug report — the DOCUMENT vocabulary in
    // general must not reach a face screen, in any language.
    expect(text).not.toContain('document');
    expect(text).not.toContain('ডকুমেন্ট');
    expect(text).not.toContain('ছবির বাইরে');
    expect(text).not.toContain('পরিষ্কার লেখা');
  });

  it('reports a dim face as TOO DARK, not as BLURRY', async () => {
    const user = userEvent.setup();
    restoreCanvas = stubCanvas2d(paintFace(DARK_FACE_TONES));

    renderStep();

    await user.click(screen.getByRole('button', { name: 'সেলফি তুলুন' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'জমা দিন' })).toBeEnabled();
    });

    const text = document.body.textContent ?? '';

    // THE ORDERING, AT THE LEVEL THE CUSTOMER SEES IT. A dim face is also a
    // low-variance one, so a blur-first gate would tell the customer to hold the phone
    // still — which does not make the room brighter.
    expect(text).toContain('অন্ধকার');
    expect(text).not.toContain('ঝাপসা');
  });
});
