import { useEffect } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { getCurrentStaff, type CurrentStaffMember } from '@/features/admin/currentStaffApi';
import { useStaffStore } from '@/stores/staffStore';

/**
 * Reads who the signed-in staff member is, ONCE, and holds it for the header.
 *
 * <p><strong>WHY THE HEADER ASKS, AND NOT EACH PAGE.</strong> The role and the branch are
 * at the top of every console page, so fetching them in each page would be the same
 * request made again on every navigation. The read happens once, here, and the answer
 * goes into the store where the roles already are.
 *
 * <p><strong>AND WHY THE BRANCH IS READ FRESH, RATHER THAN OUT OF THE TOKEN.</strong> The
 * access token is a snapshot from the moment it was issued, and a bank's administrator may
 * move a maker to another branch while that maker's token is still valid. So the branch
 * comes from the table on every read — and the page reload shows the change. A header
 * that named the wrong branch is worse than no header at all, because the maker would
 * believe they were working the wrong queue.
 *
 * <p><strong>AND WHY A FAILED READ IS QUIET.</strong> The role and the branch are a
 * convenience on top of a console that works without them. A network blip must not put
 * an error banner across every page, and it must not stop the page the user actually
 * asked for. The header shows a small retry of its own; everything else carries on.
 *
 * <p><strong>AND WHY THE HEADER IS CLEARED WHEN THE SIGN-IN ENDS.</strong> A sign-out
 * resets the whole store, so the previous user's branch cannot survive onto the next
 * user's screen. The read is keyed on the signed-in email, so a different user asks again
 * rather than seeing the last one's answer from the cache.
 *
 * @returns the query, so the caller can show a loading state and offer a retry
 */
export function useCurrentStaff(): UseQueryResult<CurrentStaffMember, Error> {
  const setStaffProfile = useStaffStore((state) => state.setStaffProfile);
  const email = useStaffStore((state) => state.email);

  const currentStaff = useQuery({
    // THE SIGNED-IN EMAIL IS PART OF THE KEY, AND THAT IS WHAT MAKES A NEW SIGN-IN ASK
    // AGAIN. Without it, the second user to sign in on the same device would be shown the
    // first user's branch out of the cache — which is the one thing the header must never
    // do.
    queryKey: ['staff', 'me', email],
    queryFn: () => getCurrentStaff(),
    // THE ROLE AND THE BRANCH CHANGE RARELY, BUT A MOVE IS EXACTLY WHEN THEY DO. A minute
    // is short enough that a maker who was moved this morning sees it, and long enough
    // that the read is not repeated on every navigation.
    staleTime: 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    if (!currentStaff.isSuccess) {
      return;
    }

    const member = currentStaff.data;

    setStaffProfile({
      roleLabel: member?.roleLabels?.[0] ?? null,
      branch: member?.branch ?? null,
    });
  }, [currentStaff.isSuccess, currentStaff.data, setStaffProfile]);

  return currentStaff;
}

export default useCurrentStaff;
