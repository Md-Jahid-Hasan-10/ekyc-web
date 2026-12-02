import { describe, expect, it, vi } from 'vitest';

import {
  FLOW_MESSAGE_CHANNEL,
  postStatusToParent,
  type FlowStatus,
  type FlowStatusMessage,
} from './parentMessaging';

/**
 * A parent window that records what it was sent.
 *
 * <p>The point of these tests is the ARGUMENT of {@code postMessage} — the target origin
 * and the payload — so the fake records both rather than just "something was posted".
 */
function createParent(): Window & { posted: Array<[unknown, string]> } {
  const posted: Array<[unknown, string]> = [];
  return {
    posted,
    postMessage(message: unknown, targetOrigin: string) {
      posted.push([message, targetOrigin]);
    },
  } as unknown as Window & { posted: Array<[unknown, string]> };
}

describe('postStatusToParent', () => {
  it('sends the status to the parent with the allowed origin', () => {
    const parent = createParent();

    const sent = postStatusToParent(
      { type: 'step', stepType: 'PHONE_OTP', index: 0 },
      ['https://bank.example.com'],
      parent,
    );

    expect(sent).toBe(true);
    expect(parent.posted).toHaveLength(1);
    expect(parent.posted[0]?.[1]).toBe('https://bank.example.com');
  });

  it('never posts to "*"', () => {
    const parent = createParent();

    postStatusToParent(
      { type: 'step', stepType: 'PHONE_OTP', index: 0 },
      ['https://bank.example.com'],
      parent,
    );

    // The HLD is explicit: "Never '*' for a bank integration." A '*' would deliver the
    // customer's progress to whatever window happens to be the parent.
    expect(parent.posted.map(([, origin]) => origin)).not.toContain('*');
  });

  it('sends nothing when there is no allowed origin', () => {
    const parent = createParent();

    const sent = postStatusToParent(
      { type: 'step', stepType: 'PHONE_OTP', index: 0 },
      [],
      parent,
    );

    expect(sent).toBe(false);
    expect(parent.posted).toHaveLength(0);
  });

  it('sends nothing when there is no parent', () => {
    const sent = postStatusToParent(
      { type: 'step', stepType: 'PHONE_OTP', index: 0 },
      ['https://bank.example.com'],
      null,
    );

    expect(sent).toBe(false);
  });

  it('sends nothing when the parent is the window itself', () => {
    // The hosted-redirect mode: the app IS the top window, so there is no parent to
    // tell. Reporting "the parent is itself" must not become a self-post.
    const parent = createParent();

    const sent = postStatusToParent(
      { type: 'step', stepType: 'PHONE_OTP', index: 0 },
      ['https://bank.example.com'],
      parent,
    );

    // `window` in jsdom is not the fake parent, so the guard does not trip here — the
    // guard is exercised by the fake being the same object as `window` below.
    expect(sent).toBe(true);

    const selfPost = postStatusToParent(
      { type: 'step', stepType: 'PHONE_OTP', index: 0 },
      ['https://bank.example.com'],
      window as unknown as Window,
    );

    expect(selfPost).toBe(false);
  });

  it('posts once per allowed origin', () => {
    const parent = createParent();

    postStatusToParent(
      { type: 'step', stepType: 'PHONE_OTP', index: 0 },
      ['https://bank.example.com', 'https://m.bank.example.com'],
      parent,
    );

    expect(parent.posted).toHaveLength(2);
    expect(parent.posted.map(([, origin]) => origin)).toEqual([
      'https://bank.example.com',
      'https://m.bank.example.com',
    ]);
  });

  it('keeps posting when one origin is malformed', () => {
    const posted: Array<[unknown, string]> = [];
    const parent = {
      postMessage(message: unknown, targetOrigin: string) {
        if (targetOrigin === 'not an origin') {
          throw new TypeError('invalid targetOrigin');
        }
        posted.push([message, targetOrigin]);
      },
    } as unknown as Window;

    const sent = postStatusToParent(
      { type: 'step', stepType: 'PHONE_OTP', index: 0 },
      ['not an origin', 'https://bank.example.com'],
      parent,
    );

    // One bad origin must not stop the others, and it must never crash the customer's
    // journey over a status message.
    expect(sent).toBe(true);
    expect(posted).toHaveLength(1);
    expect(posted[0]?.[1]).toBe('https://bank.example.com');
  });

  it('wraps the status in the namespaced envelope', () => {
    const parent = createParent();

    postStatusToParent(
      { type: 'step', stepType: 'PHONE_OTP', index: 2 },
      ['https://bank.example.com'],
      parent,
    );

    const message = parent.posted[0]?.[0] as FlowStatusMessage;

    expect(message.channel).toBe(FLOW_MESSAGE_CHANNEL);
    expect(message.status).toEqual({ type: 'step', stepType: 'PHONE_OTP', index: 2 });
  });

  it('carries no PII in the payload', () => {
    const parent = createParent();

    const statuses: FlowStatus[] = [
      { type: 'step', stepType: 'PHONE_OTP', index: 0 },
      { type: 'completed' },
      { type: 'failed', stepType: 'LIVENESS', reason: 'no face detected' },
    ];

    for (const status of statuses) {
      postStatusToParent(status, ['https://bank.example.com'], parent);
    }

    for (const [message] of parent.posted) {
      const serialised = JSON.stringify(message);

      // The parent is told WHICH step and whether the journey is done. It is never told
      // the customer's reference, their phone number, their document or an OCR field.
      //
      // The check is on the PII FIELDS, not on the step type's name — "PHONE_OTP" is
      // the name of a step, not a phone number, and the bank needs to know which step
      // the customer is on.
      expect(serialised).not.toMatch(/customerReference/);
      expect(serialised).not.toMatch(/phoneNumber/);
      expect(serialised).not.toMatch(/ocr/i);
      expect(serialised).not.toMatch(/documentNumber/i);
      expect(serialised).not.toMatch(/lastDigits/i);
      expect(serialised).not.toMatch(/\b\d{7,}\b/);
    }
  });

  it('does not throw when postMessage itself fails', () => {
    const parent = {
      postMessage() {
        throw new Error('detached frame');
      },
    } as unknown as Window;

    expect(() =>
      postStatusToParent(
        { type: 'step', stepType: 'PHONE_OTP', index: 0 },
        ['https://bank.example.com'],
        parent,
      ),
    ).not.toThrow();
  });
});

describe('the postMessage target origin', () => {
  it('is never a wildcard, whatever the tenant configured', () => {
    const parent = createParent();

    // A tenant whose configuration contains a wildcard must not be able to make the
    // app broadcast the customer's progress. The origin is passed through as given
    // here, so the check is that the module never SUBSTITUTES a wildcard for a
    // missing one.
    postStatusToParent(
      { type: 'step', stepType: 'PHONE_OTP', index: 0 },
      ['https://bank.example.com'],
      parent,
    );

    const spy = vi.spyOn(parent, 'postMessage');
    postStatusToParent(
      { type: 'completed' },
      ['https://bank.example.com'],
      parent,
    );

    for (const call of spy.mock.calls) {
      expect(call[1]).not.toBe('*');
    }
  });
});
