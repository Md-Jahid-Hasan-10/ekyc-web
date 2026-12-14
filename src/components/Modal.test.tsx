import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { I18nProvider } from "@/i18n";
import { Modal } from "./Modal";

/**
 * The modal dialog.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The modal is the frame the request
 * detail now sits in, and the request detail is where a reviewer decides a case. So the
 * three things that matter are that it opens, that it closes, and that a click inside it
 * does NOT close it — a reviewer clicking a photograph must not lose the case they are
 * reading.
 */

/**
 * Renders a modal.
 *
 * @param props the props to override
 * @returns the view and the close spy
 */
function renderModal(props: Partial<React.ComponentProps<typeof Modal>> = {}) {
  const onClose = props.onClose ?? vi.fn();

  const view = render(
    <I18nProvider initialLocale="en">
      <Modal
        isOpen={props.isOpen ?? true}
        onClose={onClose}
        title={props.title ?? "The request"}
        size={props.size}
        scrollable={props.scrollable}
        role={props.role}
      >
        <button type="button">A control inside the modal</button>
      </Modal>
    </I18nProvider>,
  );

  return { ...view, onClose };
}

/**
 * Gives the dialog a real box.
 *
 * <p><strong>WHY THE BOX HAS TO BE FAKED.</strong> The backdrop check is a
 * click-position test: it measures the panel and asks whether the click landed outside
 * it. jsdom does not lay out, so it reports a box of zeroes for everything — and a
 * panel with no measurable box is treated as "not closable by a backdrop click", which
 * would make the click-inside test pass for the wrong reason. So the geometry is given
 * here, and the click positions are chosen against it.
 */
function giveTheDialogABox(): void {
  const dialog = document.querySelector("dialog");
  if (dialog === null) {
    return;
  }

  dialog.getBoundingClientRect = (): DOMRect =>
    ({
      left: 100,
      top: 100,
      right: 500,
      bottom: 400,
      width: 400,
      height: 300,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    }) as DOMRect;
}

describe("the modal", () => {
  it("shows its title and its body", () => {
    renderModal();

    expect(screen.getByText("The request")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "A control inside the modal" }),
    ).toBeTruthy();
  });

  it("closes when the close button is pressed", () => {
    const { onClose } = renderModal();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes when the browser cancels it with Escape", () => {
    // ESCAPE IS THE WAY OUT OF A DIALOG, AND EVERY REVIEWER KNOWS IT. The browser
    // fires "cancel" for it, and the page has to hear about it — otherwise React
    // still believes the dialog is open and the page comes back with its scroll
    // locked and no dialog on it.
    const { onClose } = renderModal();

    const dialog = document.querySelector("dialog");
    expect(dialog).not.toBeNull();

    fireEvent(
      dialog as HTMLDialogElement,
      new Event("cancel", { cancelable: true }),
    );

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does NOT close when a control inside it is clicked", () => {
    // THE BREAK: the backdrop check is a click-position test, and a control inside the
    // panel is a click inside it. A modal that closed when the reviewer clicked a
    // photograph would lose the case they are reading.
    const { onClose } = renderModal();
    giveTheDialogABox();

    // THE CLICK IS INSIDE THE PANEL — at (200, 200), which is within the box above.
    fireEvent.click(
      screen.getByRole("button", { name: "A control inside the modal" }),
      {
        clientX: 200,
        clientY: 200,
      },
    );

    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes when the backdrop is clicked", () => {
    // THE CONTROL CASE FOR THE TEST ABOVE. A click outside the panel IS a click on
    // the backdrop, and a modal that cannot be dismissed by clicking around it is a
    // modal a reviewer has to hunt an Escape key for.
    const { onClose } = renderModal();
    giveTheDialogABox();

    const dialog = document.querySelector("dialog");
    expect(dialog).not.toBeNull();

    fireEvent.click(dialog as HTMLDialogElement, {
      clientX: 900,
      clientY: 900,
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("carries the role the page needs to tell it apart from a lightbox", () => {
    // THE REVIEW QUEUE'S SHORTCUTS READ THIS ATTRIBUTE. A reviewer looking at an
    // enlarged face is not deciding about it, so the queue asks the DOM whether a
    // lightbox is on top — and the DOM is the truth, because the browser opens and
    // closes the dialog itself.
    renderModal({ role: "lightbox" });

    expect(
      document.querySelector("dialog")?.getAttribute("data-modal-role"),
    ).toBe("lightbox");
  });

  it("locks the page behind it while it is open", () => {
    const { unmount } = renderModal();

    expect(document.body.style.overflow).toBe("hidden");

    unmount();

    // AND THE LOCK IS RELEASED. A page that stays locked after the dialog closes is a
    // page the reviewer cannot scroll.
    expect(document.body.style.overflow).not.toBe("hidden");
  });
});
