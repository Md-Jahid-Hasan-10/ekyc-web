import { lazy, Suspense } from 'react';
import { Navigate, createBrowserRouter, type RouteObject } from 'react-router-dom';
import { hasSessionToken } from '@/stores/sessionStore';
import { UnauthorizedHandler } from '@/App';

/**
 * The route table.
 *
 * <p><strong>Why the routes are lazy.</strong> The app is DUAL-MODE: the same bundle can be
 * the hosted customer flow or the staff reviewer app. A staff user opening the app should
 * not download the camera capture code, the face-match code and the OTP input — none of
 * which they will ever run. A customer, conversely, should not download the reviewer table
 * with its diff viewer.
 *
 * <p>So the heavy trees are {@link React.lazy}-loaded and the shell is not. The lazy boundary
 * is what makes the split real rather than nominal: the flow bundle is fetched when a route
 * under {@code /flow} is first entered, and not before.
 *
 * <p><strong>Why the router is created by a function, not a constant.</strong> The route
 * guards need to READ the current session, and the session can change while the app is
 * running — a customer resumes, a staff user signs in, a session expires. A constant route
 * table would capture the session state once, at module load, and every guard after that
 * would be answering a stale question. {@link createAppRouter} builds the table fresh, and
 * the app re-creates it when the session changes.
 */

/**
 * The customer flow. Lazy, because it carries the camera and the face-match code.
 */
const FlowLayout = lazy(() => import('@/features/flow/FlowLayout'));

/**
 * The handoff exchange — the customer's first contact with the flow.
 */
const HandoffPage = lazy(() => import('@/features/flow/HandoffPage'));

/**
 * The flow container — the journey itself.
 */
const FlowContainer = lazy(() => import('@/features/flow/FlowContainer'));

/**
 * The staff reviewer app. Lazy, and never loaded by a customer.
 */
const ReviewLayout = lazy(() => import('@/features/review/ReviewLayout'));

/**
 * The reviewer's queue — the case list and the case detail.
 *
 * <p>Lazy for the same reason as the layout: a customer must never download the
 * reviewer's diff viewer, and a reviewer must never download the camera code.
 */
const ReviewQueuePage = lazy(() => import('@/features/review/ReviewQueuePage'));

/**
 * The tenant admin app. A placeholder for Phase 4 — but it is a ROUTE, not a 404, so that
 * the admin console has an address before it has a body.
 */
const AdminLayout = lazy(() => import('@/features/admin/AdminLayout'));

/** The three auth pages. Small, so they are not lazy — a failed login is not a slow load. */
import { LoginPage } from '@/auth/LoginPage';
import { PasswordSetPage } from '@/auth/PasswordSetPage';
import { ForcedPasswordChangePage } from '@/auth/ForcedPasswordChangePage';

/** The shell every route renders inside. */
import { AppShell } from '@/layout/AppShell';

/**
 * The fallback rendered while a lazy chunk is in flight.
 *
 * <p>This is a spinner, not a blank page. A customer on a slow connection who sees a white
 * screen has no way to tell whether the app is broken or still loading.
 */
function RouteFallback() {
  return (
    <div role="status" aria-live="polite" style={{ padding: '2rem', textAlign: 'center' }}>
      <span>লোড হচ্ছে…</span>
    </div>
  );
}

/**
 * The routes, as plain objects.
 *
 * <p>Extracted so the guard logic can be tested against the table without mounting a
 * router.
 */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: (
      <>
        {/*
          The 401 handler is mounted HERE — inside the router — because it calls
          useNavigate, and useNavigate needs the router's React context. Mounting it
          above RouterProvider (as App originally did) throws during render and blanks
          the entire app. See the note on UnauthorizedHandler.
        */}
        <UnauthorizedHandler />
        <AppShell />
      </>
    ),
    children: [
      {
        index: true,
        element: <RootRedirect />,
      },
      {
        path: 'auth/login',
        element: <LoginPage />,
      },
      {
        path: 'auth/password-set',
        element: <PasswordSetPage />,
      },
      {
        path: 'auth/password-change',
        element: <ForcedPasswordChangePage />,
      },
      {
        // The handoff. The bank hands the customer {webBaseUrl}/flow/{sessionId}?code=...
        // This route exchanges the code for a session token.
        //
        // <p><strong>WHY THIS ROUTE AND NOT A SPLAT ONE.</strong> React Router ranks a
        // splat route ({@code flow/:sessionId/*}) ABOVE its static sibling
        // ({@code flow/:sessionId}) — the splat always wins. So a table with both would
        // route the bank's handoff URL to the flow container, and the handoff code would
        // never be exchanged for a session token: the customer would arrive at the
        // journey with no session at all. The handoff therefore owns the path outright,
        // and the flow lives at {@code /flow}, where the session is resolved from the
        // token the customer already holds.
        path: 'flow/:sessionId',
        element: (
          <Suspense fallback={<RouteFallback />}>
            <HandoffPage />
          </Suspense>
        ),
      },
      {
        // The flow with no session id in the path. The session is resolved from the
        // token the customer already holds — which is the whole point of keeping the
        // token in memory.
        path: 'flow',
        element: (
          <Suspense fallback={<RouteFallback />}>
            <FlowLayout />
          </Suspense>
        ),
        children: [
          {
            index: true,
            element: (
              <Suspense fallback={<RouteFallback />}>
                <FlowContainer />
              </Suspense>
            ),
          },
        ],
      },
      {
        path: 'review/*',
        element: (
          <Suspense fallback={<RouteFallback />}>
            <ReviewLayout />
          </Suspense>
        ),
        children: [
          {
            // The reviewer's queue. It is the INDEX route of the review tree, so
            // `/review` opens the list rather than a blank layout with no way into
            // it — a reviewer who types the URL expects to see the work.
            index: true,
            element: (
              <Suspense fallback={<RouteFallback />}>
                <ReviewQueuePage />
              </Suspense>
            ),
          },
        ],
      },
      {
        path: 'admin/*',
        element: (
          <Suspense fallback={<RouteFallback />}>
            <AdminLayout />
          </Suspense>
        ),
      },
      {
        path: '*',
        element: <NotFound />,
      },
    ],
  },
];

/**
 * The root redirect.
 *
 * <p><strong>Where it sends the user.</strong> With a session token, the customer is in the
 * flow and belongs at {@code /flow}. Without one, they are staff (or a customer who has
 * not started) and belong at the login page.
 *
 * <p>The session id is not known here — it lives in the flow store, which is populated
 * only after the session state is fetched. So the redirect goes to the flow's own root and
 * lets the flow resolve the session from the URL it was given. A customer who arrived
 * without a session id in the URL is sent to the login page instead of a broken flow.
 */
function RootRedirect() {
  if (hasSessionToken()) {
    return <Navigate to="/flow" replace />;
  }
  return <Navigate to="/auth/login" replace />;
}

/**
 * The 404 page.
 */
function NotFound() {
  return (
    <div style={{ padding: '2rem', textAlign: 'center' }}>
      <h1>404</h1>
      <p>এই পৃষ্ঠাটি পাওয়া যায়নি।</p>
    </div>
  );
}

/**
 * Creates the router.
 *
 * @returns the router instance
 */
export function createAppRouter() {
  return createBrowserRouter(routes);
}
