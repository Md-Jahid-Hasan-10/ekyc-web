import { useEffect } from 'react';
import { RouterProvider, useNavigate } from 'react-router-dom';
import { createAppRouter } from '@/router';
import { I18nProvider } from '@/i18n';
import { useSessionStore } from '@/stores/sessionStore';
import { setUnauthorizedHandler } from '@/api/client';

/**
 * The application shell.
 *
 * <p><strong>Why the unauthorized handler lives here.</strong> It is the one place that
 * knows the DIFFERENCE between a staff 401 and a customer 401. A staff user who is rejected
 * is sent to the login page. A customer whose session expired is sent to the RESUME path —
 * a link or an OTP to their phone — because sending a customer to a login page they have no
 * credentials for is a dead end, and a dead end in the middle of a KYC journey is a failed
 * customer.
 *
 * <p>The handler is a module-level hook in the API client rather than a parameter on every
 * call, because threading it through every call site would mean every call site could get
 * it wrong.
 */
export function App() {
  const navigate = useNavigate();
  const clearSession = useSessionStore((state) => state.clear);

  useEffect(() => {
    setUnauthorizedHandler((context) => {
      if (context === 'session') {
        // The client's 401 handler has ALREADY cleared the token — it clears the token
        // before calling this, so the handler cannot read a token the server refused.
        clearSession();
        // The customer resumes. The resume route is not in the table yet (task 6.2 lists
        // /flow as the customer tree), so the customer is sent to the flow root, which
        // resolves the session and offers the resume path.
        navigate('/flow', { replace: true });
        return;
      }

      // A staff 401: sign in again.
      navigate('/auth/login', { replace: true });
    });

    return () => setUnauthorizedHandler(null);
  }, [navigate, clearSession]);

  const router = createAppRouter();

  return (
    <I18nProvider>
      <RouterProvider router={router} />
    </I18nProvider>
  );
}
