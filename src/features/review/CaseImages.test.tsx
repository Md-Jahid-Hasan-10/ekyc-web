import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { I18nProvider } from "@/i18n";
import { CaseImages } from "./CaseImages";

/**
 * The photographs of a case.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> A maker is asked to decide whether the
 * person in front of the case is the person in the documents, and the photographs are the
 * only way to look. So three things matter:
 *
 * <ol>
 *   <li><strong>THE THUMBNAILS LOAD WHEN THE CASE IS OPENED.</strong> A reviewer who
 *       opens a case is going to look at the photographs — that is why they opened it.
 *       Making them click a button first would add a step to every look.</li>
 *   <li><strong>A THUMBNAIL OPENS THE PHOTOGRAPH.</strong> A thumbnail is small, and a
 *       reviewer deciding whether a face matches a card needs to SEE the face.</li>
 *   <li><strong>NO METADATA IS SHOWN.</strong> The byte size, the SHA-256 and the device
 *       that took the picture are facts about a file, not about the person in it. A
 *       reviewer is not adjudicating a checksum.</li>
 * </ol>
 */

/**
 * The card's result, as the API carries it: the sides the platform holds.
 */
const NID_RESULT = JSON.stringify({
  status: "VERIFIED",
  checked: true,
  sides: [{ side: "FRONT" }, { side: "BACK" }],
});

/**
 * The selfie's result.
 */
const FACE_RESULT = JSON.stringify({ matched: true });

/**
 * A fetch stub that answers the image route with a blob.
 *
 * <p><strong>THE STUB ANSWERS BYTES, NOT JSON.</strong> The photographs are blobs — the
 * API client calls {@code response.blob()} — so a stub that answered with the JSON
 * envelope would hand the component a string where it expects a Blob, and the object URL
 * it builds would be about nothing.
 */
function imageResponse(): Response {
  return {
    ok: true,
    status: 200,
    headers: {
      get: (name: string) => (name === "X-Correlation-Id" ? "req-1" : null),
    },
    blob: () => Promise.resolve(new Blob(["bytes"], { type: "image/jpeg" })),
    json: () =>
      Promise.resolve({ data: null, error: null, requestId: "req-1" }),
  } as unknown as Response;
}

/**
 * Renders the photographs.
 */
function renderImages(
  nidResult: string | null = NID_RESULT,
  faceResult: string | null = FACE_RESULT,
) {
  return render(
    <I18nProvider initialLocale="en">
      <CaseImages
        recordId="sess-1"
        nidResult={nidResult}
        faceResult={faceResult}
      />
    </I18nProvider>,
  );
}

/**
 * The URLs the stubbed fetch was asked for.
 */
function imageUrls(): string[] {
  const mock = globalThis.fetch as unknown as {
    mock: { calls: unknown[][] };
  };
  return mock.mock.calls.map((call) => String(call[0]));
}

describe("the photographs of a case", () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(async () =>
      imageResponse(),
    ) as unknown as typeof fetch;

    // THE OBJECT URL IS THE BROWSER'S, AND jsdom DOES NOT HAVE ONE. The component
    // builds one per photograph, so the stub stands in for the browser — and it has to
    // stand in for the REVERSE too, because the component revokes the URLs when the
    // case is closed and a missing method would throw on the way out.
    if (typeof URL.createObjectURL !== "function") {
      URL.createObjectURL = vi.fn(() => "blob:mock");
    }
    if (typeof URL.revokeObjectURL !== "function") {
      URL.revokeObjectURL = vi.fn();
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
  });

  it("loads the thumbnails when the case is opened, without a click", async () => {
    // THE BREAK: the photographs are not fetched until something is clicked. A reviewer
    // who opened a case to look at the face would find an empty box.
    renderImages();

    await waitFor(() => {
      expect(
        imageUrls().some((url) =>
          url.includes("/images/NID_VERIFICATION/FRONT"),
        ),
      ).toBe(true);
    });

    expect(
      imageUrls().some((url) => url.includes("/images/NID_VERIFICATION/BACK")),
    ).toBe(true);
    expect(
      imageUrls().some((url) =>
        url.includes("/images/FACE_VERIFICATION/SELFIE"),
      ),
    ).toBe(true);
  });

  it("shows a thumbnail per photograph, labelled", async () => {
    renderImages();

    await waitFor(() => {
      expect(screen.getByAltText("Front of identity card")).toBeTruthy();
    });

    expect(screen.getByAltText("Back of identity card")).toBeTruthy();
    expect(screen.getByAltText("Selfie")).toBeTruthy();
  });

  it("opens the photograph when the thumbnail is clicked", async () => {
    // THE BREAK: the thumbnail is the photograph, and clicking it does nothing. The
    // reviewer asked to see the face and got a postage stamp of it.
    renderImages();

    await waitFor(() => {
      expect(screen.getByAltText("Front of identity card")).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Front of identity card/i }),
    );

    // THE ENLARGED COPY. There is one thumbnail and one enlarged image, and they are
    // different elements — the enlarged one is the one the reviewer is looking at.
    await waitFor(() => {
      const enlarged = document.querySelectorAll(
        'img[alt="Front of identity card"]',
      );
      expect(enlarged.length).toBe(2);
    });

    const enlarged = Array.from(
      document.querySelectorAll<HTMLImageElement>(
        'img[alt="Front of identity card"]',
      ),
    )[1] as HTMLImageElement | undefined;
    expect(enlarged?.className).toContain("max-h-[70vh]");
  });

  it("shows NO metadata about the photograph", async () => {
    // THE BREAK: the tile starts carrying the byte size, the SHA-256 and the device
    // that took the picture. Those are facts about a FILE, and a reviewer is deciding
    // about a PERSON.
    renderImages();

    await waitFor(() => {
      expect(screen.getByAltText("Selfie")).toBeTruthy();
    });

    const text = document.body.textContent ?? "";
    expect(text).not.toContain("SHA");
    expect(text).not.toContain("sha256");
    expect(text).not.toContain("bytes");
    expect(text).not.toContain("device");
  });

  it("shows no tile for the BACK of a card that was captured front only", async () => {
    // A CASE SUBMITTED BEFORE THE BACK OF THE CARD WAS ASKED FOR has a front and no
    // back. An empty slot labelled "Back of identity card" would tell the reviewer a
    // photograph is missing when the bank simply never asked for one.
    renderImages(
      JSON.stringify({
        status: "VERIFIED",
        checked: true,
        sides: [{ side: "FRONT" }],
      }),
    );

    await waitFor(() => {
      expect(screen.getByAltText("Front of identity card")).toBeTruthy();
    });

    expect(screen.queryByAltText("Back of identity card")).toBeNull();
    expect(imageUrls().some((url) => url.includes("/BACK"))).toBe(false);
  });

  it("shows no tiles at all for a case with no photographs", async () => {
    renderImages(null, null);

    await waitFor(() => {
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    expect(screen.queryByAltText("Front of identity card")).toBeNull();
  });
});
