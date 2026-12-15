import { useState, type ChangeEventHandler } from 'react';
import type { UseFormRegister, FieldValues } from 'react-hook-form';
import { useTranslation } from '@/i18n';

/**
 * The password field.
 *
 * <p><strong>Why this component exists at all.</strong> There were six password inputs
 * across the three authentication pages and they were six copies of the same markup. Every
 * one of them needed the same two things — a way to see what was typed, and a way to refuse
 * a pasted password — and a copy is how one of them ends up with the toggle and the other
 * five without it. So the behaviour lives here once and the pages use it.
 *
 * <p><strong>WHY THE TOGGLE IS NOT INSIDE THE LABEL.</strong> A {@code <label>} that wraps
 * its input binds to the FIRST form control inside it, and a toggle button placed inside
 * that label would be the first — so the label would name the BUTTON and the input would
 * lose its accessible name. The label also carries its own text, so a button inside it
 * would change what {@code getByLabel} matches. The button is therefore a SIBLING of the
 * input, and the caller keeps the label and the error message in their own markup.
 *
 * <p><strong>WHY THE VALUE SURVIVES THE TOGGLE.</strong> React keeps the value in the DOM
 * node, and react-hook-form keeps its own copy; neither of them is disturbed by changing
 * the {@code type} attribute. Toggling is a change of how the field is DRAWN, not of what
 * it holds.
 *
 * <p><strong>WHY {@code blockPaste} IS OPT-IN AND DEFAULTS TO FALSE.</strong> Not every
 * masked field holds a password. The reviewer queue asks for a bearer token, and that page
 * documents the field as the place the reviewer PASTES it once. A field that refuses
 * pasting by default would be wrong there, so the default is the permissive one and the
 * password fields opt in.
 */
export interface PasswordFieldProps {
  /** The input's id — the label's `htmlFor` points at it. */
  id: string;
  /** react-hook-form's `register()` result, spread onto the input. */
  registration?: ReturnType<UseFormRegister<FieldValues>>;
  /** The controlled value, for a field that is not backed by react-hook-form. */
  value?: string;
  /** The controlled change handler. */
  onChange?: ChangeEventHandler<HTMLInputElement>;
  /** The browser's autofill hint — `current-password` or `new-password`. */
  autoComplete?: string;
  /** Extra classes on the input. */
  className?: string;
  /** Whether the field is in an error state, for the invalid border. */
  'aria-invalid'?: 'true' | 'false';
  /** The id of the error message, so a screen reader reads it with the field. */
  'aria-describedby'?: string;
  /** Whether pasted text is refused. False by default — see the note above. */
  blockPaste?: boolean;
}

/**
 * Refuses a paste.
 *
 * <p><strong>WHY THIS ONE HANDLER COVERS EVERY WAY OF PASTING.</strong> Ctrl+V, Cmd+V,
 * the middle mouse button, and the right-click menu's Paste all end at the SAME
 * {@code paste} event — the menu item does not have a private code path, it dispatches the
 * event the keyboard would have. So one handler that calls {@code preventDefault()} refuses
 * all four, and there is no need to intercept the keystrokes themselves.
 *
 * <p><strong>AND WHY THE CONTEXT MENU IS LEFT ALONE.</strong> Suppressing
 * {@code contextmenu} would remove the whole menu — including Copy, which is harmless. The
 * paste is what has to go, so the paste is what goes.
 */
function refusePaste(event: React.ClipboardEvent<HTMLInputElement>) {
  event.preventDefault();
}

/**
 * Refuses dropped text.
 *
 * <p><strong>WHY THE DROP IS BLOCKED TOO.</strong> Dragging selected text into a field
 * fires NO paste event at all — it is a different path into the same field, and a block
 * that only watched for {@code paste} would be walked straight around.
 */
function refuseDrop(event: React.DragEvent<HTMLInputElement>) {
  event.preventDefault();
}

/**
 * The open eye — the field is hidden, and clicking the icon reveals it.
 *
 * <p>The icon is decorative. The button's accessible label carries the meaning, so the
 * SVG is hidden from assistive technology and kept out of the tab order.
 */
function EyeIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/**
 * The crossed-out eye — the field is visible, and clicking the icon hides it again.
 */
function EyeOffIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c6.5 0 10 8 10 8a17.7 17.7 0 0 1-2.16 3.19" />
      <path d="M6.61 6.61A17.9 17.9 0 0 0 2 12s3.5 8 10 8a9.1 9.1 0 0 0 4.24-.99" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}

/**
 * The password field.
 *
 * @param props the field's configuration — see {@link PasswordFieldProps}.
 */
export function PasswordField({
  id,
  registration,
  value,
  onChange,
  autoComplete,
  className,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  blockPaste = false,
}: PasswordFieldProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  return (
    <div className="field__control-wrap">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        className={className ?? 'field__control field__control--with-toggle'}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        onPaste={blockPaste ? refusePaste : undefined}
        onDrop={blockPaste ? refuseDrop : undefined}
        {...registration}
        /*
         * THE CONTROLLED PROPS, AND WHY THEY ARE CONDITIONAL.
         *
         * <p><strong>WHY THIS IS NOT JUST SPREAD AFTER THE REGISTRATION.</strong> A field
         * backed by react-hook-form gets its value and its change handler from
         * {@code register()}. A field that is not — the reviewer's token — gets them as
         * props. If the controlled props were applied unconditionally, the `undefined`
         * ones would OVERWRITE the registration's handler, and the form would never see
         * the keystrokes.
         *
         * <p>And that failure is invisible in the obvious place: the field still looks
         * right, and the value still appears — because the DOM holds it — but the form's
         * copy never updates. A password-set page whose two fields compare against a
         * `watch` that never moves reports "the two passwords do not match" for two
         * identical passwords.
         *
         * <p><strong>SO THE CONTROLLED PROPS ARE APPLIED ONLY WHEN THEY WERE GIVEN.</strong>
         * `value !== undefined` means somebody passed a value, and a controlled field
         * always has one; `onChange !== undefined` means somebody passed a handler.
         */
        {...(value !== undefined ? { value } : {})}
        {...(onChange !== undefined ? { onChange } : {})}
      />

      {/*
       * THE TOGGLE.
       *
       * <p><strong>WHY IT IS {@code type="button"}.</strong> A button inside a form
       * submits that form unless it says otherwise, and this button lives inside the
       * sign-in form. Clicking the eye would sign the user in with a password they had not
       * finished typing.
       *
       * <p><strong>WHY THE LABEL DOES NOT SAY "PASSWORD".</strong> The label is what a
       * screen reader announces and what the tests match on. The field's own label already
       * says "Password" — the button says whether the field is being SHOWN or HIDDEN, and
       * that is the only thing the user needs to know about the button.
       */}
      <button
        type="button"
        className="field__toggle"
        aria-label={visible ? t('common.hide') : t('common.show')}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  );
}
