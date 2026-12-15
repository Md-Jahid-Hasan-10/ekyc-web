import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "@/i18n";
import { useStaffStore } from "@/stores/staffStore";
import { BankNameBanner } from '@/features/admin/BankNameBanner';

/**
 * The staff reviewer app's layout.
 *
 * <p>Lazy-loaded and separate from the customer flow, so a staff user never downloads the
 * camera code and a customer never downloads the reviewer's diff viewer.
 *
 * <p><strong>WHY THERE IS A SIGNED-IN GUARD HERE AND NOT ONLY IN THE ADMIN LAYOUT.</strong>
 * The reviewer queue holds the bank's case list, so a signed-out visitor must not be
 * admitted to it. Without the guard, a person who typed {@code /review} — or who opened a
 * bookmark on a machine left unlocked at the branch — was shown the reviewer's page with
 * an empty table and a "sign in again" panel, which is indistinguishable from a broken
 * app. The admin console already had this guard; the reviewer console did not, and the
 * two are the same kind of surface.
 *
 * <p><strong>WHY IT REDIRECTS RATHER THAN SHOWING AN ERROR.</strong> A refusal page would
 * tell an anonymous visitor that the console exists and that they are forbidden from it.
 * A redirect to the login page tells them nothing, and lets them in the moment they sign
 * in — which is what they were trying to do.
 */
export function ReviewLayout() {
  const { t } = useTranslation();
  const location = useLocation();
  const signedIn = useStaffStore((state) => state.signedIn);
  const restoring = useStaffStore((state) => state.restoring);

  // THE GUARD WAITS WHILE THE SESSION IS BEING RESTORED. The access token lives in
  // memory, so right after a reload the store says "not signed in" — and redirecting on
  // that would throw a signed-in reviewer out on every refresh, before the refresh token
  // had a chance to be exchanged. See the same guard in the admin layout.
  if (restoring) {
    return null;
  }

  if (!signedIn) {
    return (
      <Navigate to="/auth/login" replace state={{ from: location.pathname }} />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/*
        THE BANK'S NAME IS THE BANNER ABOVE THE REVIEWER'S OWN HEADING.

        It is the FIRST thing on the queue, because the reviewer is holding cases that
        belong to ONE bank and whose cases they are should be the first thing they read.
      */}
      <BankNameBanner />

      <h1 className="text-xl font-bold text-ink-900">{t("review.title")}</h1>
      <Outlet />
    </div>
  );
}

export default ReviewLayout;
