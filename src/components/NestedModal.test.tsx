import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { I18nProvider } from "@/i18n";
import { Modal } from "./Modal";

/**
 * A modal inside a modal.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The lightbox is rendered inside the
 * request detail's dialog, so the two are nested in the DOM. The lightbox is on top, and
 * closing it must close ONLY the lightbox: the reviewer who closes an enlarged face is
 * going back to the case, and a case that vanished along with the photograph would lose
 * the reviewer their place in the queue.
 *
 * <p>This is the trap the nesting creates. A click on the lightbox's backdrop is a click
 * on a descendant of the parent's dialog, so it bubbles up to the parent's own backdrop
 * handler — and the parent measures ITS OWN box, which the click is also outside of. So
 * both dialogs close for one click.
 */

/**
 * Renders a lightbox nested inside a detail modal.
 *
 * @returns the parent's and the lightbox's close spies
 */
function renderNested() {
  const onParentClose = vi.fn();
  const onLightboxClose = vi.fn();

  render(
    <I18nProvider initialLocale="en">
      <Modal isOpen onClose={onParentClose} title="The request" size="wide">
        <Modal
          isOpen
          onClose={onLightboxClose}
          title="Front of identity card"
          size="full"
          role="lightbox"
        >
          <img alt="Front of identity card" src="blob:mock" />
        </Modal>
      </Modal>
    </I18nProvider>,
  );

  return { onParentClose, onLightboxClose };
}

/**
 * Gives both dialogs a real box.
 *
 * <p><strong>WHY THE BOXES HAVE TO BE FAKED.</strong> The backdrop check is a
 * click-position test: it measures the panel and asks whether the click landed outside
 * it. jsdom does not lay out, so it reports a box of zeroes for everything — and a panel
 * with no measurable box is treated as "not closable by a backdrop click", which would
 * make these tests pass for the wrong reason. The parent is given the outer box and the
 * lightbox the inner one, and the click positions are chosen against them.
 */
function giveBothDialogsABox(): void {
  const dialogs = Array.from(document.querySelectorAll("dialog"));

  const parent = dialogs[0];
  const lightbox = dialogs[1];

  if (parent !== undefined) {
    parent.getBoundingClientRect = (): DOMRect =>
      ({
        left: 100,
        top: 100,
        right: 700,
        bottom: 600,
        width: 600,
        height: 500,
        x: 100,
        y: 100,
        toJSON: () => ({}),
      }) as DOMRect;
  }

  if (lightbox !== undefined) {
    lightbox.getBoundingClientRect = (): DOMRect =>
      ({
        left: 200,
        top: 200,
        right: 600,
        bottom: 500,
        width: 400,
        height: 300,
        x: 200,
        y: 200,
        toJSON: () => ({}),
      }) as DOMRect;
  }
}

/**
 * The lightbox's dialog.
 *
 * @returns the lightbox
 */
function lightboxDialog(): HTMLDialogElement {
  const dialog = document.querySelector(
    'dialog[data-modal-role="lightbox"]',
  ) as HTMLDialogElement | null;

  if (dialog === null) {
    throw new Error("the lightbox is not on the page");
  }

  return dialog;
}

describe("a modal inside a modal", () => {
  it("closes ONLY the lightbox when the lightbox's close button is pressed", () => {
    // THE BREAK: the lightbox's close button closes the parent as well, and the
    // reviewer loses the case they were reading.
    const { onParentClose, onLightboxClose } = renderNested();
    giveBothDialogsABox();

    // THE LIGHTBOX'S OWN CLOSE BUTTON. There are two "Close" buttons on the page —
    // the lightbox's and the parent's — and the lightbox's is the second one in the
    // DOM, because it is nested inside the parent's panel.
    const closeButtons = screen.getAllByRole("button", { name: "Close" });
    fireEvent.click(closeButtons[closeButtons.length - 1] as HTMLElement);

    expect(onLightboxClose).toHaveBeenCalledTimes(1);
    expect(onParentClose).not.toHaveBeenCalled();
  });

  it("closes ONLY the lightbox when the lightbox's backdrop is clicked", () => {
    // THE BREAK: a backdrop click on the lightbox bubbles up to the parent's own
    // backdrop handler, and the parent measures its own box — which the click is also
    // outside of. So one click closes both dialogs.
    const { onParentClose, onLightboxClose } = renderNested();
    giveBothDialogsABox();

    // THE CLICK IS OUTSIDE THE LIGHTBOX but INSIDE THE PARENT. It is the lightbox's
    // backdrop, and the parent must not hear about it.
    fireEvent.click(lightboxDialog(), { clientX: 650, clientY: 550 });

    expect(onLightboxClose).toHaveBeenCalledTimes(1);
    expect(onParentClose).not.toHaveBeenCalled();
  });

  it("closes ONLY the lightbox when its backdrop is clicked clear of the parent", () => {
    // THE OTHER HALF OF THE SAME BREAK. The lightbox's backdrop covers the whole
    // viewport, so most of it is also outside the PARENT's panel — the margin around
    // the parent is exactly where a reviewer clicks to dismiss a photograph. There the
    // parent's handler measures its own box, finds the click outside it, and closes
    // the case as well.
    const { onParentClose, onLightboxClose } = renderNested();
    giveBothDialogsABox();

    fireEvent.click(lightboxDialog(), { clientX: 900, clientY: 900 });

    expect(onLightboxClose).toHaveBeenCalledTimes(1);
    expect(onParentClose).not.toHaveBeenCalled();
  });

  it("still closes the lightbox when Escape is pressed on it", () => {
    // ESCAPE IS THE WAY OUT OF THE DIALOG, AND IT MUST STILL WORK WHEN THE LIGHTBOX
    // IS NESTED. The browser fires "cancel" for it.
    const { onParentClose, onLightboxClose } = renderNested();

    fireEvent(lightboxDialog(), new Event("cancel", { cancelable: true }));

    expect(onLightboxClose).toHaveBeenCalledTimes(1);
    expect(onParentClose).not.toHaveBeenCalled();
  });

  it("closes the parent when the PARENT's own backdrop is clicked", () => {
    // THE CONTROL CASE. The parent's backdrop is still clickable — the fix must not
    // turn the parent into a modal that cannot be dismissed.
    const { onParentClose, onLightboxClose } = renderNested();
    giveBothDialogsABox();

    const dialogs = Array.from(document.querySelectorAll("dialog"));
    fireEvent.click(dialogs[0] as HTMLDialogElement, {
      clientX: 900,
      clientY: 900,
    });

    expect(onParentClose).toHaveBeenCalledTimes(1);
    expect(onLightboxClose).not.toHaveBeenCalled();
  });
});
