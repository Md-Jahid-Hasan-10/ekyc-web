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
 * <p><strong>AND THE REVIEW QUEUE IS NO WIDER THAN THE REVIEWERS.</strong> The platform
 * administrator's job is banks, not cases. A bank's cases are judged by that bank's own
 * staff — a maker, a checker, or the bank's administrator — so the Review queue link
 * belongs to those three and not to the platform tier.
 */
export function AdminNav({
  platformAllowed,
  settingsAllowed,
  staffAllowed,
  reviewAllowed,
}: {
  platformAllowed: boolean;
  settingsAllowed: boolean;
  staffAllowed: boolean;
  reviewAllowed: boolean;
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

        {reviewAllowed ? (
          <li>
            {/*
              THE REVIEW QUEUE IS FOR THE PEOPLE WHO REVIEW. A platform administrator
              manages banks; a bank's cases are judged by that bank's own staff, and the
              API refuses the platform administrator on the route — so the navigation must
              not offer it either.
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
      </ul>

      {email ? (
        <p className="mt-6 hidden border-t border-ink-200 pt-4 text-xs text-ink-500 lg:block">
          {email}
        </p>
      ) : null}
    </nav>
  );
}
