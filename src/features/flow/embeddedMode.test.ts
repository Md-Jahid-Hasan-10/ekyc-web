import { describe, expect, it } from 'vitest';

import { isEmbeddedFrame, navigationTarget } from './embeddedMode';

/**
 * The tests for the embedding-mode detection.
 *
 * <p><strong>WHY THE WINDOWS ARE PASSED IN.</strong> The detection reads {@code window},
 * which jsdom makes available but does not make FRAMEABLE — there is no way to make
 * jsdom's window a child of another. So the comparison takes its two windows as
 * arguments, and the test supplies them. That also makes the rule itself — "the app's
 * window is not the topmost window" — the thing under test, rather than the browser's
 * framing behaviour, which is not this app's to get right.
 *
 * <p><strong>WHY THE REAL-WINDOW CASE IS ALSO TESTED.</strong> A function that is only
 * ever called with two different objects would pass every test above and still be
 * broken in production. The default arguments are the real {@code window} and
 * {@code window.top}, and in a normal page they are the same object — so the app must
 * report "not embedded" when it is not in a frame.
 */

/**
 * A stand-in for a window.
 *
 * <p>Only the IDENTITY of the object matters to the detection, so a plain object cast
 * to a Window is enough.
 */
function fakeWindow(name: string): Window {
  return { name } as unknown as Window;
}

describe('embedded mode — detection', () => {
  it('reports NOT embedded when the app owns the whole window', () => {
    const window = fakeWindow('top');

    expect(isEmbeddedFrame(window, window)).toBe(false);
  });

  it('reports embedded when the app is inside a frame', () => {
    const self = fakeWindow('frame');
    const top = fakeWindow('top');

    expect(isEmbeddedFrame(self, top)).toBe(true);
  });

  it('reports embedded when the app is inside a NESTED frame', () => {
    // The comparison is against the TOPMOST window, so a frame inside a frame inside
    // a page is still detected. The bank may embed our app in a tab within a portal.
    const self = fakeWindow('inner');
    const top = fakeWindow('top');

    expect(isEmbeddedFrame(self, top)).toBe(true);
  });

  it('does not read any property of the other window', () => {
    // A cross-origin top window forbids reading its document. The detection compares
    // REFERENCES, which the browser permits, and never touches a property. This test
    // stands in for that rule: an object whose property access throws — which is what
    // a cross-origin document behaves like — must not break the detection.
    const hostile = new Proxy(
      {},
      {
        get(_target, property) {
          if (property === 'then') {
            return undefined;
          }
          throw new Error(`cross-origin access to ${String(property)} is not allowed`);
        },
      },
    ) as unknown as Window;

    const self = fakeWindow('frame');

    expect(isEmbeddedFrame(self, hostile)).toBe(true);
  });

  it('reports NOT embedded when there is no window at all', () => {
    // Server-side rendering, or a test environment with no DOM. There is no frame to
    // be in, so the answer is "not embedded" — and the app must not crash.
    expect(isEmbeddedFrame(null, null)).toBe(false);
    expect(isEmbeddedFrame(null, fakeWindow('top'))).toBe(false);
    expect(isEmbeddedFrame(fakeWindow('frame'), null)).toBe(false);
  });

  it('reports NOT embedded in the real browser environment', () => {
    // The default arguments are the real window and window.top. In a normal page they
    // are the same object, so the app must not claim to be embedded.
    expect(isEmbeddedFrame()).toBe(false);
  });
});

describe('embedded mode — the navigation target', () => {
  it('navigates the WINDOW when the app owns it', () => {
    const window = fakeWindow('top');

    expect(navigationTarget(window, window)).toBe(window);
  });

  it('navigates the FRAME and not the top window when embedded', () => {
    // THIS IS THE POINT OF THE MODULE. Inside a frame, the app must navigate its own
    // frame. Navigating the top window would take the BANK'S PAGE AWAY — the customer
    // did not ask for that and the bank did not intend it.
    const self = fakeWindow('frame');
    const top = fakeWindow('top');

    expect(navigationTarget(self, top)).toBe(self);
    expect(navigationTarget(self, top)).not.toBe(top);
  });

  it('falls back to the app\'s own window when there is no top window', () => {
    const self = fakeWindow('frame');

    expect(navigationTarget(self, null)).toBe(self);
  });
});
