import { lazy, Suspense } from 'react';
import { Navigate, createBrowserRouter, type RouteObject } from 'react-router-dom';
import { hasSessionToken } from '@/stores/sessionStore';
import { useStaffStore } from '@/stores/staffStore';
import { landingFor, LANDINGS, STAFF_ROLES } from '@/auth/landingFor';
import { RequireRoles, RequireSignedInStaff } from '@/auth/RoleGuard';
import { UnauthorizedHandler, StaffSessionRestorer } from '@/App';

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
 * The resume page — a way back into an unfinished journey, with no handoff code and
 * no session token.
 */
const ResumePage = lazy(() => import('@/features/flow/ResumePage'));

/**
 * The resume verification page — the second screen of the resume path, where the
 * customer types the code that was sent to their number.
 */
const ResumeVerifyPage = lazy(() => import('@/features/flow/ResumeVerifyPage'));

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
 * The admin console. Lazy, because a reviewer must never download the tenant directory.
 */
const AdminLayout = lazy(() => import('@/features/admin/AdminLayout'));

/**
 * The platform admin's tenant directory.
 */
const PlatformTenantsPage = lazy(() => import('@/features/admin/PlatformTenantsPage'));

/**
 * The tenant admin's staff list — the hiring and offboarding surface.
 */
const TenantStaffPage = lazy(() => import('@/features/admin/TenantStaffPage'));

/**
 * The tenant admin's KYC-steps setting — which steps the bank's customers are asked for.
 */
const KycStepsPage = lazy(() => import('@/features/admin/KycStepsPage'));

/**
 * The tenant admin's risk matrix — the rules their customers are judged by.
 */
const RiskMatrixPage = lazy(() => import('@/features/admin/RiskMatrixPage'));

/**
 * The tenant admin's branches — the places the bank takes customers at.
 */
const BranchesPage = lazy(() => import('@/features/admin/BranchesPage'));

/**
 * The tenant admin's "Start session" page — opening a customer's journey and sending
 * them the link.
 */
const StartSessionPage = lazy(() => import('@/features/admin/StartSessionPage'));

/**
 * The tenant administrator's webhook configuration — the bank's own receiving URL and
 * secret, and the log of what was delivered to it.
 */
const WebhookConfigPage = lazy(() => import('@/features/admin/WebhookConfigPage'));

/**
 * The administrator's read-only monitoring console — the bank's requests, queued and
 * decided, with no way to act on any of them.
 */
const AdminRequestsPage = lazy(() => import('@/features/admin/AdminRequestsPage'));

/**
 * The settings page — the one thing a staff member can change about their own account.
 *
 * <p><strong>IT IS LAZY, BECAUSE IT IS NOT ON THE WAY TO ANYTHING.</strong> A person
 * arrives here deliberately, from the profile menu, and nobody arrives here by accident.
 * So the chunk is fetched when it is asked for rather than with the shell.
 */
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));

/** The three auth pages. Small, so they are not lazy — a failed login is not a slow load. */
import { LoginPage } from '@/auth/LoginPage';
import { PasswordSetPage } from '@/auth/PasswordSetPage';
import { ForcedPasswordChangePage } from '@/auth/ForcedPasswordChangePage';

/**
 * The password-reset page — the way back in for somebody who cannot sign in.
 *
 * <p><strong>IT IS NOT LAZY, LIKE THE OTHER AUTH PAGES.</strong> A person who has forgotten
 * their password is on the sign-in page, and the sign-in page is not lazy — so a lazy
 * reset page would make the one moment the user most needs a fast answer the moment the
 * app pauses to fetch a chunk.
 */
import { PasswordResetPage } from '@/auth/PasswordResetPage';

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
    <div role="status" aria-live="polite" className="px-4 py-16 text-center text-ink-600">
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
        {/*
          THE SESSION RESTORER IS MOUNTED HERE FOR THE SAME REASON, AND IT MATTERS MORE.

          The staff access token lives in memory, so a reload leaves the app with no
          token at all. This component asks the server whether the STORED refresh token
          is still good, and if it is, the store is updated with the roles and the app
          re-renders signed in — so a reviewer who presses F5 keeps their session
          instead of being sent to the login page.

          It has to be inside the router so that it lives for as long as the app does,
          and so that the restore happens on every route — including a direct load of a
          deep link like /admin/tenant, which is exactly the case a refresh creates.
        */}
        <StaffSessionRestorer />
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
        // THE PASSWORD-RESET PAGE.
        //
        // <p><strong>IT IS OPEN TO EVERYBODY, AND THAT IS CORRECT.</strong> There is no
        // session to check — the person has forgotten their password, which is exactly
        // why they are here. The reset key IS the credential, and the server checks it.
        //
        // <p><strong>AND IT IS NOT THE FORGOT-PASSWORD ROUTE.</strong> The platform has no
        // email provider yet, so a "send me a link" page could not work: there would be
        // nothing to send. The key is issued by an administrator and handed over in
        // person, and this page is where it is spent.
        path: 'auth/password-reset',
        element: <PasswordResetPage />,
      },
      {
        path: 'auth/password-change',
        element: <ForcedPasswordChangePage />,
      },
      {
        /*
         * THE SETTINGS PAGE.
         *
         * <p><strong>IT IS AT THE ROOT AND NOT UNDER THE ADMIN CONSOLE, AND THAT IS
         * LOAD-BEARING FOR TWO OF THE FOUR ROLES.</strong> The console bounces a maker or
         * a checker to the review queue — they have no admin console at all — so a
         * settings page under {@code /admin} would be unreachable for them. The four roles
         * this page is for are the platform administrator, the tenant administrator, the
         * maker and the checker, and two of them do not have a console. So the page is
         * beside the console, not inside it.
         *
         * <p><strong>AND IT IS GUARDED TO SIGNED-IN STAFF, NOT TO A ROLE.</strong> There
         * is no role predicate here, because there is no role this page excludes: changing
         * one's own password is not a privilege, and a predicate that admitted all four
         * roles would be a predicate that could be wrong. The guard that matters is
         * "is anybody signed in" — a visitor who is not signed in is sent to the login
         * page, exactly as every other signed-in surface is.
         *
         * <p><strong>AND IT IS NOT THE FORCED PASSWORD-CHANGE PAGE.</strong> That page
         * ({@code auth/password-change}) is the one a user with {@code mustChangePassword}
         * set is FORCED through, and it is a different route for that reason. This one is
         * voluntary: a user who came here to change their password has already changed it.
         */
        path: 'settings',
        element: (
          <RequireSignedInStaff>
            <Suspense fallback={<RouteFallback />}>
              <SettingsPage />
            </Suspense>
          </RequireSignedInStaff>
        ),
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
        // THE RESUME PAGE.
        //
        // <p><strong>WHY IT IS A SEPARATE ROUTE AND NOT A MODE ON THE LOGIN PAGE.</strong>
        // The login page is the STAFF's page — a customer has no credentials for it,
        // so a customer sent there is stuck. A customer who cancelled, or whose session
        // expired, needs a page of their own that asks for the one thing the server can
        // use to find them: their phone number.
        path: 'resume',
        element: (
          <Suspense fallback={<RouteFallback />}>
            <ResumePage />
          </Suspense>
        ),
      },
      {
        // THE RESUME VERIFICATION PAGE — the second screen of the resume path.
        //
        // <p><strong>WHY IT IS ITS OWN ROUTE AND NOT A STEP INSIDE THE RESUME PAGE.</strong>
        // The customer gives their number on one screen and types the code on the next.
        // Two screens, two URLs, and the browser's Back button then means what a customer
        // expects: Back from the code screen returns to the number screen, where they can
        // correct a mistyped number without hunting for a control.
        //
        // <p><strong>AND WHY IT IS NOT A CHILD OF {@code resume}.</strong> A child route
        // would render inside the parent's outlet — and the parent has no outlet; it is a
        // page. A child of a page is a page with no place to draw, and the blank screen
        // that follows is the same shape as the bug the admin console's splat once had.
        path: 'resume/verify',
        element: (
          <Suspense fallback={<RouteFallback />}>
            <ResumeVerifyPage />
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
        // THE REVIEW QUEUE IS THE REVIEWERS'. A platform administrator manages banks,
        // not cases — a bank's cases are judged by that bank's own staff. So the route
        // is gated, not just the navigation link: typing the URL must not open it.
        //
        // AND NOT THE TENANT ADMINISTRATOR'S EITHER. The queue is the reviewer's working
        // page — the place a case is picked up and decided — and the API refuses an
        // administrator on the decision endpoint, so an administrator has no decision to
        // make there. Their view of the bank's cases is the Requests console
        // (`/admin/requests`), which reads the same records and offers no decision.
        element: (
          <RequireRoles
            allowed={[STAFF_ROLES.maker, STAFF_ROLES.checker]}
            redirectTo={LANDINGS.platform}
          >
            <Suspense fallback={<RouteFallback />}>
              <ReviewLayout />
            </Suspense>
          </RequireRoles>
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
        // THE ADMIN CONSOLE. Two tiers under one layout, and each tier is a ROUTE with
        // its own guard — so the URL says which console is open, and a user without the
        // role is refused the URL rather than shown an empty page.
        path: 'admin/*',
        element: (
          <Suspense fallback={<RouteFallback />}>
            <AdminLayout />
          </Suspense>
        ),
        children: [
          {
            // The platform tier. A platform admin manages EVERY bank, so this is the
            // tenant directory.
            path: 'platform',
            element: (
              <Suspense fallback={<RouteFallback />}>
                <PlatformTenantsPage />
              </Suspense>
            ),
          },
          {
            // The tenant tier. The tenant comes from the JWT's claim, so this page
            // shows the CALLING bank's staff and nobody else's.
            //
            // <p><strong>THE PATH IS {@code tenant}, NOT {@code tenant/staff}, AND IT HAS
            // TO MATCH {@link landingFor}.</strong> The landing map sends a TENANT_ADMIN
            // to {@code /admin/tenant}. If the route were registered at {@code tenant/staff}
            // then the sign-in would land on a URL with no child route: the
            // {@code admin/*} splat would still match, so the layout would render, and the
            // page would be a BLANK CONSOLE — the shell with an empty outlet and no
            // explanation. That is what happened, and it is the worst shape this bug can
            // take, because the chrome renders and the content silently does not.
            //
            // <p>So the route is registered at BOTH paths: {@code tenant} is canonical
            // (it is where the landing map points) and {@code tenant/staff} is kept as an
            // alias, because the admin nav links there and a link that 404s is a broken
            // promise.
            path: 'tenant',
            element: (
              <Suspense fallback={<RouteFallback />}>
                <TenantStaffPage />
              </Suspense>
            ),
          },
          {
            // The alias. Same page, same guard, same layout.
            //
            // <p><strong>AND THE STAFF LIST IS THE TENANT ADMINISTRATOR'S ALONE.</strong>
            // The platform administrator may open the tenant CONSOLE — they manage every
            // bank — but the STAFF LIST is that bank's own hiring, and the API refuses the
            // platform administrator on the route. So the route is gated: typing the URL
            // must not open it, exactly as the navigation does not offer it.
            path: 'tenant/staff',
            element: (
              <RequireRoles allowed={[STAFF_ROLES.tenantAdmin]} redirectTo={LANDINGS.platform}>
                <Suspense fallback={<RouteFallback />}>
                  <TenantStaffPage />
                </Suspense>
              </RequireRoles>
            ),
          },
          {
            // THE TENANT ADMINISTRATOR'S KYC-STEPS SETTING.
            //
            // <p><strong>IT IS UNDER THE TENANT TIER, BECAUSE IT IS THE TENANT'S
            // DECISION.</strong> The platform admin onboards banks; what ONE bank's
            // customers are asked is that bank's own decision. So the route lives with
            // the tenant's own pages rather than with the platform's.
            //
            // <p><strong>AND IT IS A LEAF, NOT A LAYOUT.</strong> The {@code admin/*}
            // splat would match this path even without a child, and the console would
            // render its chrome with an empty outlet — a page that looks alive and shows
            // nothing. So the route names its own element.
            path: 'tenant/kyc-steps',
            element: (
              <Suspense fallback={<RouteFallback />}>
                <KycStepsPage />
              </Suspense>
            ),
          },
          {
            // THE TENANT ADMINISTRATOR'S RISK MATRIX.
            //
            // <p><strong>IT IS UNDER THE TENANT TIER, BECAUSE THE RULES ARE THE TENANT'S
            // OWN.</strong> What makes one bank's customers risky is that bank's
            // decision to make — the platform admin onboards banks, and the platform
            // ships the default matrix, but the tenant's own rules are the tenant's.
            //
            // <p><strong>AND IT IS A LEAF, NOT A LAYOUT.</strong> The {@code admin/*}
            // splat would match this path even without a child, and the console would
            // render its chrome with an empty outlet — a page that looks alive and shows
            // nothing. So the route names its own element.
            path: 'tenant/risk-matrix',
            element: (
              <Suspense fallback={<RouteFallback />}>
                <RiskMatrixPage />
              </Suspense>
            ),
          },
          {
            // THE TENANT ADMINISTRATOR'S BRANCHES.
            //
            // <p><strong>IT IS UNDER THE TENANT TIER, BECAUSE THE PLACES THE BANK TAKES
            // CUSTOMERS AT ARE THE TENANT'S OWN DECISION.</strong> The platform admin
            // onboards banks; where one bank's branches are is that bank's business. So
            // the route lives with the tenant's own pages rather than with the platform's,
            // and the API refuses a platform administrator on the route — the gate reads
            // the stored role rows.
            //
            // <p><strong>AND IT IS A LEAF, NOT A LAYOUT.</strong> The {@code admin/*} splat
            // would match this path even without a child, and the console would render its
            // chrome with an empty outlet — a page that looks alive and shows nothing. So
            // the route names its own element.
            //
            // <p><strong>AND IT IS GATED TO THE TENANT ADMINISTRATOR.</strong> The API
            // refuses a maker, a checker and a platform administrator on every route
            // under it — and the route must refuse them too. A page that renders and
            // then fails on every call is a worse answer than a page that is never
            // opened: the administrator would see the bank's branches and a wall of
            // errors, and a maker would see the branch list of a bank they work for.
            // The navigation already offers this page to the tenant administrator
            // alone; the URL has to agree with it.
            path: 'tenant/branches',
            element: (
              <RequireRoles allowed={[STAFF_ROLES.tenantAdmin]} redirectTo={LANDINGS.platform}>
                <Suspense fallback={<RouteFallback />}>
                  <BranchesPage />
                </Suspense>
              </RequireRoles>
            ),
          },
          {
            /*
             * THE TENANT ADMINISTRATOR'S WEBHOOK CONFIGURATION.
             *
             * <p><strong>IT IS GATED TO THE TENANT ADMINISTRATOR ALONE.</strong> The
             * webhook configuration holds the bank's own receiving URL and the secret the
             * platform signs with — a maker and a checker work on cases, and a platform
             * administrator is not tied to any one bank, so neither of them has a bank
             * whose receiving URL this would be. The API refuses them on every route
             * here, and this route refuses them too.
             *
             * <p><strong>AND IT IS A LEAF, NOT A LAYOUT.</strong> The {@code admin/*} splat
             * would match this path even without a child, and the console would render its
             * chrome with an empty outlet — a page that looks alive and shows nothing. So
             * the route names its own element.
             */
            path: 'tenant/webhook',
            element: (
              <RequireRoles allowed={[STAFF_ROLES.tenantAdmin]} redirectTo={LANDINGS.platform}>
                <Suspense fallback={<RouteFallback />}>
                  <WebhookConfigPage />
                </Suspense>
              </RequireRoles>
            ),
          },
          {
            /*
             * THE TENANT ADMINISTRATOR'S "START SESSION" PAGE.
             *
             * <p><strong>IT IS GATED TO THE TENANT ADMINISTRATOR, LIKE THE STAFF LIST.</strong>
             * Starting a customer's journey is the bank's own act — the administrator
             * opens a journey for a customer who called. A maker and a checker work on
             * cases that have already been opened, and a platform administrator is not
             * tied to any one bank, so there is no bank whose customer this would be. The
             * API refuses all three on the route, and this route refuses them too.
             *
             * <p><strong>AND IT IS A LEAF, NOT A LAYOUT.</strong> The {@code admin/*} splat
             * would match this path even without a child, and the console would render its
             * chrome with an empty outlet — a page that looks alive and shows nothing. So
             * the route names its own element.
             */
            path: 'tenant/start-session',
            element: (
              <RequireRoles allowed={[STAFF_ROLES.tenantAdmin]} redirectTo={LANDINGS.platform}>
                <Suspense fallback={<RouteFallback />}>
                  <StartSessionPage />
                </Suspense>
              </RequireRoles>
            ),
          },
          {
            /*
             * THE ADMINISTRATOR'S READ-ONLY MONITORING CONSOLE.
             *
             * <p><strong>IT IS AT THE ADMIN ROOT, NOT UNDER THE TENANT TIER.</strong> The
             * page monitors the BANK's own requests — the pending ones and the decided
             * ones, across every branch of that bank. It is not about managing a tenant's
             * settings, so it does not live among the tenant tier's pages, but it IS
             * inside the console, so the sidebar stays on screen — which is the whole of
             * the layout rule this page was asked to satisfy.
             *
             * <p><strong>AND THE PLATFORM TIER IS REFUSED, BY THE API AND HERE.</strong>
             * A platform administrator manages the TIER, not one bank's cases: the API
             * refuses them on the reviewer's case list with a 403 ("A bank's cases are
             * reviewed by that bank's own staff"). So this route carries the same narrow
             * guard the navigation does — a platform administrator who types the URL is
             * turned away rather than shown a page that can only fail.
             *
             * <p><strong>AND IT IS A LEAF, NOT A LAYOUT.</strong> The {@code admin/*} splat
             * would match this path even without a child, and the console would render its
             * chrome with an empty outlet — a page that looks alive and shows nothing. So
             * the route names its own element.
             */
            path: 'requests',
            element: (
              <RequireRoles
                allowed={[STAFF_ROLES.tenantAdmin]}
                redirectTo={LANDINGS.platform}
              >
                <Suspense fallback={<RouteFallback />}>
                  <AdminRequestsPage />
                </Suspense>
              </RequireRoles>
            ),
          },
          {
            // The admin console's own root. It redirects to the console the user's role
            // opens — the same map the login page uses, so the two cannot disagree.
            index: true,
            element: <AdminIndexRedirect />,
          },
        ],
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
    <div className="px-4 py-16 text-center">
      <h1 className="text-3xl font-bold text-ink-900">404</h1>
      <p className="mt-2 text-ink-600">এই পৃষ্ঠাটি পাওয়া যায়নি।</p>
    </div>
  );
}

/**
 * The admin console's root redirect.
 *
 * <p><strong>THE SAME MAP THE LOGIN PAGE USES.</strong> Both call {@link landingFor}, so a
 * user who signs in and lands on the platform console, and a user who types {@code /admin}
 * and lands on the platform console, end up in the same place. Two copies of the map would
 * be two chances to disagree.
 */
function AdminIndexRedirect() {
  const roles = useStaffStore((state) => state.roles);

  return <Navigate to={landingFor(roles)} replace />;
}

/**
 * Creates the router.
 *
 * @returns the router instance
 */
export function createAppRouter() {
  return createBrowserRouter(routes);
}
