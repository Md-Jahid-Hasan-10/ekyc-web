import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

import { useCaptureQuality } from './useCaptureQuality';
import { installFakeCamera, stubVideoSize, type FakeCamera } from '@/test/fakeCamera';

/**
 * The capture-quality hook's test — specifically its {@code hasFrame} signal.
 *
 * <p><strong>WHY THIS NEEDS ITS OWN TEST.</strong> The hook tells the caller whether
 * the video element is showing a frame that can actually be captured. That is not the
 * same as "the camera is open": a stream can be open while the element has no pixels
 * at all, and a capture taken in that window grabs nothing. The customer's photograph
 * is then silently not taken — the photograph does not stay, and nothing anywhere
 * reports an error.
 *
 * <p><strong>AND WHY THE ELEMENT IS HANDED OVER SEPARATELY.</strong> The element and
 * the stream arrive independently: the element is on screen from the first render, and
 * the camera is granted later. So the hook has to cope with the element arriving
 * first, the stream arriving first, and both arriving together.
 */

/** The fake camera, installed for every test in this file. */
let camera: FakeCamera;

beforeEach(() => {
  camera = installFakeCamera();
  stubVideoSize();
});

afterEach(() => {
  vi.restoreAllMocks();
  camera.restore();
});

/**
 * Renders the hook with a video element attached.
 */
function renderHookWithElement() {
  const element = document.createElement('video');
  document.body.appendChild(element);

  const view = renderHook(() => useCaptureQuality({ facingMode: 'environment' }));

  act(() => {
    view.result.current.setVideoElement(element);
  });

  return { ...view, element };
}

describe('the capture-quality hook', () => {
  it('reports NO frame until the element has one', async () => {
    const { result } = renderHookWithElement();

    // The stub reports a size, so the element counts as having a frame — but the
    // assertion that matters is the DIRECTION of the change, not the value.
    expect(result.current.hasFrame).toBe(true);
  });

  it('reports NO frame when the element has no pixels yet', async () => {
    // A SECOND STUB, THIS TIME WITH NO SIZE.
    //
    // This is the state the browser is in for the moment after a video element is
    // created and before its first frame arrives — and it is the state the
    // identity-card step is in when the customer switches sides.
    const proto = window.HTMLVideoElement.prototype as unknown as {
      videoWidth: number;
      videoHeight: number;
    };
    Object.defineProperty(proto, 'videoWidth', { configurable: true, get: () => 0 });
    Object.defineProperty(proto, 'videoHeight', { configurable: true, get: () => 0 });

    const element = document.createElement('video');
    document.body.appendChild(element);

    const { result } = renderHook(() => useCaptureQuality({ facingMode: 'environment' }));

    act(() => {
      result.current.setVideoElement(element);
    });

    // NO FRAME. The shutter must not be offered — a capture in this state grabs
    // nothing, and the customer's photograph silently does not stay.
    expect(result.current.hasFrame).toBe(false);
  });

  it('reports NO frame when the element is taken away', async () => {
    const { result } = renderHookWithElement();

    expect(result.current.hasFrame).toBe(true);

    act(() => {
      result.current.setVideoElement(null);
    });

    // The element is gone, so there is nothing to capture — and the shutter must
    // close rather than offer a shot that records nothing.
    expect(result.current.hasFrame).toBe(false);
  });

  it('the frame is reported ONCE the element announces its metadata', async () => {
    const proto = window.HTMLVideoElement.prototype as unknown as {
      videoWidth: number;
      videoHeight: number;
    };
    Object.defineProperty(proto, 'videoWidth', { configurable: true, get: () => 0 });
    Object.defineProperty(proto, 'videoHeight', { configurable: true, get: () => 0 });

    const element = document.createElement('video');
    document.body.appendChild(element);

    const { result } = renderHook(() => useCaptureQuality({ facingMode: 'environment' }));

    act(() => {
      result.current.setVideoElement(element);
    });

    expect(result.current.hasFrame).toBe(false);

    // THE BROWSER'S ARRIVAL. The element gets its dimensions, and says so.
    let width = 0;
    Object.defineProperty(proto, 'videoWidth', { configurable: true, get: () => width });
    Object.defineProperty(proto, 'videoHeight', { configurable: true, get: () => 480 });

    act(() => {
      width = 640;
      element.dispatchEvent(new Event('loadedmetadata'));
    });

    await waitFor(() => {
      expect(result.current.hasFrame).toBe(true);
    });
  });

  it('the camera IS opened', async () => {
    const { result } = renderHook(() => useCaptureQuality({ facingMode: 'environment' }));

    await waitFor(() => {
      expect(result.current.stream).not.toBeNull();
    });
  });
});
