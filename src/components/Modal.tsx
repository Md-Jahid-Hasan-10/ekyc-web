import { useEffect, useRef } from "react";
import { useTranslation } from "@/i18n";

/**
 * A modal dialog.
 *
 * <p><strong>WHY A NATIVE {@code <dialog>} AND NOT A HAND-ROLLED OVERLAY.</strong> A
 * modal that traps focus, moves focus into itself on open, restores focus to whatever
 * opened it, and closes on Escape is a lot of behaviour to get right by hand — and getting
 * it wrong makes the page unusable for the people who need it most. The browser's own
 * dialog element does all four things, correctly, in every browser the app supports, and
 * it does them for free. So the app uses it rather than a dependency.
 *
 * <p><strong>AND WHY THE OVERLAY STYLES ARE SET HERE AND NOT IN THE CSS FILE.</strong> A
 * native dialog's backdrop is a pseudo-element the page cannot select by class, so it is
 * styled from the component that owns the dialog. The panel itself uses the app's own
 * {@code .card} class, so a modal looks like the rest of the app rather than like a
 * different product.
 *
 * <p><strong>AND WHY THE SCROLL LOCK IS DONE ON THE BODY.</strong> A modal over a page
 * that scrolls behind it reads as broken — the page appears to move when the reviewer
 * drags near the edge. The body's overflow is hidden while the dialog is open and put
 * back when it closes.
 */
export interface ModalProps {
  /** Whether the dialog is open. */
  isOpen: boolean;
  /** Called when the reviewer closes the dialog — the close button, Escape, or a click on the backdrop. */
  onClose: () => void;
  /** The dialog's title, shown in its own heading. */
  title: string;
  /** The dialog's body. */
  children: React.ReactNode;
  /**
   * How wide the panel is.
   *
   * <p><strong>THE DETAIL IS WIDE AND THE LIGHTBOX IS WIDER.</strong> A request detail
   * carries a facts grid, a nominees list and a set of photographs, and on a narrow
   * panel they stack into a column that has to be scrolled through to be read. The
   * lightbox holds one photograph, and the point of it is that the photograph is as large
   * as the screen allows.
   */
  size?: "default" | "wide" | "full";
  /**
   * Whether the dialog's body may scroll.
   *
   * <p><strong>THE DETAIL SCROLLS AND THE LIGHTBOX DOES NOT.</strong> A request detail is
   * taller than the viewport and has to scroll. A lightbox holds one image, and the image
   * itself is what should be scaled to fit — so the panel does not scroll, the image does
   * the fitting.
   */
  scrollable?: boolean;
  /**
   * What this dialog IS, for the page that owns it.
   *
   * <p><strong>WHY THE ROLE IS CARRIED IN THE DOM AND NOT IN A STORE.</strong> The review
   * queue binds its approve and reject shortcuts to the DOCUMENT, so it needs to know
   * whether a lightbox is on top of the case — a reviewer looking at an enlarged face is
   * not deciding about it. A second piece of state saying "the lightbox is open" could
   * disagree with the DOM: the browser opens and closes the dialog itself, and the
   * element's {@code open} attribute is the truth. So the role is written into the
   * element, and the page reads it from there.
   */
  role?: "detail" | "lightbox";
}

/**
 * The modal dialog.
 *
 * @param props the props
 * @returns the element
 */
export function Modal({
  isOpen,
  onClose,
  title,
  children,
  size = "default",
  scrollable = true,
  role = "detail",
}: ModalProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  /*
    THE DIALOG IS OPENED AND CLOSED BY THE BROWSER, NOT BY A CLASS.

    <p><strong>WHY {@code showModal()} IS CALLED FROM AN EFFECT AND NOT AT RENDER.</strong>
    A dialog that is open before React has mounted it cannot be closed by React, and the
    browser throws when a dialog is opened while another is open. The effect is the only
    place where the DOM is known to be ready.

    <p><strong>AND THE CALL IS GUARDED, BECAUSE NOT EVERY DOM HAS IT.</strong>
    {@code showModal()} is the standard, and every browser the app supports has it — but a
    DOM that does not implement it must not take the whole page down with a
    {@code TypeError}. The guard is not a way of making the modal work without the
    browser's help: the element is still rendered, and it is the browser that decides
    whether it is shown as a modal or as an ordinary block. The guard exists so that a
    missing method degrades into a plain panel rather than into a blank page.
  */
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }

    if (isOpen && !dialog.open) {
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    } else if (!isOpen && dialog.open) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
  }, [isOpen]);

  /*
    THE PAGE BEHIND DOES NOT SCROLL WHILE THE DIALOG IS OPEN.

    <p>See the class comment. The body's overflow is restored on the way out, including
    when the dialog is closed by Escape — which is why the cleanup runs on every close
    rather than only when the component unmounts.
  */
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  /*
    THE BROWSER'S OWN "CLOSE" EVENT IS THE ONE THAT COUNTS.

    <p><strong>WHY THE CLOSE HANDLER IS ON THE DIALOG AND NOT ONLY ON THE BUTTON.</strong>
    Escape closes the dialog, and the "cancel" event is what the browser fires when the
    user does that. If the handler were only on the button, Escape would close the dialog
    without telling React — and React would still believe the dialog was open, so the
    page would come back with its scroll locked and no dialog on it.

    <p>So the dialog's cancel event is cancelled and turned back into the same callback,
    and the same is done for a click on the backdrop.

    <p><strong>AND WHY A NESTED DIALOG IS NOT ALLOWED TO REACH THIS ONE.</strong> The
    lightbox is rendered inside the request detail's dialog, so the two are nested in the
    DOM. An event raised by the lightbox bubbles up to this dialog's handlers, and this
    dialog would then close as well — the reviewer who dismisses an enlarged face would
    lose the case they were reading. The dialog therefore asks whether the event came
    from a dialog nested inside it, and ignores it if it did.
  */
  function handleCancel(event: React.SyntheticEvent<HTMLDialogElement>): void {
    // THE ESCAPE BELONGS TO A DIALOG NESTED INSIDE THIS ONE. The browser fires
    // "cancel" for the dialog the reviewer is actually in, and it bubbles up to this
    // one — which would close the case as well as the photograph.
    if (cameFromNestedDialog(event.target)) {
      return;
    }

    event.preventDefault();
    onClose();
  }

  /**
   * Whether the event came from a dialog nested inside this one.
   *
   * <p><strong>WHY THIS IS ASKED RATHER THAN ASSUMED.</strong> The lightbox lives inside
   * the request detail's dialog in the DOM. So the lightbox's own close button, its
   * Escape key and its backdrop click all reach this dialog's handlers as they bubble up
   * — and this dialog would close too, taking the case with it. An event that began
   * inside a nested dialog belongs to that dialog alone.
   *
   * <p><strong>AND WHY EVERY NESTED DIALOG IS CHECKED, NOT JUST THE FIRST.</strong> A
   * dialog inside a dialog inside a dialog is not a shape the app has today, but the
   * check that answers "is there a dialog inside this one?" should not depend on how
   * many there are — a check that only looked at the first would let the third level's
   * events through the second.
   *
   * @param target the element the event started on
   * @returns whether the event began inside a dialog nested in this one
   */
  function cameFromNestedDialog(target: EventTarget | null): boolean {
    const dialog = dialogRef.current;
    if (dialog === null || !(target instanceof Node)) {
      return false;
    }

    const nested = Array.from(dialog.querySelectorAll("dialog"));

    return nested.some((child) => target === child || child.contains(target));
  }

  /**
   * Closes this dialog, and stops the click from reaching any dialog around it.
   *
   * <p><strong>WHY THE EVENT IS STOPPED HERE AND NOT ONLY CHECKED FOR FURTHER UP.</strong>
   * The close button is a React element, so the click is a synthetic event that travels
   * through React's tree — and the request detail's dialog is an ancestor of it in the
   * DOM. Stopping the event at the button means the ancestor never hears about the
   * click at all, which is stronger than the ancestor deciding to ignore it. The check
   * in {@link cameFromNestedDialog} is the second line of defence for the events React
   * does not own — the browser's own "cancel", and a click on the backdrop.
   */
  function handleClose(event: React.MouseEvent<HTMLButtonElement>): void {
    event.stopPropagation();
    onClose();
  }

  /**
   * Whether the click landed on the backdrop rather than on the panel.
   *
   * <p><strong>WHY THIS IS MEASURED RATHER THAN GUESSED.</strong> A click on the panel
   * bubbles up to the dialog too, so the naive handler closes the dialog when the
   * reviewer clicks a photograph. The dialog's own box is measured, and a click outside
   * it is a click on the backdrop.
   */
  function handleClick(event: React.MouseEvent<HTMLDialogElement>): void {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }

    // THE CLICK BELONGS TO A DIALOG NESTED INSIDE THIS ONE. The lightbox is on top and
    // handles its own clicks; this dialog must not answer for them.
    if (cameFromNestedDialog(event.target)) {
      return;
    }

    const bounds = dialog.getBoundingClientRect();

    // A DOM THAT DOES NOT LAY OUT reports a box of zeroes, and every click would then
    // fall outside it — so the dialog would close the moment it was clicked. A panel
    // with no measurable box is not closed by a backdrop click.
    if (bounds.width === 0 && bounds.height === 0) {
      return;
    }

    const outside =
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom;

    if (outside) {
      onClose();
    }
  }

  const width =
    size === "full" ? "max-w-6xl" : size === "wide" ? "max-w-4xl" : "max-w-lg";

  return (
    <dialog
      ref={dialogRef}
      className={`m-auto w-[calc(100vw-2rem)] ${width} rounded-xl border border-ink-200 bg-white p-0 text-ink-900 shadow-xl backdrop:bg-ink-950/60`}
      aria-label={title}
      data-modal-role={role}
      onCancel={handleCancel}
      onClick={handleClick}
    >
      <div className="flex items-start justify-between gap-4 border-b border-ink-200 px-5 py-4">
        <h2 className="card__title">{title}</h2>
        <button
          type="button"
          className="btn btn--ghost btn--sm shrink-0"
          onClick={handleClose}
        >
          {t("app.close")}
        </button>
      </div>

      <div
        className={
          scrollable ? "max-h-[75vh] overflow-y-auto px-5 py-5" : "px-5 py-5"
        }
      >
        {children}
      </div>
    </dialog>
  );
}
