import { useEffect, useState } from "react";
import { useTranslation } from "@/i18n";
import { fetchCaseImage } from "./reviewApi";
import { Modal } from "@/components/Modal";

/**
 * The photographs of a case — the identity card and the selfie.
 *
 * <p><strong>WHY A REVIEWER HAS TO SEE THESE.</strong> A maker is asked to decide whether
 * the person in front of the case is the person in the documents. The step's RESULT says
 * whether the check was VERIFIED or BYPASSED, but it does not let anyone LOOK. A bypassed
 * case whose photograph nobody has seen is a case approved on the strength of a database
 * row.
 *
 * <p><strong>WHY THE IMAGES ARE FETCHED HERE AND NOT BUNDLED WITH THE CASE.</strong> The
 * case list must not pull down three photographs per row — a page of twenty cases would
 * be sixty images and nobody is looking at them. So the case carries the identifiers and
 * the images are fetched when a reviewer opens the case.
 *
 * <p><strong>AND WHY THE THUMBNAILS LOAD AS SOON AS THE CASE IS OPENED.</strong> A
 * reviewer who opens a case is going to look at the photographs — that is why they
 * opened it. Making them click a button first would add a step to every single look, and
 * the step would buy nothing: the images are wanted by the person who is already looking
 * at the case. So they load with the case and appear as thumbnails.
 *
 * <p><strong>AND WHY A THUMBNAIL OPENS THE PHOTOGRAPH RATHER THAN BEING THE
 * PHOTOGRAPH.</strong> A thumbnail is small. A reviewer deciding whether a face matches a
 * card needs to SEE the face, not a postage stamp of it — so clicking a thumbnail opens
 * the full image over the page, and there is no second download: the bytes are already
 * in the browser.
 *
 * <p><strong>AND WHY NO METADATA IS SHOWN.</strong> The photograph's byte size, its
 * SHA-256 and the device that took it are facts about the file, not about the person in
 * it. A reviewer is not adjudicating a checksum. So the tile carries a label and
 * nothing else.
 */

/**
 * One photograph's place on the page.
 */
interface CaseImage {
  /** The step the photograph belongs to. */
  stepType: "NID_VERIFICATION" | "FACE_VERIFICATION";
  /** Which side — 'FRONT', 'BACK' or 'SELFIE'. */
  side: "FRONT" | "BACK" | "SELFIE";
  /** The translation key for the label. */
  labelKey: string;
}

/**
 * The photographs a case can have.
 *
 * <p><strong>THE LIST IS FIXED, AND THE SIDE THAT IS ABSENT IS NOT RENDERED.</strong> A
 * case submitted before the back of the card was asked for has a front and no back, and
 * showing an empty slot labelled "Back of NID" would tell the reviewer a photograph is
 * missing when the bank simply never asked for one.
 */
const PHOTOGRAPHS: CaseImage[] = [
  {
    stepType: "NID_VERIFICATION",
    side: "FRONT",
    labelKey: "review.detail.nidFront",
  },
  {
    stepType: "NID_VERIFICATION",
    side: "BACK",
    labelKey: "review.detail.nidBack",
  },
  {
    stepType: "FACE_VERIFICATION",
    side: "SELFIE",
    labelKey: "review.detail.selfie",
  },
];

/**
 * The props.
 */
export interface CaseImagesProps {
  /** The record being looked at. */
  recordId: string;
  /** The card's result, as JSON, or null. */
  nidResult: string | null;
  /** The selfie's result, as JSON, or null. */
  faceResult: string | null;
}

/**
 * The photographs of one case.
 *
 * @param props the props
 * @returns the element
 */
export function CaseImages({
  recordId,
  nidResult,
  faceResult,
}: CaseImagesProps) {
  const { t } = useTranslation();

  /**
   * The photograph that is open in the lightbox, as a key into {@link PHOTOGRAPHS}.
   */
  const [open, setOpen] = useState<string | null>(null);

  /**
   * The loaded photographs, keyed by step and side.
   */
  const [loaded, setLoaded] = useState<Record<string, string>>({});

  /**
   * The photograph being loaded, or null.
   */
  const [loading, setLoading] = useState<string | null>(null);

  /**
   * The error from the last fetch, or null.
   */
  const [error, setError] = useState<string | null>(null);

  // THE PHOTOGRAPHS THIS CASE ACTUALLY HAS.
  //
  // A case has a card photograph if it has a card result, and a selfie photograph if it
  // has a selfie result. A case with neither — an old one, or one from a bank that never
  // asked — shows no photograph tiles at all.
  const hasCard = hasFacts(nidResult);
  const hasSelfie = hasFacts(faceResult);

  const available = PHOTOGRAPHS.filter((photograph) => {
    if (photograph.stepType === "FACE_VERIFICATION") {
      return hasSelfie;
    }
    // THE BACK OF THE CARD IS SHOWN ONLY WHEN THE CARD RESULT CLAIMS IT.
    //
    // The result carries the sides the platform holds, so a card that was captured front
    // only names one side — and the reviewer sees exactly the photograph that exists.
    return hasCard && claimsSide(nidResult, photograph.side);
  });

  /*
    THE THUMBNAILS LOAD WHEN THE CASE IS OPENED.

    <p><strong>WHY THE EFFECT DEPENDS ON THE LIST OF PHOTOGRAPHS.</strong> The list is
    derived from the case, and it changes when the case changes. Keying the effect on
    the list's contents means a case that changes — the reviewer opens a different one —
    fetches the new photographs and forgets the old ones.
  */
  const availableKey = available.map((photograph) => key(photograph)).join("|");

  useEffect(() => {
    if (available.length === 0) {
      return;
    }

    let cancelled = false;
    const created: string[] = [];

    setLoading(availableKey);

    /*
      THE PHOTOGRAPHS ARE FETCHED ONE AT A TIME.

      <p><strong>WHY NOT ALL THREE AT ONCE.</strong> Three parallel requests would all
      arrive before the reviewer could look at any of them, and the platform would carry
      the traffic of three photographs for a reviewer who might only look at one. One at
      a time means the first thumbnail appears as soon as its bytes do.
    */
    async function loadAll(): Promise<void> {
      for (const photograph of available) {
        const id = key(photograph);

        try {
          const blob = await fetchCaseImage(
            recordId,
            photograph.stepType,
            photograph.side,
          );

          if (cancelled) {
            return;
          }

          const url = URL.createObjectURL(blob);
          created.push(url);
          setLoaded((current) => ({ ...current, [id]: url }));
        } catch {
          if (cancelled) {
            return;
          }
          setError(t("review.detail.imageFailed"));
        }
      }

      if (!cancelled) {
        setLoading(null);
      }
    }

    void loadAll();

    return () => {
      cancelled = true;
      for (const url of created) {
        URL.revokeObjectURL(url);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId, availableKey, t]);

  if (!hasCard && !hasSelfie) {
    return null;
  }

  const openPhotograph =
    open === null ? undefined : available.find((item) => key(item) === open);

  return (
    <div>
      <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
        {t("review.detail.photographs")}
      </h3>

      {/*
        THE THUMBNAILS. A tile per photograph, each a button — because a tile that opens
        something is a button, and a screen reader has to be able to say so.
      */}
      <ul className="mt-3 flex flex-wrap gap-3">
        {available.map((photograph) => {
          const id = key(photograph);
          const url = loaded[id];
          const label = t(photograph.labelKey);

          return (
            <li key={id}>
              <button
                type="button"
                className="group flex w-32 flex-col gap-2 rounded-lg border border-ink-200
                  bg-white p-2 text-left transition-colors hover:border-brand-400
                  focus-visible:outline-2 focus-visible:outline-offset-2
                  disabled:cursor-not-allowed disabled:opacity-60"
                disabled={url === undefined}
                onClick={() => setOpen(id)}
              >
                <span
                  className="flex h-24 w-full items-center justify-center overflow-hidden
                    rounded-md bg-ink-100 text-ink-400"
                >
                  {url === undefined ? (
                    <span className="text-xs">
                      {loading === id
                        ? t("app.loading")
                        : t("review.detail.imageFailed")}
                    </span>
                  ) : (
                    <img
                      className="h-full w-full object-cover"
                      src={url}
                      alt={label}
                    />
                  )}
                </span>

                {/*
                  THE LABEL. Nothing else — no byte size, no checksum, no device. The
                  reviewer is deciding about a person, not about a file.
                */}
                <span className="text-xs leading-tight font-medium text-ink-700">
                  {label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {error !== null ? (
        <p className="mt-2 text-sm text-ink-600" role="status">
          {error}
        </p>
      ) : null}

      {/*
        THE LIGHTBOX. The photograph at the largest size the screen allows, over the
        page. The bytes are already in the browser — this opens what is loaded, so
        clicking a thumbnail is instant.
      */}
      <Modal
        isOpen={openPhotograph !== undefined}
        onClose={() => setOpen(null)}
        title={openPhotograph === undefined ? "" : t(openPhotograph.labelKey)}
        size="full"
        scrollable={false}
        role="lightbox"
      >
        {openPhotograph === undefined ? null : (
          <div className="flex items-center justify-center">
            <img
              className="max-h-[70vh] max-w-full rounded-lg object-contain"
              src={loaded[key(openPhotograph)]}
              alt={t(openPhotograph.labelKey)}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

/**
 * The key a photograph is stored under.
 */
function key(photograph: CaseImage): string {
  return `${photograph.stepType}:${photograph.side}`;
}

/**
 * Whether a result carries any facts at all.
 *
 * @param json the result, as the API carried it
 * @returns whether there is anything in it
 */
function hasFacts(json: string | null | undefined): boolean {
  return json !== null && json !== undefined && json.trim() !== "";
}

/**
 * Whether the card result claims to hold a given side.
 *
 * <p><strong>AND WHY AN UNREADABLE RESULT CLAIMS EVERY SIDE.</strong> The result names
 * the sides it holds under a {@code sides} LIST, and each entry carries its own
 * {@code side}. A result the platform cannot parse is a result from before the platform
 * named the sides — and a card that was captured before the back was asked for has a
 * front and no back. Guessing "no back" for an unreadable result would hide a
 * photograph that is there.
 *
 * @param json the card result, as the API carried it
 * @param side the side to look for
 * @returns whether the result claims that side
 */
function claimsSide(json: string | null | undefined, side: string): boolean {
  if (!hasFacts(json)) {
    return false;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json as string);
  } catch {
    return true;
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return true;
  }

  const record = parsed as Record<string, unknown>;
  const sides = record["sides"];

  if (sides === null || sides === undefined || typeof sides !== "object") {
    return true;
  }

  if (!Array.isArray(sides)) {
    return true;
  }

  return sides.some((entry) => {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      return false;
    }
    return (entry as Record<string, unknown>)["side"] === side;
  });
}
