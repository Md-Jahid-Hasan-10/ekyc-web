import { describe, expect, it } from 'vitest';

import type { QualityFailureReason } from '@/capture/quality';
import { qualityReasonMessage } from './qualityReasonMessage';

/**
 * The tests for the subject-aware quality message.
 *
 * <p><strong>WHY THIS HAS ITS OWN TESTS.</strong> The capture module decides WHAT is wrong
 * with a photograph; this decides what the customer is TOLD about it. Those are two
 * different failures with two different fixes, and the second one is the one the customer
 * experiences. A capture module that reports the right reason and a message layer that
 * shows the wrong words is still a bug — the customer is told to "move the phone back a
 * little" for a photograph of their face, and there is nothing they can do about it.
 *
 * <p><strong>WHY THE MESSAGE IS CHECKED FOR WHAT IT SAYS, NOT FOR WHAT IT IS.</strong> The
 * test uses a fake translation function that returns the KEY it was given. That way the
 * assertion is about which vocabulary the message came from — {@code flow.document.*} or
 * {@code flow.face.*} — and not about the English wording, which changes. A test that
 * asserted on English strings would fail every time the copy was edited, and would stop
 * being run.
 */

/**
 * A translation function that returns the key, so the test can see which key was asked
 * for.
 */
const echoKey = (key: string): string => key;

/**
 * Every reason the capture module can report.
 *
 * <p>Kept as an explicit list rather than derived from the type, because the point of
 * the test is that every one of them is covered — and a list that were derived from the
 * type would be the same list, so it would prove nothing about coverage.
 */
const ALL_REASONS: QualityFailureReason[] = [
  'BLURRY',
  'GLARE',
  'TOO_DARK',
  'TOO_BRIGHT',
  'LOW_CONTRAST',
  'DOCUMENT_CUT_OFF',
  'DOCUMENT_NOT_DETECTED',
];

describe('qualityReasonMessage — the document', () => {
  it('maps each reason to a DOCUMENT key', () => {
    for (const reason of ALL_REASONS) {
      const message = qualityReasonMessage(reason, echoKey);

      expect(message).not.toBeNull();
      expect(message?.startsWith('flow.document.')).toBe(true);
    }
  });

  it('gives each reason its own message', () => {
    // If two reasons shared a message, the customer would be told to do the same thing
    // for two different problems — and one of those things would be wrong.
    const messages = ALL_REASONS.map((reason) => qualityReasonMessage(reason, echoKey));

    expect(new Set(messages).size).toBe(ALL_REASONS.length);
  });

  it('returns null when there is no reason', () => {
    expect(qualityReasonMessage(undefined, echoKey)).toBeNull();
  });
});

describe('qualityReasonMessage — the face', () => {
  it('maps each reason to a FACE key', () => {
    for (const reason of ALL_REASONS) {
      const message = qualityReasonMessage(reason, echoKey, 'FACE');

      expect(message).not.toBeNull();
      expect(message?.startsWith('flow.face.')).toBe(true);
    }
  });

  it('NEVER says a document word to a customer holding a face', () => {
    // THE BUG. The customer was told "One edge of the document is outside the photo.
    // Move the phone back a little." — on the selfie screen. The document-only reasons
    // are unreachable for a face, but the mapping is total anyway and maps them to a
    // face-safe key, so the invariant holds ABSOLUTELY: there is no path through this
    // function that produces document wording for a face.
    for (const reason of ALL_REASONS) {
      const message = qualityReasonMessage(reason, echoKey, 'FACE');

      expect(message).not.toBeNull();
      expect(message?.startsWith('flow.document.')).toBe(false);
    }
  });

  it('gives each reason a face can actually produce its own message', () => {
    // The two document-only reasons deliberately SHARE a key on the face path: both of
    // them mean "the face could not be seen in the frame", and a customer holding a
    // phone does not care which of the two technical reasons it was. The distinctness
    // claim is therefore about the five reasons a face can actually produce.
    const FACE_REASONS: QualityFailureReason[] = [
      'BLURRY',
      'GLARE',
      'TOO_DARK',
      'TOO_BRIGHT',
      'LOW_CONTRAST',
    ];

    const messages = FACE_REASONS.map((reason) => qualityReasonMessage(reason, echoKey, 'FACE'));

    expect(new Set(messages).size).toBe(FACE_REASONS.length);
  });

  it('maps the two document-only reasons to the SAME face-safe message', () => {
    // They are unreachable on the face path, but the mapping is total, and both land on
    // a message about the frame rather than about a document's edge.
    const cutOff = qualityReasonMessage('DOCUMENT_CUT_OFF', echoKey, 'FACE');
    const notDetected = qualityReasonMessage('DOCUMENT_NOT_DETECTED', echoKey, 'FACE');

    expect(cutOff).toBe(notDetected);
    expect(cutOff).toBe('flow.face.faceNotFramed');
  });

  it('returns null when there is no reason', () => {
    expect(qualityReasonMessage(undefined, echoKey, 'FACE')).toBeNull();
  });

  it('uses a DIFFERENT message from the document for the same reason', () => {
    // The two vocabularies are kept apart on purpose: "the photo is too dark" is
    // advice that works for a face, and "one edge of the document is outside the photo"
    // is advice that does not.
    for (const reason of ALL_REASONS) {
      const document = qualityReasonMessage(reason, echoKey);
      const face = qualityReasonMessage(reason, echoKey, 'FACE');

      expect(face).not.toBe(document);
    }
  });
});

describe('qualityReasonMessage — the card', () => {
  it('maps each reason to a CARD key', () => {
    for (const reason of ALL_REASONS) {
      const message = qualityReasonMessage(reason, echoKey, 'CARD');

      expect(message).not.toBeNull();
      expect(message?.startsWith('flow.nid.')).toBe(true);
    }
  });

  it('NEVER says a document word to a customer holding a card', () => {
    // THE BUG. The NID step's own guide says "Keep the whole card inside the frame",
    // and the failure messages said "one edge of the document is outside the photo" —
    // the screen contradicting itself, and naming a thing the customer was not
    // holding. The mapping is total, so the invariant holds ABSOLUTELY: there is no
    // path through this function that produces document wording for a card.
    for (const reason of ALL_REASONS) {
      const message = qualityReasonMessage(reason, echoKey, 'CARD');

      expect(message).not.toBeNull();
      expect(message?.startsWith('flow.document.')).toBe(false);
    }
  });

  it('names the CARD for the two reasons that name the object', () => {
    // THE PROBE. The photograph-level messages — "the photo is blurry", "the photo is
    // too dark" — are word-for-word the same for a card and for a document, because
    // they describe the PHOTOGRAPH rather than the thing photographed. An assertion on
    // those proves nothing about WHICH vocabulary was used. These two name the object,
    // so they can be told apart.
    expect(qualityReasonMessage('DOCUMENT_CUT_OFF', echoKey, 'CARD')).toBe('flow.nid.cardCutOff');
    expect(qualityReasonMessage('DOCUMENT_NOT_DETECTED', echoKey, 'CARD')).toBe(
      'flow.nid.cardNotDetected',
    );
  });

  it('uses a DIFFERENT message from the document for the same reason', () => {
    // The card is JUDGED like a document and CALLED a card. If the two vocabularies
    // were the same, the customer would be told about a document while holding a card.
    for (const reason of ALL_REASONS) {
      const document = qualityReasonMessage(reason, echoKey);
      const card = qualityReasonMessage(reason, echoKey, 'CARD');

      expect(card).not.toBe(document);
    }
  });

  it('returns null when there is no reason', () => {
    expect(qualityReasonMessage(undefined, echoKey, 'CARD')).toBeNull();
  });

  it('leaves the DOCUMENT and FACE vocabularies alone', () => {
    // The card vocabulary is ADDED, not substituted. A card step must not change what
    // the document step or the selfie step says.
    expect(qualityReasonMessage('DOCUMENT_CUT_OFF', echoKey, 'DOCUMENT')).toBe(
      'flow.document.documentCutOff',
    );
    expect(qualityReasonMessage('DOCUMENT_CUT_OFF', echoKey, 'FACE')).toBe(
      'flow.face.faceNotFramed',
    );
  });
});
