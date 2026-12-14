import { describe, expect, it, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';

import { useObjectUrl } from './useObjectUrl';

/**
 * The object-URL hook's test.
 *
 * <p><strong>WHY THIS HOOK HAS A TEST AT ALL.</strong> A blob URL pins its blob's bytes
 * in memory until it is revoked, and the preview is where a photograph of a customer's
 * identity card lives. Two things therefore have to be true, and neither is visible in
 * the markup:
 *
 * <ul>
 *   <li>the URL does NOT CHANGE when the component re-renders — a changing {@code src}
 *       makes the customer's photograph flicker, which is exactly the "the photo does
 *       not stay" complaint; and</li>
 *   <li>the URL IS REVOKED when the blob is replaced or the component unmounts — an
 *       unrevoked URL keeps the photograph in memory for the life of the page.</li>
 * </ul>
 *
 * <p>Both are invisible to a test that only looks for an {@code <img>}, so they are
 * asserted here directly.
 */

/** The URLs this test created. */
let created: string[];

/** The URLs this test revoked. */
let revoked: string[];

/** The real createObjectURL, restored after each test. */
let realCreate: typeof URL.createObjectURL;

/** The real revokeObjectURL, restored after each test. */
let realRevoke: typeof URL.revokeObjectURL;

afterEach(() => {
  URL.createObjectURL = realCreate;
  URL.revokeObjectURL = realRevoke;
  created = [];
  revoked = [];
});

/**
 * Installs the spies.
 */
function spyOnObjectUrls(): void {
  created = [];
  revoked = [];

  realCreate = URL.createObjectURL.bind(URL);
  realRevoke = URL.revokeObjectURL.bind(URL);

  URL.createObjectURL = ((blob: Blob) => {
    const url = realCreate(blob);
    created.push(url);
    return url;
  }) as typeof URL.createObjectURL;

  URL.revokeObjectURL = ((url: string) => {
    revoked.push(url);
    realRevoke(url);
  }) as typeof URL.revokeObjectURL;
}

/**
 * A blob, distinct from every other one.
 */
function aBlob(marker: string): Blob {
  return new Blob([marker], { type: 'image/png' });
}

describe('the object-URL hook', () => {
  it('creates ONE url for a blob, and it is the SAME url on every render', () => {
    spyOnObjectUrls();

    const blob = aBlob('a');
    const { result, rerender } = renderHook(({ value }) => useObjectUrl(value), {
      initialProps: { value: blob as Blob | null },
    });

    const first = result.current;

    expect(first).not.toBeNull();
    expect(created).toHaveLength(1);

    // A RE-RENDER WITH THE SAME BLOB. The step re-renders whenever the upload state
    // changes, and the customer's photograph must not blink because of it.
    rerender({ value: blob });

    expect(result.current).toBe(first);
    expect(created).toHaveLength(1);
  });

  it('revokes the url when the blob is REPLACED', () => {
    spyOnObjectUrls();

    const { result, rerender } = renderHook(({ value }) => useObjectUrl(value), {
      initialProps: { value: aBlob('a') as Blob | null },
    });

    const first = result.current;

    // A RETAKE. The customer rejects the photograph and takes another one.
    rerender({ value: aBlob('b') });

    expect(result.current).not.toBe(first);
    expect(revoked).toEqual([first]);
  });

  it('revokes the url when the component UNMOUNTS', () => {
    spyOnObjectUrls();

    const { result, unmount } = renderHook(({ value }) => useObjectUrl(value), {
      initialProps: { value: aBlob('a') as Blob | null },
    });

    const url = result.current;
    expect(url).not.toBeNull();

    unmount();

    // Without this, the customer's photograph stays in memory until the page closes.
    expect(revoked).toEqual([url]);
  });

  it('has NO url when there is no blob, and creates none', () => {
    spyOnObjectUrls();

    const { result } = renderHook(({ value }) => useObjectUrl(value), {
      initialProps: { value: null as Blob | null },
    });

    expect(result.current).toBeNull();
    expect(created).toHaveLength(0);
  });

  it('creates a url for a blob that ARRIVES LATER', () => {
    spyOnObjectUrls();

    const { result, rerender } = renderHook(({ value }) => useObjectUrl(value), {
      initialProps: { value: null as Blob | null },
    });

    expect(result.current).toBeNull();

    rerender({ value: aBlob('a') });

    expect(result.current).not.toBeNull();
    expect(created).toHaveLength(1);
  });
});
