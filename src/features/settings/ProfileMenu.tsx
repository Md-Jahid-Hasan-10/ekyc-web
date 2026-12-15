import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { SignOutButton } from '@/features/auth/SignOutButton';
import { useStaffStore } from '@/stores/staffStore';

/**
 * THE PROFILE MENU.
 *
 * <p><strong>IT IS A BUTTON AND A MENU, NOT A SELECT.</strong> A select would be simpler
 * to build, and the shell already has one — the language switcher. But a select that
 * navigates is a select whose value changes under the user without their choosing, and a
 * profile menu holds more than a choice: it holds the person's own name and role, and
 * the thing they came to do is an ACTION. So it is a button that opens a menu.
 *
 * <p><strong>AND THE MENU IS REACHED WITH THE KEYBOARD.</strong> Escape closes it, Tab
 * moves out of it, and the button's {@code aria-expanded} says whether it is open. A
 * dropdown that a keyboard cannot get out of is a dropdown that traps the user on a page
 * they have already left.
 *
 * <p><strong>IT IS STAFF CHROME, AND IT IS DRAWN ONLY FOR STAFF.</strong> A customer
 * holds no staff credential and has no profile to manage, so the menu is not on the
 * customer's surfaces at all. The shell decides that, using the same route test the
 * sign-out button uses — see {@link isStaffRoute}.
 *
 * <p><strong>AND THE SIGN-OUT LIVES INSIDE IT, BELOW THE SETTINGS LINK.</strong> It used
 * to sit in the header beside the profile button, as a second button of its own. Two
 * buttons side by side in a header bar said two unrelated things — one said who you are,
 * the other said you may leave — and a header is the most crowded strip on the page. The
 * menu is the one place that already gathers what belongs to the person's own account:
 * their identity, their role, their settings. Signing out is the last thing a person does
 * with their own account, so it belongs there too, under the settings it comes after.
 */
export function ProfileMenu() {
  const { t } = useTranslation();
  const email = useStaffStore((state) => state.email);
  const roleLabel = useStaffStore((state) => state.roleLabel);
  const roles = useStaffStore((state) => state.roles);

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  /*
   * THE MENU CLOSES WHEN THE USER LEAVES IT.
   *
   * <p>Three ways out, and all three are needed. A click OUTSIDE the menu dismisses it —
   * that is what a click anywhere else means. Escape dismisses it — that is the keyboard's
   * way of saying "not that". And Tab dismisses it — because focus has left, and a menu
   * that is still open but no longer holds focus is a menu the user has lost.
   */
  useEffect(() => {
    if (!open) {
      return;
    }

    const onPointerDown = (event: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false);
        // AND THE FOCUS GOES BACK TO THE BUTTON. Escape that closes a menu and leaves
        // the focus on a menu item that no longer exists sends the next Tab from
        // nowhere.
        buttonRef.current?.focus();
      }
    };

    const onFocusIn = (event: FocusEvent): void => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    /*
     * THE FOCUS-OUT HANDLER, AND WHY THERE IS ONE ALONGSIDE THE FOCUS-IN ONE.
     *
     * <p>{@code focusin} fires when the focus ARRIVES somewhere. It does not fire when
     * the focus LEAVES the last focusable thing and lands on nothing — and that is
     * exactly what happens when the user tabs past the last item in the menu. So the
     * menu stayed open with the focus nowhere near it.
     *
     * <p><strong>AND THE CHECK IS ON {@code relatedTarget}, NOT ON THE NEW FOCUS.</strong>
     * A {@code focusout} handler that asked "is the new focus inside the menu?" would
     * have the same blind spot: when the focus lands on nothing, there is no new focus
     * to ask about. Asking "did the focus LEAVE the menu?" is the question that has an
     * answer in both cases — {@code relatedTarget} is null when the focus went
     * nowhere, and null is not inside the menu, so the menu closes.
     */
    const onFocusOut = (event: FocusEvent): void => {
      const next = event.relatedTarget as Node | null;
      if (!containerRef.current?.contains(next)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut, true);

    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut, true);
    };
  }, [open]);

  /*
   * THE INITIAL LETTER, AND WHY IT IS NOT THE EMAIL'S FIRST CHARACTER.
   *
   * <p>The address is "maker@demobank.bd", and its first character is "m" — which is the
   * first character of a great many addresses at a great many banks. The avatar is the
   * LOCAL PART's first character, which is the part a person chose and the part that
   * actually distinguishes one member of staff from another.
   */
  const initial = (email?.split('@')[0]?.charAt(0) ?? '?').toUpperCase();

  const roleSummary = roleLabel ?? roles.join(', ');

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t('settings.profileMenu.label')}
        className="flex min-h-11 items-center gap-2 rounded-lg border border-ink-300 bg-white
          px-2 py-1.5 text-sm font-medium text-ink-700 transition-colors hover:bg-ink-100
          focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-700
            text-sm font-semibold text-white"
        >
          {initial}
        </span>
        <span className="hidden max-w-[10rem] truncate sm:inline">{email ?? ''}</span>
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={t('settings.profileMenu.label')}
          className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-ink-200
            bg-white p-1 shadow-lg"
        >
          {/*
            THE IDENTITY BLOCK.
            <p><strong>WHAT IS KNOWN IS SHOWN, AND WHAT IS NOT KNOWN IS NOT INVENTED.</p>
            The address is the login response's, and the role label is the current-user
            endpoint's. A platform administrator works for every bank, so there is no bank
            name to name — so none is drawn.
          */}
          <div className="border-b border-ink-100 px-3 py-2">
            <p className="truncate text-sm font-semibold text-ink-900">
              {email ?? t('settings.account.unknown')}
            </p>
            {roleSummary ? (
              <p className="truncate text-xs text-ink-600">{roleSummary}</p>
            ) : null}
          </div>

          {/*
            THE SETTINGS LINK.
            <p><strong>IT IS THE ONLY ITEM, AND THAT IS HONEST.</strong> There is exactly
            one thing a person can change about their own account, and the menu says so
            rather than padding itself with entries that do nothing.
          */}
          <Link
            to="/settings"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="mt-1 block rounded-lg px-3 py-2 text-sm font-medium text-ink-800
              transition-colors hover:bg-ink-100 focus-visible:outline-2
              focus-visible:outline-offset-2"
          >
            {t('settings.profileMenu.settings')}
          </Link>

          {/*
            THE SIGN-OUT, BELOW THE SETTINGS LINK.

            <p><strong>IT IS A MENU ITEM, NOT A MENU ITEM THAT IS ALSO A BUTTON.</strong>
            The sign-out button brings its own styling and its own in-flight state, so it
            is rendered as a block of its own rather than dressed up as a link. It sits
            under a hairline because it ENDS the session, and a divider is what says
            "everything above this is a setting; everything below is leaving".
          */}
          <div className="mt-1 border-t border-ink-100 pt-1">
            <SignOutButton />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default ProfileMenu;
