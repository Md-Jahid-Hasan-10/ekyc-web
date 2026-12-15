import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useStaffStore } from '@/stores/staffStore';
import { canOpenPlatform, landingFor } from '@/auth/landingFor';

/**
 * THE ROLE GUARD — THE ANSWER TO "MAY THIS USER OPEN THIS URL".
 *
 * <p><strong>WHY THE MENU ALONE IS NOT ENOUGH.</strong> The navigation shows what a user
 * may open, but a URL can be typed. A platform administrator who types {@code /review}
 * would be shown a bank's cases if the route had no gate of its own — and a page the
 * navigation deliberately hides but the URL still serves is a page the guard was supposed
 * to close. So the console hides it AND the route refuses it, and the two read the same
 * predicates from {@link ./landingFor}.
 *
 * <p><strong>WHY IT IS ONE REUSABLE COMPONENT AND NOT A COPY PER ROUTE.</strong> Each
 * route names the roles it admits and where a refused user goes. The gate itself — wait
 * for the session, send a signed-out visitor to the login page, redirect a signed-in
 * visitor who lacks the role — is written once, so a second guarded route cannot get the
 * guard subtly wrong.
 *
 * <p><strong>WHY IT WAITS WHILE THE SESSION IS BEING RESTORED.</strong> The access token
 * lives in memory, so immediately after a reload the store says "not signed in". A guard
 * that acted on that would bounce the user to the login page BEFORE the refresh token had
 * been exchanged — that is the "a refresh logs me out" bug. While the restore is in flight
 * the answer is not known, and redirecting on an unknown answer is how a signed-in user
 * gets thrown out. So the guard renders nothing and waits.
 *
 * <p><strong>AND WHY A REFUSED USER IS REDIRECTED RATHER THAN SHOWN A 403.</strong> A
 * refusal page would tell the user the console exists and that they are forbidden from it.
 * A redirect sends them somewhere they CAN use, which is what they were trying to reach.
 */
export function RequireRoles({
  allowed,
  redirectTo,
  children,
}: {
  /** The roles that may open this route. */
  allowed: string[];
  /** Where a signed-in user without one of those roles is sent. */
  redirectTo: string;
  /** What the route renders when the user may open it. */
  children: ReactNode;
}) {
  const location = useLocation();
  const roles = useStaffStore((state) => state.roles);
  const signedIn = useStaffStore((state) => state.signedIn);
  const restoring = useStaffStore((state) => state.restoring);

  if (restoring) {
    return null;
  }

  if (!signedIn) {
    return <Navigate to="/auth/login" replace state={{ from: location.pathname }} />;
  }

  const admitted = roles.some((role) => allowed.includes(role));

  if (!admitted) {
    return <Navigate to={redirectTo} replace />;
  }

  return <>{children}</>;
}

/**
 * THE PLATFORM ADMINISTRATOR GUARD — THE ANSWER TO "MAY THIS USER OPEN THE PLATFORM
 * CONSOLE".
 *
 * <p><strong>WHY IT IS NOT {@link RequireRoles} WITH A REDIRECT.</strong>
 * {@code RequireRoles} takes ONE destination, and the platform route cannot use a fixed
 * one: redirecting to {@code LANDINGS.platform} would send a refused user straight back to
 * the guarded route — an infinite loop — and redirecting to {@code LANDINGS.tenant} would
 * send a maker or a checker to a route that refuses them, which is the same loop with an
 * extra step. The correct destination DEPENDS ON THE ROLE, and a role-dependent
 * destination is what {@link landingFor} already computes.
 *
 * <p><strong>SO THE REFUSED USER IS SENT TO THEIR OWN LANDING.</strong> A tenant
 * administrator lands at {@code /admin/tenant} and a maker or a checker at
 * {@code /review}. Neither is the guarded route, so neither loops — and both are places
 * the user CAN do something, which is what a redirect is for.
 *
 * <p><strong>AND {@code RequireRoles}' SIGNATURE IS NOT CHANGED.</strong> The four
 * existing call sites pass a fixed destination that is correct for their routes. Widening
 * the component to compute its own destination would change what those routes do, and a
 * guard that cannot be reused is a guard that gets copied — and a copy gets it wrong.
 */
export function RequirePlatformAdmin({ children }: { children: ReactNode }) {
  const location = useLocation();
  const roles = useStaffStore((state) => state.roles);
  const signedIn = useStaffStore((state) => state.signedIn);
  const restoring = useStaffStore((state) => state.restoring);

  // THE SAME WAIT AS THE OTHER GUARDS. The access token lives in memory, so immediately
  // after a reload the store says "not signed in" — and redirecting on that answer is how
  // a signed-in user gets thrown out.
  if (restoring) {
    return null;
  }

  if (!signedIn) {
    return <Navigate to="/auth/login" replace state={{ from: location.pathname }} />;
  }

  if (!canOpenPlatform(roles)) {
    return <Navigate to={landingFor(roles)} replace />;
  }

  return <>{children}</>;
}

/**
 * THE SIGNED-IN STAFF GUARD — THE ANSWER TO "IS ANYBODY SIGNED IN".
 *
 * <p><strong>WHY THIS EXISTS ALONGSIDE {@link RequireRoles}.</strong> Some routes are for
 * every staff member and no customer. The settings page is one: changing your own
 * password is not a privilege, it is not something one role may do and another may not.
 * Every staff member does it, and a customer has no account to change.
 *
 * <p><strong>SO A ROLE LIST WOULD BE THE WRONG SHAPE.</strong> A predicate naming the
 * four staff roles would be a second copy of the list of roles — a list the SERVER owns,
 * and the same list that would have to change when a fifth role was added. A guard that
 * admits "anybody who is signed in" says what it means and cannot be wrong about which
 * roles exist.
 *
 * <p><strong>AND IT WAITS WHILE THE SESSION IS BEING RESTORED, FOR THE SAME REASON THE
 * ROLE GUARD DOES.</strong> Immediately after a reload the store says "not signed in"
 * because the access token lives in memory. Redirecting on that answer is the "a refresh
 * logs me out" bug. So the guard renders nothing and waits for the answer.
 *
 * <p><strong>AND A VISITOR IS SENT TO THE LOGIN PAGE, NOT SHOWN A REFUSAL.</strong> A
 * refusal page would tell an anonymous visitor that the settings page exists. A redirect
 * sends them where they can do something.
 */
export function RequireSignedInStaff({ children }: { children: ReactNode }) {
  const location = useLocation();
  const signedIn = useStaffStore((state) => state.signedIn);
  const restoring = useStaffStore((state) => state.restoring);

  if (restoring) {
    return null;
  }

  if (!signedIn) {
    return <Navigate to="/auth/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}

export default RequireRoles;
