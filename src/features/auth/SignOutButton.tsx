import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { logout } from '@/api/authApi';
import { clearTokens, getStaffRefreshToken } from '@/api/client';
import { useStaffStore } from '@/stores/staffStore';

/**
 * THE SIGN-OUT BUTTON.
 *
 * <p><strong>WHY A STAFF USER NEEDS A WAY OUT.</strong> A reviewer's console holds the
 * bank's case list. On a shared branch machine — which is exactly where a reviewer sits —
 * the next person at that desk inherits the session unless the first person ends it. And a
 * reviewer who cannot end their own session cannot hand the machine on.
 *
 * <p><strong>WHY THE BUTTON IS NOT IN THE CUSTOMER'S HEADER.</strong> A customer never
 * holds a staff credential, and the shell's chrome is deliberately minimal: every pixel
 * of it is a pixel the customer's document camera does not get. So the button appears only
 * when a staff user is actually signed in AND is on a staff route — see
 * {@code routeAudience}. Both conditions are needed: the staff sign-in survives a
 * navigation, so a reviewer who opened a customer's handoff link on the same browser
 * would otherwise carry this button into the customer's journey, where pressing it would
 * revoke the reviewer's own session.
 *
 * <p><strong>AND WHY IT LIVES INSIDE THE PROFILE MENU.</strong> It used to be a second
 * button in the header, beside the profile button. The menu is what gathers everything
 * belonging to the person's own account — identity, role, settings — and signing out is
 * the last thing a person does with their own account. So the button sits below the
 * settings link, inside the menu, and the header carries one control instead of two.
 *
 * <p><strong>WHY THE SERVER IS TOLD, AND WHY THE BROWSER IS CLEANED REGARDLESS.</strong>
 * The server's sign-out route revokes the REFRESH token — the only credential it can
 * revoke, because a JWT cannot be withdrawn. But the local state is cleared EVEN IF THAT
 * CALL FAILS: a user who asked to sign out and is left holding a token is in a worse
 * position than one whose revocation was a no-op, and a failed network call must never
 * trap someone in a console they have asked to leave.
 *
 * <p><strong>AND WHY THE ACCESS TOKEN IS NOT REVOKED SERVER-SIDE.</strong> It cannot be.
 * The server keeps no list of issued JWTs, so it has nothing to match an incoming token
 * against. The access token dies when it expires, and the refresh token — which CAN mint
 * a new one — is revoked. That is the whole of what a sign-out can guarantee, and this
 * implementation guarantees all of it.
 */
export function SignOutButton() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const signOut = useStaffStore((state) => state.signOut);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const onClick = async (): Promise<void> => {
    setIsSigningOut(true);
    try {
      // THE SERVER FIRST. The refresh token is read BEFORE the local state is cleared,
      // because clearing it is what destroys the credential the call needs.
      await logout(getStaffRefreshToken());
    } catch {
      // THE REFUSAL IS SWALLOWED, AND DELIBERATELY. It is not shown to the user and it
      // does not stop the sign-out — the user asked to be signed out, and the browser
      // state is what they actually left with.
    } finally {
      // THE LOCAL STATE GOES REGARDLESS. Both tokens, the store's identity, and the
      // route back to the login page.
      clearTokens();
      signOut();
      navigate('/auth/login', { replace: true });
      setIsSigningOut(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => {
        void onClick();
      }}
      disabled={isSigningOut}
      className="block w-full rounded-lg px-3 py-2 text-left text-sm font-medium
        text-ink-800 transition-colors hover:bg-ink-100 focus-visible:outline-2
        focus-visible:outline-offset-2 disabled:opacity-60"
    >
      {isSigningOut ? t('app.loading') : t('app.signOut')}
    </button>
  );
}

export default SignOutButton;
