import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { I18nProvider } from '@/i18n';
import { PasswordField } from './PasswordField';

/**
 * The password field's tests.
 *
 * <p><strong>Why the paste tests dispatch a REAL event.</strong> The refusal is an event
 * handler, so a test that only called a handler function would be testing the test. The
 * event is dispatched on the node exactly as the browser dispatches it, and the assertion
 * is on what the field HOLDS afterwards — which is the thing a user would notice.
 *
 * <p><strong>WHY THERE IS A CONTROL CASE.</strong> "The paste was refused" is satisfied by a
 * field that refuses everything, including the pastes it should allow. So one test proves
 * the refusal is SPECIFIC: a field that did not ask for it accepts the paste. Without that
 * pair, a component that dropped every paste would pass the whole suite.
 */

/**
 * Renders the field inside the i18n provider it needs.
 *
 * <p><strong>WHY THE LABEL IS HERE AND NOT IN THE COMPONENT.</strong> The component renders
 * the input and the toggle; the label and the error message belong to the page, because
 * the page owns the wording and the error. So the test supplies the label the way a page
 * does — which is also what proves the two halves fit together.
 *
 * @param props the props for the field under test.
 */
function renderField(props: Partial<React.ComponentProps<typeof PasswordField>> = {}) {
  return render(
    <I18nProvider initialLocale="en">
      <div className="field">
        <label className="field__label" htmlFor="password">
          Password
        </label>
        <PasswordField id="password" {...props} />
      </div>
    </I18nProvider>,
  );
}

/**
 * The field under test, found the way a page finds it.
 */
function theInput(): HTMLInputElement {
  return screen.getByLabelText(/^password$/i) as HTMLInputElement;
}

/**
 * Fires a paste carrying text, the way a browser does.
 *
 * <p><strong>WHY THE EVENT IS HAND-BUILT.</strong> jsdom has no {@code ClipboardEvent} and
 * no {@code DataTransfer}, so the test constructs the event and attaches the clipboard to
 * it. The handler under test only ever asks one thing of the event — whether it may go
 * ahead — so this is the whole of what it needs.
 *
 * <p><strong>AND WHY THE TEXT IS INSERTED AFTERWARDS.</strong> The {@code paste} event does
 * not itself put anything in the field; the browser's default action does that AFTER the
 * handlers have run. jsdom has no default action, so the test plays it: if the handler
 * called {@code preventDefault()}, the event comes back cancelled and the text is not
 * inserted. That is precisely the behaviour being tested — the refusal is the cancellation,
 * and the insertion is what the cancellation prevents.
 *
 * @param input the field the paste is aimed at.
 * @param text the text the clipboard holds.
 */
function pasteInto(input: HTMLInputElement, text: string) {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: { getData: () => text },
  });

  const allowed = input.dispatchEvent(event);
  if (!allowed) {
    return;
  }

  // THE BROWSER'S DEFAULT ACTION.
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;
  setter?.call(input, input.value + text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Fires a drag-and-drop of text onto the field.
 *
 * <p>A drop is a way into the field that never touches the {@code paste} event, so it has
 * to be exercised on its own.
 *
 * @param input the field the text is dropped onto.
 * @returns the dispatched event, so the test can ask whether it was cancelled.
 */
function dropTextOnto(input: HTMLInputElement): Event {
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', {
    value: { getData: () => 'DROPPED-TEXT' },
  });
  input.dispatchEvent(event);
  return event;
}

/**
 * The toggle button — the one control whose name does not say "password".
 */
function toggle() {
  return screen.getByRole('button', { name: /show|hide/i });
}

describe('PasswordField', () => {
  it('is hidden by default', () => {
    renderField();

    expect(theInput()).toHaveAttribute('type', 'password');
  });

  it('reveals the value when the eye is clicked, and hides it again', async () => {
    const user = userEvent.setup();
    renderField();

    const input = theInput();
    expect(input).toHaveAttribute('type', 'password');

    await user.click(toggle());
    expect(input).toHaveAttribute('type', 'text');

    await user.click(toggle());
    expect(input).toHaveAttribute('type', 'password');
  });

  it('keeps the value when the eye is clicked', async () => {
    const user = userEvent.setup();
    renderField();

    const input = theInput();
    await user.type(input, 'a-long-enough-password');

    await user.click(toggle());
    await user.click(toggle());

    expect(input).toHaveValue('a-long-enough-password');
  });

  it('still accepts typing', async () => {
    const user = userEvent.setup();
    renderField();

    const input = theInput();
    await user.type(input, 'typed by hand');

    expect(input).toHaveValue('typed by hand');
  });

  it('refuses a paste when the field was asked to block it', async () => {
    const user = userEvent.setup();
    renderField({ blockPaste: true });

    const input = theInput();
    await user.type(input, 'abc');
    pasteInto(input, 'PASTED-TEXT');

    expect(input).toHaveValue('abc');
  });

  it('refuses Ctrl+V and Cmd+V', async () => {
    const user = userEvent.setup();
    renderField({ blockPaste: true });

    const input = theInput();
    await user.type(input, 'abc');

    // WHY THE KEYS ARE PRESSED AND THE EVENT IS SENT.
    //
    // jsdom has no clipboard, so pressing Ctrl+V cannot paste anything by itself — a test
    // that only pressed the keys would pass against a component that blocked nothing,
    // because there was never any text to paste. So the keys ARE pressed and the paste
    // event the browser would have fired is sent, carrying text.
    //
    // <p><strong>AND WHY THE ASSERTION IGNORES A TRAILING "v".</strong> In a real browser
    // the Control key SUPPRESSES the character, so Ctrl+V types nothing at all. In jsdom
    // the modifier does not reach the key handler, so the harness types a literal "v".
    // That letter is indistinguishable from a "v" the user typed, and a component cannot
    // refuse one without refusing the other — a password that cannot contain the letter
    // "v" would be a worse product than one that cannot be pasted into. So the assertion
    // is on the PASTED TEXT, which is what the block is for, and not on that letter.
    await user.keyboard('{Control>}v{/Control}');
    await user.keyboard('{Meta>}v{/Meta}');
    pasteInto(input, 'PASTED-TEXT');

    // THE ASSERTION IS A PLAIN STRING TEST, NOT A NEGATED MATCHER.
    //
    // `toHaveValue` compares with `compareAsSet`, which does not understand an asymmetric
    // matcher — so `not.toHaveValue(expect.stringContaining(...))` would pass against ANY
    // value, including the very one it is meant to forbid. The value is read and the
    // check is made by hand, which is a real assertion.
    expect(input.value).not.toContain('PASTED-TEXT');
  });

  it('refuses a paste made through the context menu', async () => {
    const user = userEvent.setup();
    renderField({ blockPaste: true });

    const input = theInput();
    await user.type(input, 'abc');

    // THE CONTEXT MENU'S PASTE DISPATCHES THE SAME EVENT.
    //
    // There is no separate code path for "paste" from the menu: the menu item asks the
    // browser to paste, and the browser fires the event. So refusing the event refuses
    // the menu item too — which is why the menu itself is left alone.
    input.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    pasteInto(input, 'PASTED-TEXT');

    expect(input).toHaveValue('abc');
  });

  it('refuses text dropped into the field', async () => {
    const user = userEvent.setup();
    renderField({ blockPaste: true });

    const input = theInput();
    await user.type(input, 'abc');

    // A DRAG-AND-DROP FIRES NO PASTE EVENT.
    //
    // Dropping selected text into a field is a different way in, and it never reaches the
    // paste handler. A block that only watched for `paste` would be walked around.
    //
    // <p><strong>WHY THE ASSERTION IS ON THE EVENT AND NOT ON THE VALUE.</strong> jsdom
    // performs no default drop action — a browser would insert the dropped text unless
    // the handler cancelled it. So a test that watched the value would pass whether or
    // not the handler existed, because the text was never going to arrive. The thing the
    // handler does is CANCEL the drop, and that is what is asserted here.
    const event = dropTextOnto(input);

    expect(event.defaultPrevented).toBe(true);
    expect(input).toHaveValue('abc');
  });

  it('ACCEPTS a paste when the field did not ask for it', async () => {
    const user = userEvent.setup();
    renderField();

    const input = theInput();
    await user.type(input, 'abc');
    pasteInto(input, '-PASTED');

    // THE CONTROL CASE. The refusal tests above are only meaningful if a field that did
    // not ask for the refusal still takes the paste.
    expect(input).toHaveValue('abc-PASTED');
  });

  it('does not submit the form when the eye is clicked', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <I18nProvider initialLocale="en">
        <form onSubmit={onSubmit}>
          <PasswordField id="password" blockPaste />
          <button type="submit">Sign in</button>
        </form>
      </I18nProvider>,
    );

    await user.click(toggle());

    // A button inside a form submits that form unless it says otherwise. Clicking the
    // eye must not sign the user in with a password they had not finished typing.
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('names the eye without saying "password"', () => {
    renderField();

    // WHY THIS MATTERS.
    //
    // The button's accessible name is what the tests match on, and the password field is
    // found by its LABEL. A button named "Show password" would be matched by every
    // non-exact search for the password label — so every one of those searches would find
    // two things and throw. The button says whether the field is shown; the field's own
    // label says what it is.
    const button = toggle();
    expect(button).toHaveAccessibleName(/^(show|hide)$/i);
  });

  it('tells assistive technology whether the field is revealed', async () => {
    const user = userEvent.setup();
    renderField();

    const button = toggle();
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await user.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it('names the eye in Bangla', () => {
    render(
      <I18nProvider initialLocale="bn">
        <PasswordField id="password" />
      </I18nProvider>,
    );

    // The Bangla label must NOT contain the word for password, for the same reason the
    // English one must not.
    const button = screen.getByRole('button', { name: /দেখুন|লুকান/ });
    expect(button).toHaveAccessibleName(/^(দেখুন|লুকান)$/);
  });

  /*
   * THE REACT-HOOK-FORM INTEGRATION.
   *
   * <p><strong>WHY THESE EXIST AT ALL.</strong> Every other test here renders the field on
   * its own, and every one of them passed while the component was BROKEN inside a real
   * form: the controlled `value` and `onChange` props were applied after the
   * registration's spread, so an `undefined` `onChange` overwrote react-hook-form's own
   * handler and the form never saw a keystroke.
   *
   * <p>The field still looked right, and the value still appeared in it — the DOM holds
   * the value, not the form — so only the form's copy went stale. The password-set page
   * then compared the confirmation against a {@code watch} that never moved, and told two
   * identical passwords that they did not match.
   *
   * <p><strong>SO THE FORM'S OWN COPY IS ASSERTED.</strong> Not the DOM's value — the
   * form's. That is the thing the bug broke.
   */
  describe('inside a react-hook-form form', () => {
    /**
     * Renders a form with two password fields, the way the password-set page has them.
     *
     * @returns what the test needs to look at.
     */
    function renderForm() {
      let watched = { newPassword: '', confirmPassword: '' };

      function Form() {
        const { register, watch } = useForm({
          defaultValues: { newPassword: '', confirmPassword: '' },
        });
        watched = watch();

        return (
          <I18nProvider initialLocale="en">
            <form>
              <label htmlFor="newPassword">New password</label>
              <PasswordField id="newPassword" registration={register('newPassword')} />
              <label htmlFor="confirmPassword">Confirm</label>
              <PasswordField id="confirmPassword" registration={register('confirmPassword')} />
            </form>
          </I18nProvider>
        );
      }

      render(<Form />);

      return {
        get watched() {
          return watched;
        },
      };
    }

    it('keeps the form in step with what is typed', async () => {
      const user = userEvent.setup();
      const form = renderForm();

      await user.type(screen.getByLabelText('New password'), 'a-long-enough-password');

      // THE FORM'S COPY, NOT THE DOM'S. This is what the bug left stale.
      expect(form.watched.newPassword).toBe('a-long-enough-password');
    });

    it('lets two fields be compared against each other', async () => {
      const user = userEvent.setup();
      const form = renderForm();

      await user.type(screen.getByLabelText('New password'), 'a-long-enough-password');
      await user.type(screen.getByLabelText('Confirm'), 'a-long-enough-password');

      // THE PAGE COMPARES THESE TWO. If the form's copy of the first field never moved,
      // the comparison failed even though both fields held the same text.
      expect(form.watched.newPassword).toBe(form.watched.confirmPassword);
      expect(form.watched.confirmPassword).toBe('a-long-enough-password');
    });

    it('keeps the form in step after the eye is clicked', async () => {
      const user = userEvent.setup();
      const form = renderForm();

      await user.type(screen.getByLabelText('New password'), 'a-long-enough-password');

      // The form has TWO fields, so there are two eyes. This one belongs to the first
      // field — the one whose value the assertion is about.
      const firstEye = (): HTMLElement => {
        const eyes = screen.getAllByRole('button', { name: /^(show|hide)$/i });
        const eye = eyes[0];
        if (!eye) {
          throw new Error('the form rendered no eye to click');
        }
        return eye;
      };

      await user.click(firstEye());
      await user.click(firstEye());

      expect(form.watched.newPassword).toBe('a-long-enough-password');
    });
  });
});
