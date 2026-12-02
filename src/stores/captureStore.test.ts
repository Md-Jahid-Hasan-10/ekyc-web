import { describe, expect, it } from 'vitest';
import { useCaptureStore } from './captureStore';

/**
 * The tests for the capture store.
 *
 * <p><strong>Why the persistence check is here.</strong> A captured identity document is
 * the customer's PII. The server holds the encrypted, access-controlled, audited copy;
 * the browser holds it for exactly as long as the capture screen needs it. A document
 * photo sitting in IndexedDB after the customer has finished is a copy of their national
 * ID that nobody asked them to keep, on a shared handset, where the next person — or the
 * next app with an XSS bug — can read it.
 */
describe('captureStore — the captured image is never persisted', () => {
  it('holds the image in memory and nowhere else', () => {
    const image = new Blob(['fake-jpeg-bytes'], { type: 'image/jpeg' });

    useCaptureStore.getState().setCapture(image, {
      facingMode: 'environment',
      timestamp: '2026-12-02T10:00:00.000Z',
      width: 1920,
      height: 1080,
    });

    // It is in the store.
    expect(useCaptureStore.getState().image).toBe(image);

    // It is NOT in any persistent browser storage.
    expect(Object.keys(window.localStorage)).toEqual([]);
    expect(Object.keys(window.sessionStorage)).toEqual([]);
    expect(JSON.stringify(window.localStorage)).not.toContain('fake-jpeg-bytes');
    expect(JSON.stringify(window.sessionStorage)).not.toContain('fake-jpeg-bytes');
  });

  it('does not write the image into the URL', () => {
    const image = new Blob(['fake-jpeg-bytes'], { type: 'image/jpeg' });
    useCaptureStore.getState().setCapture(image, {
      facingMode: 'user',
      timestamp: '2026-12-02T10:00:00.000Z',
    });

    expect(window.location.href).not.toContain('fake-jpeg-bytes');
  });
});

describe('captureStore — the clear', () => {
  it('removes the image, the metadata and the quality together', () => {
    const image = new Blob(['fake-jpeg-bytes'], { type: 'image/jpeg' });

    useCaptureStore.getState().setCapture(
      image,
      { facingMode: 'environment', timestamp: '2026-12-02T10:00:00.000Z' },
      { passed: true, sharpness: 120 },
    );

    expect(useCaptureStore.getState().image).not.toBeNull();

    useCaptureStore.getState().clearCapture();

    const state = useCaptureStore.getState();
    expect(state.image).toBeNull();
    expect(state.metadata).toBeNull();
    expect(state.quality).toBeNull();
  });
});

describe('captureStore — the quality assessment', () => {
  it('records the quality for the current image', () => {
    const image = new Blob(['fake-jpeg-bytes'], { type: 'image/jpeg' });

    useCaptureStore.getState().setCapture(image, {
      facingMode: 'environment',
      timestamp: '2026-12-02T10:00:00.000Z',
    });
    useCaptureStore.getState().setQuality({
      passed: false,
      reason: 'BLURRY',
      sharpness: 18,
    });

    expect(useCaptureStore.getState().quality?.passed).toBe(false);
    expect(useCaptureStore.getState().quality?.reason).toBe('BLURRY');
  });

  it('does not drop the image when the quality is set', () => {
    const image = new Blob(['fake-jpeg-bytes'], { type: 'image/jpeg' });

    useCaptureStore.getState().setCapture(image, {
      facingMode: 'environment',
      timestamp: '2026-12-02T10:00:00.000Z',
    });
    useCaptureStore.getState().setQuality({ passed: true });

    expect(useCaptureStore.getState().image).toBe(image);
  });

  it('replaces the previous image when a new one is captured', () => {
    const first = new Blob(['first'], { type: 'image/jpeg' });
    const second = new Blob(['second'], { type: 'image/jpeg' });

    useCaptureStore.getState().setCapture(first, {
      facingMode: 'environment',
      timestamp: '2026-12-02T10:00:00.000Z',
    });
    useCaptureStore.getState().setCapture(second, {
      facingMode: 'user',
      timestamp: '2026-12-02T10:01:00.000Z',
    });

    expect(useCaptureStore.getState().image).toBe(second);
    expect(useCaptureStore.getState().metadata?.facingMode).toBe('user');
  });
});
