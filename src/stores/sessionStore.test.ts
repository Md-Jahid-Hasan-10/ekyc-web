import { describe, expect, it } from 'vitest';
import {
  clearSessionToken,
  getSessionToken,
  hasSessionToken,
  setSessionToken,
  toPhoneLastDigits,
  useSessionStore,
} from './sessionStore';

/**
 * The tests for the session store's security property.
 *
 * <p><strong>Why the token test is written the way it is.</strong> The assertion is not
 * "the store does not have a token field" — that is a compile-time fact, and a test that
 * restates it proves nothing. The assertion is that the token, AFTER A SESSION HAS BEEN
 * ESTABLISHED, is absent from every persistent store the browser offers. That is a
 * behavioural property, and a change that moved the token into the Zustand state, or into
 * localStorage, would fail it.
 */
describe('sessionStore — the token never leaves memory', () => {
  it('does not put the token in localStorage or sessionStorage after a session is established', () => {
    setSessionToken('a-secret-session-token');

    useSessionStore.getState().startSession({
      sessionId: 'session-1',
      customerReference: 'CUST-1',
      currentStep: 'PHONE_OTP',
      currentStepIndex: 0,
      stepType: 'PHONE_OTP',
      status: 'IN_PROGRESS',
    });

    // The whole browser storage surface, checked exhaustively rather than by spot
    // check. A token in ANY of these is a token that outlives the tab.
    const localKeys = Object.keys(window.localStorage);
    const sessionKeys = Object.keys(window.sessionStorage);

    expect(localKeys).toEqual([]);
    expect(sessionKeys).toEqual([]);

    // And nothing anywhere in the serialised stores contains the token itself.
    expect(JSON.stringify(window.localStorage)).not.toContain('a-secret-session-token');
    expect(JSON.stringify(window.sessionStorage)).not.toContain('a-secret-session-token');

    // And the token is not in the observable store, which anything with a reference to it
    // could read and serialise.
    expect(JSON.stringify(useSessionStore.getState())).not.toContain(
      'a-secret-session-token',
    );
  });

  it('writes no cookie for the session', () => {
    setSessionToken('a-secret-session-token');
    useSessionStore.getState().startSession({ sessionId: 'session-1' });

    expect(document.cookie).not.toContain('a-secret-session-token');
  });

  it('is gone after clear() — the token and the state both', () => {
    setSessionToken('a-secret-session-token');
    useSessionStore.getState().startSession({ sessionId: 'session-1' });

    expect(hasSessionToken()).toBe(true);

    useSessionStore.getState().clear();

    expect(hasSessionToken()).toBe(false);
    expect(getSessionToken()).toBeNull();
    expect(useSessionStore.getState().sessionId).toBeNull();
  });

  it('gives the store no way to set the token', () => {
    // The token is moved by the module-level functions, never by a store action. This is
    // what makes "the token cannot leak into the observable state" structural rather than
    // a matter of discipline.
    const actions = Object.keys(useSessionStore.getState()).filter(
      (key) => typeof useSessionStore.getState()[key as keyof typeof useSessionStore.getState] === 'function',
    );

    expect(actions).not.toContain('setSessionToken');
    expect(actions).not.toContain('setToken');
  });

  it('wipes the token when the token is cleared directly', () => {
    setSessionToken('a-secret-session-token');
    clearSessionToken();

    expect(getSessionToken()).toBeNull();
    expect(hasSessionToken()).toBe(false);
  });
});

describe('sessionStore — the phone number is reduced to its last four digits', () => {
  it('keeps only the last four digits', () => {
    expect(toPhoneLastDigits('+8801712345678')).toBe('5678');
  });

  it('strips the non-digits first', () => {
    expect(toPhoneLastDigits('+880 1712-345 678')).toBe('5678');
  });

  it('returns null for a number too short to have four digits', () => {
    expect(toPhoneLastDigits('123')).toBeNull();
  });

  it('returns null for an absent number', () => {
    expect(toPhoneLastDigits(null)).toBeNull();
    expect(toPhoneLastDigits(undefined)).toBeNull();
  });

  it('never returns the full number', () => {
    const full = '+8801712345678';
    const lastDigits = toPhoneLastDigits(full);

    expect(lastDigits).not.toContain('1712');
    expect(full.includes(lastDigits ?? '')).toBe(true);
    expect(lastDigits).toHaveLength(4);
  });
});
