import { NavLink } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { useStaffStore } from '@/stores/staffStore';

/**
 * The admin console's sidebar.
 *
 * <p><strong>THE NAVIGATION SHOWS ONLY WHAT THE USER MAY OPEN.</strong> A link to a page
 * that would be refused is a broken promise, and the guards that refuse it are on the
 * server as well as here — so this is a convenience, not the enforcement. The enforcement
 * is the API's own role check.
 *
 * <p><strong>AND THE SETTINGS LINK IS NARROWER THAN THE STAFF LINK.</strong> A platform
 * administrator may open the tenant console — they manage every bank — but they may NOT
 * change what ONE bank's customers are asked for. So the two links are separate switches
 * and not one "the tenant console is available" switch.
 *
 * <p><strong>AND THE STAFF LIST IS NARROWER THAN BOTH.</strong> Hiring and removing a
 * bank's people is that bank's own decision. The platform administrator may READ a bank's
 * staff through the platform console; they may not change them, so the Staff link is the
 * tenant administrator's alone.
 *
 * <p><strong>AND THE REVIEW QUEUE IS NO WIDER THAN THE REVIEWERS.</strong> The queue is the
 * reviewer's WORKING page — the place a case is picked up and decided — so the Review
 * queue link belongs to the maker and the checker and to nobody else. Neither tier of
 * administrator is a reviewer: the platform administrator's job is banks, and the tenant
 * administrator's view of the bank's cases is the Requests console below, which reads the
 * same records and carries no decision control.
 */
export function AdminNav({
  platformAllowed,
  settingsAllowed,
  staffAllowed,
  reviewAllowed,
  monitoringAllowed,
  startSessionAllowed,
}: {
  platformAllowed: boolean;
  settingsAllowed: boolean;
  staffAllowed: boolean;
  reviewAllowed: boolean;
  monitoringAllowed: boolean;
  startSessionAllowed: boolean;
}) {
  const { t } = useTranslation();
  const email = useStaffStore((state) => state.email);

  return (
    <nav
      aria-label={t('admin.nav.label')}
      className="border-b border-ink-200 bg-white px-4 py-4 lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r"
    >
      <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
        {platformAllowed ? (
          <li>
            <NavLink
              to="/admin/platform"
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-800'
                    : 'text-ink-700 hover:bg-ink-100'
                }`
              }
            >
              {t('admin.nav.tenants')}
            </NavLink>
          </li>
        ) : null}

        {staffAllowed ? (
          <li>
            {/*
              THE STAFF LIST IS THE TENANT ADMINISTRATOR'S OWN, AND NOT THE PLATFORM
              ADMINISTRATOR'S. The platform admin manages every bank, but a bank's people
              are that bank's decision — and the API refuses the platform administrator on
              the route too, so the navigation must not offer it either.
            */}
            <NavLink
              to="/admin/tenant/staff"
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-800'
                    : 'text-ink-700 hover:bg-ink-100'
                }`
              }
            >
              {t('admin.nav.staff')}
            </NavLink>
          </li>
        ) : null}

        {startSessionAllowed ? (
          <li>
            {/*
              THE START-SESSION LINK IS THE TENANT ADMINISTRATOR'S ALONE.

              <p><strong>IT IS NOT UNDER THE SETTINGS SWITCH, AND THAT IS DELIBERATE.</strong>
              The settings switch is shared by the platform administrator and the tenant
              administrator, because a bank that has just been onboarded has to be
              configurable by somebody. Starting a customer's journey has no such shared
              case: the platform administrator is not tied to one bank, so there is no bank
              whose customer this would be, and the API refuses them on the route.

              <p><strong>AND IT IS NOT A SETTING.</strong> It is the bank's own act —
              opening a journey for a customer who called — and it belongs in the console
              next to the other things a bank administrator does.
            */}
            <NavLink
              to="/admin/tenant/start-session"
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-800'
                    : 'text-ink-700 hover:bg-ink-100'
                }`
              }
            >
              {t('admin.nav.startSession')}
            </NavLink>
          </li>
        ) : null}

        {settingsAllowed ? (
          <li>
            <NavLink
              to="/admin/tenant/kyc-steps"
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-800'
                    : 'text-ink-700 hover:bg-ink-100'
                }`
              }
            >
              {t('admin.nav.kycSteps')}
            </NavLink>
          </li>
        ) : null}

        {settingsAllowed ? (
          <li>
            {/*
              THE RISK MATRIX IS UNDER THE SAME SWITCH AS THE KYC STEPS, AND NOT A WIDER
              ONE. Both are the tenant's own settings, and both belong to the tenant
              administrator alone — the platform admin onboards banks but does not decide
              what one bank's customers are judged by.
            */}
            <NavLink
              to="/admin/tenant/risk-matrix"
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-800'
                    : 'text-ink-700 hover:bg-ink-100'
                }`
              }
            >
              {t('admin.nav.riskMatrix')}
            </NavLink>
          </li>
        ) : null}

        {settingsAllowed ? (
          <li>
            {/*
              THE BRANCHES ARE UNDER THE SAME SWITCH AS THE KYC STEPS AND THE RISK
              MATRIX, AND FOR THE SAME REASON. Where the bank takes customers at is the
              bank's own decision, and the API refuses the platform administrator on the
              route too — so the navigation must not offer it either.
            */}
            <NavLink
              to="/admin/tenant/branches"
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-800'
                    : 'text-ink-700 hover:bg-ink-100'
                }`
              }
            >
              {t('admin.nav.branches')}
            </NavLink>
          </li>
        ) : null}

        {settingsAllowed ? (
          <li>
            {/*
              THE WEBHOOK IS UNDER THE SAME SWITCH AS THE BRANCHES, THE KYC STEPS AND
              THE RISK MATRIX, AND FOR THE SAME REASON. Where the bank's server is told
              that a customer was accepted is that bank's own decision — where the money
              goes afterwards is not. The API refuses the platform administrator on the
              route too, so the navigation must not offer it either.
            */}
            <NavLink
              to="/admin/tenant/webhook"
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-800'
                    : 'text-ink-700 hover:bg-ink-100'
                }`
              }
            >
              {t('admin.nav.webhook')}
            </NavLink>
          </li>
        ) : null}

        {reviewAllowed ? (
          <li>
            {/*
              THE REVIEW QUEUE IS FOR THE PEOPLE WHO REVIEW. A bank's cases are judged by
              that bank's own reviewers, and the API refuses an administrator on the
              decision endpoint — so the navigation must not offer a page the
              administrator cannot act in either. Their view of the same records is the
              Requests console below.
            */}
            <NavLink
              to="/review"
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-800'
                    : 'text-ink-700 hover:bg-ink-100'
                }`
              }
            >
              {t('admin.nav.review')}
            </NavLink>
          </li>
        ) : null}

        {monitoringAllowed ? (
          <li>
            {/*
              THE REQUESTS LINK STAYS INSIDE THE ADMIN CONSOLE.

              <p><strong>IT USED TO POINT AT {@code /review}, AND THAT WAS TWO BUGS AT ONCE.</strong>
              {@code /review} is a SIBLING of {@code /admin/*} under the root route, so
              following the link left the console entirely — which is why the navigation bar
              "disappeared". And {@code /review} is the REVIEWER'S WORKING PAGE, whose
              Approve and Reject buttons render for whoever opens it — so an administrator
              following the link landed on a page that offered them a decision the server
              refuses.

              <p><strong>SO THE MONITORING LINK IS A SEPARATE LINK, AND IT POINTS INSIDE
              THE CONSOLE.</strong> The reviewer's page stays the reviewer's, and it is
              still one click away under its own name. The administrator's page is the
              monitoring console: it reads the same records over the same route, and it
              carries no decision control at all.

              <p><strong>AND IT IS SHOWN ONLY TO THE BANK'S OWN ADMINISTRATOR.</strong> The
              monitoring page reads the bank's review queue, and the API refuses the
              platform administrator on that route — a bank's cases are reviewed by that
              bank's own staff. So the link is under its own switch, for the same reason
              the branches link is: a link the console shows and a route the server refuses
              is a broken promise.
            */}
            <NavLink
              to="/admin/requests"
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-800'
                    : 'text-ink-700 hover:bg-ink-100'
                }`
              }
            >
              {t('admin.nav.requests')}
            </NavLink>
          </li>
        ) : null}
      </ul>

      {email ? (
        <p className="mt-6 hidden border-t border-ink-200 pt-4 text-xs text-ink-500 lg:block">
          {email}
        </p>
      ) : null}
    </nav>
  );
}
