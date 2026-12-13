import { useEffect, useState } from 'react';
import { useTranslation } from '@/i18n';
import { fetchCaseImage } from './reviewApi';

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
 * <p><strong>AND WHY THE PICTURES ARE LAZILY LOADED, ONE AT A TIME.</strong> The
 * reviewer decides when to look, and the platform does not fetch a photograph nobody
 * asked for. So each photograph is fetched when it is clicked, and the object URL is
 * revoked when it is replaced — an object URL that is never revoked keeps the bytes in
 * memory for the life of the page.
 *
 * <p><strong>AND WHY A MISSING PHOTOGRAPH SAYS SO RATHER THAN SHOWING A BROKEN IMAGE.</strong>
 * An old case was submitted before the platform stored photographs at all, so it has a
 * NID result and no image. That is a fact about the case and the reviewer needs to see
 * it, not an empty box.
 */

/**
 * One photograph's place on the page.
 */
interface CaseImage {
  /** The step the photograph belongs to. */
  stepType: 'NID_VERIFICATION' | 'FACE_VERIFICATION';
  /** Which side — 'FRONT', 'BACK' or 'SELFIE'. */
  side: 'FRONT' | 'BACK' | 'SELFIE';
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
    stepType: 'NID_VERIFICATION',
    side: 'FRONT',
    labelKey: 'review.detail.nidFront',
  },
  {
    stepType: 'NID_VERIFICATION',
    side: 'BACK',
    labelKey: 'review.detail.nidBack',
  },
  {
    stepType: 'FACE_VERIFICATION',
    side: 'SELFIE',
    labelKey: 'review.detail.selfie',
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
export function CaseImages({ recordId, nidResult, faceResult }: CaseImagesProps) {
  const { t } = useTranslation();

  /**
   * The photograph that is open, as a key into {@link PHOTOGRAPHS}.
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

  /**
   * Fetches a photograph and shows it.
   *
   * <p><strong>THE OBJECT URL IS REVOKED WHEN IT IS REPLACED.</strong> A blob URL that
   * is never revoked keeps its bytes alive until the page is closed, and a reviewer
   * working through a queue would leave a photograph of every case they opened in
   * memory.
   */
  useEffect(() => {
    if (open === null) {
      return;
    }

    let cancelled = false;
    let created: string | null = null;

    setLoading(open);
    setError(null);

    const photograph = PHOTOGRAPHS.find((item) => key(item) === open);
    if (photograph === undefined) {
      return;
    }

    void fetchCaseImage(recordId, photograph.stepType, photograph.side)
      .then((blob) => {
        if (cancelled) {
          return;
        }
        created = URL.createObjectURL(blob);
        setLoaded((current) => ({ ...current, [open]: created as string }));
      })
      .catch(() => {
        if (!cancelled) {
          setError(t('review.detail.imageFailed'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(null);
        }
      });

    return () => {
      cancelled = true;
      if (created !== null) {
        URL.revokeObjectURL(created);
      }
    };
  }, [open, recordId, t]);

  // THE PHOTOGRAPHS THIS CASE ACTUALLY HAS.
  //
  // A case has a card photograph if it has a card result, and a selfie photograph if it
  // has a selfie result. A case with neither — an old one, or one from a bank that never
  // asked — shows no photograph buttons at all.
  const hasCard = hasFacts(nidResult);
  const hasSelfie = hasFacts(faceResult);

  const available = PHOTOGRAPHS.filter((photograph) => {
    if (photograph.stepType === 'FACE_VERIFICATION') {
      return hasSelfie;
    }
    // THE BACK OF THE CARD IS SHOWN ONLY WHEN THE CARD RESULT CLAIMS IT.
    //
    // The result carries the sides the platform holds, so a card that was captured front
    // only names one side — and the reviewer sees exactly the photograph that exists.
    return hasCard && claimsSide(nidResult, photograph.side);
  });

  if (!hasCard && !hasSelfie) {
    return null;
  }

  return (
    <div>
      <h3 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
        {t('review.detail.photographs')}
      </h3>

      <ul className="mt-2 flex flex-wrap gap-2">
        {available.map((photograph) => {
          const id = key(photograph);
          const url = loaded[id];

          return (
            <li key={id}>
              {url === undefined ? (
                <button
                  type="button"
                  className="btn btn--secondary"
                  disabled={loading === id}
                  onClick={() => setOpen(id)}
                >
                  {loading === id
                    ? t('app.loading')
                    : t(photograph.labelKey)}
                </button>
              ) : (
                <figure className="flex flex-col gap-1">
                  <img
                    className="max-h-64 rounded-lg border border-ink-200"
                    src={url}
                    alt={t(photograph.labelKey)}
                  />
                  <figcaption className="text-xs text-ink-600">
                    {t(photograph.labelKey)}
                  </figcaption>
                </figure>
              )}
            </li>
          );
        })}
      </ul>

      {error !== null ? (
        <p className="field__note" role="status">
          {error}
        </p>
      ) : null}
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
  return json !== null && json !== undefined && json.trim() !== '';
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

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return true;
  }

  const record = parsed as Record<string, unknown>;
  const sides = record['sides'];

  if (sides === null || sides === undefined || typeof sides !== 'object') {
    return true;
  }

  if (!Array.isArray(sides)) {
    return true;
  }

  return sides.some((entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      return false;
    }
    return (entry as Record<string, unknown>)['side'] === side;
  });
}
