import { useEffect } from 'react';
import { RouterProvider, useNavigate } from 'react-router-dom';
import { createAppRouter } from '@/router';
import { I18nProvider } from '@/i18n';
import { useSessionStore } from '@/stores/sessionStore';
import { useStaffStore } from '@/stores/staffStore';
import { setUnauthorizedHandler } from '@/api/client';
import { restoreStaffSession, renewStaffAccessToken } from '@/api/staffSession';

/**
 * Registers the 401 handler.
 *
 * <p><strong>Why this is a component INSIDE the router and not a hook in {@link App}.</strong>
 * {@code useNavigate} reads the router from React context, and the router only exists
 * BELOW {@link RouterProvider}. A {@code useNavigate} call in the component that renders
 * {@code RouterProvider} is outside that context, and React Router throws
 * "useNavigate() may be used only in the context of a <Router> component" — which blank
 * the whole app, because the error is thrown during render.
 *
 * <p>That bug is invisible to a unit test that mounts a single page inside a
 * {@code MemoryRouter}, and invisible to a build. It only shows up in a real browser
 * against the real route tree — which is why the Playwright smoke suite exists.
 *
 * <p><strong>Why the handler lives here at all.</strong> This is the one place that knows
 * the DIFFERENCE between a staff 401 and a customer 401. A staff user who is rejected is
 * sent to the login page. A customer whose session expired is sent to the RESUME path — a
 * link or an OTP to their phone — because sending a customer to a login page they have no
 * credentials for is a dead end, and a dead end in the middle of a KYC journey is a failed
 * customer.
 *
 * <p>The handler is a module-level hook in the API client rather than a parameter on every
 * call, because threading it through every call site would mean every call site could get
 * it wrong.
 */
export function UnauthorizedHandler() {
  const navigate = useNavigate();
  const clearSession = useSessionStore((state) => state.clear);
  const signOut = useStaffStore((state) => state.signOut);

  useEffect(() => {
    setUnauthorizedHandler((context) => {
      if (context === 'session') {
        // The client's 401 handler has ALREADY cleared the token — it clears the token
        // before calling this, so the handler cannot read a token the server refused.
        clearSession();
        // The customer resumes. The flow root resolves the session and offers the resume
        // path — a link or an OTP to the phone the customer already used.
        navigate('/flow', { replace: true });
        return;
      }

      // A STAFF 401: THE SESSION IS NOT NECESSARILY OVER.
      //
      // A staff 401 means the ACCESS token was refused, and the access token lives for
      // fifteen minutes. The overwhelmingly common cause is that it expired while the
      // reviewer was reading a case. The refresh token is a seven-day credential and it
      // survives — so the right response is to MINT A NEW ACCESS TOKEN, not to sign the
      // reviewer out.
      //
      // Signing them out on every expiry is what made the app feel broken: a reviewer
      // who left a tab open long enough lost their session and had to type their password
      // again, and a refresh sent them to the login page. Neither is what "the session
      // expired" should mean for a credential that can be renewed.
      //
      // So the handler tries ONE renewal first. If it works, the user stays exactly where
      // they were, and the request that was refused is simply retried by whoever made it.
      // If it does not work, the refresh token was refused too — which means the session
      // really is over — and only then does the user go to the login page.
      void renewStaffAccessToken().then((renewed) => {
        if (renewed) {
          // The session lives. Nothing to navigate to — the user is where they were.
          return;
        }

        // The refresh was refused, so the session is genuinely over.
        signOut();
        navigate('/auth/login', { replace: true });
      });
    });

    return () => setUnauthorizedHandler(null);
  }, [navigate, clearSession, signOut]);

  // This component renders nothing. It exists to run one effect.
  return null;
}

/**
 * Restores the staff session at boot.
 *
 * <p><strong>WHY THE APP BOOTS SIGNED-OUT AND THEN SIGNS ITSELF IN.</strong> The access
 * token is in memory and memory is empty after a reload, so the app cannot know at the
 * first render whether anyone is signed in. It renders the login page, and this component
 * asks the server whether the stored refresh token is still good. If it is, the store is
 * updated and the app re-renders with the right navigation.
 *
 * <p><strong>WHY THE ROUTER IS RE-CREATED WHEN THAT HAPPENS.</strong> The route guards read
 * the staff store to decide who may open what. A router built before the restore finished
 * would have captured an empty role list — so the guard would refuse a page the user is
 * entitled to. {@link App} therefore rebuilds the router when the signed-in state changes,
 * which is the same reason it rebuilds it on every render.
 */
export function StaffSessionRestorer() {
  const signIn = useStaffStore((state) => state.signIn);
  const finishRestoring = useStaffStore((state) => state.finishRestoring);

  useEffect(() => {
    // The restore reads the durable refresh token and asks the server whether it is still
    // good. A first-time visitor has no stored token, so this costs one local read and
    // no network call at all.
    //
    // THE `finally` IS LOAD-BEARING. The guards wait while `restoring` is true, so a
    // restore that never finishes would leave every guarded route waiting forever — the
    // user would sit on a blank page instead of being sent to the login page. The
    // success path clears the flag as a side effect of signing in; the failure path has
    // nothing else to do, so it clears it deliberately; and a THROWN error — a network
    // blip, a bug in the restore — clears it too. A hung app is a worse failure than
    // the bug this whole mechanism exists to fix.
    void restoreStaffSession()
      .then((outcome) => {
        if (outcome.restored) {
          signIn({ email: outcome.email, roles: outcome.roles });
          return;
        }
        finishRestoring();
      })
      .catch(() => {
        finishRestoring();
      });
  }, [signIn, finishRestoring]);

  return null;
}

/**
 * The application shell.
 *
 * <p>The router is created fresh on every render, because the route guards need to read
 * the CURRENT session state rather than the state captured when the module loaded.
 */
export function App() {
  const router = createAppRouter();

  return (
    <I18nProvider>
      <RouterProvider router={router} />
    </I18nProvider>
  );
}
