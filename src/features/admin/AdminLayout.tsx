import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { useStaffStore } from '@/stores/staffStore';
import {
  canManageTenantSettings,
  canMonitorTenantRequests,
  canOpenPlatform,
  canOpenReview,
  canOpenStaff,
  canOpenTenant,
  canStartSession,
  STAFF_ROLES,
} from '@/auth/landingFor';
import { AdminNav } from '@/features/admin/AdminNav';
import { BankNameBanner } from '@/features/admin/BankNameBanner';

/**
 * The admin console's layout.
 *
 * <p><strong>TWO TIERS, AND THE TIER IS THE SCOPE.</strong>
 *
 * <ul>
 *   <li>A <strong>PLATFORM_ADMIN</strong> manages every bank: they onboard a new tenant,
 *       they see every tenant's staff, and they are the ones who hand a bank its first
 *       administrator.</li>
 *   <li>A <strong>TENANT_ADMIN</strong> manages their own bank: they invite staff, they
 *       remove leavers from the staff list, and they see nobody else's bank.</li>
 * </ul>
 *
 * <p><strong>WHY THE GUARD IS HERE AND NOT ONLY IN THE ROUTER.</strong> The router's guards
 * decide what a URL may open. This layout decides what the NAVIGATION shows — and a
 * navigation link to a page the user may not open is a broken promise, so the two read the
 * same functions from {@link landingFor}.
 *
 * <p><strong>WHY AN UNAUTHENTICATED VISITOR IS SENT TO THE LOGIN PAGE AND NOT SHOWN
 * AN ERROR.</strong> The admin console holds a tenant directory. A 403 for a signed-out
 * visitor would tell them the console exists and is forbidden; a redirect to the login
 * page tells them nothing and lets them in the moment they sign in.
 */
export function AdminLayout() {
  const { t } = useTranslation();
  const location = useLocation();
  const roles = useStaffStore((state) => state.roles);
  const signedIn = useStaffStore((state) => state.signedIn);
  const restoring = useStaffStore((state) => state.restoring);

  // THE GUARD WAITS WHILE THE SESSION IS BEING RESTORED.
  //
  // The access token lives in memory, so immediately after a reload the store says
  // "not signed in" — and a guard that acted on that would bounce the user to the login
  // page before the refresh token had been exchanged for a new access token. That is the
  // "a refresh logs me out" bug. So while the restore is in flight the guard renders
  // nothing: the answer is not known yet, and redirecting on an unknown answer is how a
  // signed-in user gets thrown out.
  if (restoring) {
    return null;
  }

  if (!signedIn) {
    return <Navigate to="/auth/login" replace state={{ from: location.pathname }} />;
  }

  const platformAllowed = canOpenPlatform(roles);
  const tenantAllowed = canOpenTenant(roles);

  // THE SETTINGS ARE NARROWER THAN THE CONSOLE. A platform administrator may open the
  // tenant console — they manage every bank — but they may NOT change what ONE bank's
  // customers are asked for. That is the bank's own decision, and the API refuses the
  // platform administrator on the route, so the navigation must not offer it either.
  const settingsAllowed = canManageTenantSettings(roles);

  // THE STAFF LIST IS NARROWER AGAIN. Hiring and removing a bank's people is that bank's
  // own decision. The platform administrator may READ a bank's staff through the platform
  // console; they may not change them.
  const staffAllowed = canOpenStaff(roles);

  // AND THE REVIEW QUEUE IS FOR THE REVIEWERS. The queue is the reviewer's working
  // page — the place a case is picked up and decided — and an administrator has no
  // decision to make there. The tenant administrator's view of the same records is the
  // monitoring console below.
  const reviewAllowed = canOpenReview(roles);

  // THE MONITORING PAGE IS UNDER THE SAME NARROW SWITCH. It reads the bank's own review
  // queue — every branch's cases — and the API refuses the platform administrator on
  // that route ("A bank's cases are reviewed by that bank's own staff"). So the platform
  // administrator is not offered the link either.
  const monitoringAllowed = canMonitorTenantRequests(roles);

  // AND THE START-SESSION PAGE IS NARROWER STILL. Starting a customer's journey is the
  // bank's own act — the administrator opens a journey for a customer who called. A maker
  // and a checker work on cases that have already been opened, and a platform
  // administrator is not tied to any one bank. So the API refuses all three on the route,
  // and the navigation must not offer them the link either.
  const startSessionAllowed = canStartSession(roles);

  // NEITHER TIER. A MAKER or a CHECKER has no admin console at all, and the honest answer
  // is the reviewer queue — which is where a sign-in would have put them anyway.
  if (!platformAllowed && !tenantAllowed) {
    return <Navigate to="/review" replace />;
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col lg:flex-row">
      <AdminNav
        platformAllowed={platformAllowed}
        settingsAllowed={settingsAllowed}
        staffAllowed={staffAllowed}
        reviewAllowed={reviewAllowed}
        monitoringAllowed={monitoringAllowed}
        startSessionAllowed={startSessionAllowed}
      />

      <div className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          {/*
            THE BANK'S NAME IS THE BANNER ABOVE THE CONSOLE'S OWN HEADING.

            It is the FIRST thing in the content column, on every page of the console,
            because it is what tells the administrator whose console they are in.
          */}
          <BankNameBanner />

          <div className="mt-6">
            <h1 className="text-2xl font-bold text-ink-900">{t('admin.title')}</h1>
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}

export default AdminLayout;

/**
 * Re-exported for the router's convenience.
 */
export { STAFF_ROLES };
