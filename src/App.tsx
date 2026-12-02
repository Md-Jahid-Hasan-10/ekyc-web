import { useEffect } from 'react';
import { RouterProvider, useNavigate } from 'react-router-dom';
import { createAppRouter } from '@/router';
import { I18nProvider } from '@/i18n';
import { useSessionStore } from '@/stores/sessionStore';
import { setUnauthorizedHandler } from '@/api/client';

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

      // A staff 401: sign in again.
      navigate('/auth/login', { replace: true });
    });

    return () => setUnauthorizedHandler(null);
  }, [navigate, clearSession]);

  // This component renders nothing. It exists to run one effect.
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
