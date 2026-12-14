import { useEffect, useState } from 'react';

/**
 * An object URL for a blob, created once and revoked when it is replaced.
 *
 * <p><strong>WHY THIS EXISTS AND WHY IT IS NOT A ONE-LINER IN THE JSX.</strong> A blob
 * URL is the only way a browser will display a {@link Blob} in an {@code <img>}. The
 * obvious way to write it is inline:
 *
 * <pre>{@code
 * <img src={URL.createObjectURL(shot.image)} alt="..." />
 * }</pre>
 *
 * and that is wrong twice over.
 *
 * <p><strong>First, IT CREATES A NEW URL ON EVERY RENDER.</strong> The expression is
 * re-evaluated whenever React re-renders the component, and the previous URL is thrown
 * away still pointing at the same bytes. The customer watching the preview sees the
 * image flicker, because the {@code src} changes underneath them.
 *
 * <p><strong>Second, AND WORSE, IT LEAKS.</strong> A blob URL pins its blob's bytes in
 * memory until it is revoked. An URL that is never revoked keeps a photograph of the
 * customer's identity card alive for as long as the page is open — and this page holds
 * three of them. A customer who retakes a photograph a dozen times leaves a dozen
 * photographs of their national ID in memory, none of them garbage-collected.
 *
 * <p>So the URL is created in an effect, when the blob changes, and revoked in the
 * effect's cleanup. The pattern is the one {@code features/review/CaseImages.tsx} uses
 * for the reviewer's photographs, and it is the right one: the URL's lifetime is tied to
 * the blob's lifetime, not to a render's.
 *
 * <p><strong>AND WHY THE URL IS NULL UNTIL THE EFFECT RUNS.</strong> The effect runs
 * after the first paint, so on the very first render there is no URL yet. The caller
 * renders nothing until there is one — which is correct, because an {@code <img>} with
 * an empty {@code src} is a broken-image icon, not a photograph.
 *
 * @param blob the blob to show, or null when there is nothing to show
 * @returns the object URL, or null when there is nothing to show yet
 */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (blob === null || blob === undefined) {
      setUrl(null);
      return;
    }

    const created = URL.createObjectURL(blob);
    setUrl(created);

    // The URL IS REVOKED WHEN THE BLOB CHANGES OR THE COMPONENT GOES AWAY.
    //
    // Without this, every retake leaves the previous photograph's bytes pinned in
    // memory for the life of the page.
    return () => {
      URL.revokeObjectURL(created);
    };
  }, [blob]);

  return url;
}
