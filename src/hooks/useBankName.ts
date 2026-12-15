import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getOwnTenant } from '@/features/admin/adminApi';
import { useStaffStore } from '@/stores/staffStore';
import { STAFF_ROLES } from '@/auth/landingFor';

/**
 * Fetches the signed-in staff member's bank, ONCE, and holds it for the console.
 *
 * <p><strong>WHY THE NAME IS FETCHED HERE AND NOT IN EACH PAGE.</strong> The name is at
 * the top of every dashboard page, so fetching it in each page would be the same request
 * made again on every navigation — and a console that refetched the name as it moved
 * between pages would flicker the banner each time. So the read happens once, here, and
 * the answer goes into the store where the roles already are.
 *
 * <p><strong>AND WHY A PLATFORM ADMINISTRATOR'S EMPTY ANSWER IS NOT AN ERROR.</strong> The
 * server answers "no bank" for them — the absence IS the answer, and it is a 200 with a
 * null name, not a failure. So the banner renders nothing and no error notice appears
 * anywhere on their console.
 *
 * <p><strong>AND WHY A FAILED READ IS SILENT.</strong> The name is a convenience on top of
 * a console that works without it. A network blip must not put an error banner across
 * every page of the console, and it must not stop the page the user actually asked for.
 * The store keeps whatever it had, which is the last thing the server said was true.
 */
export function useBankName(): void {
  const setBankName = useStaffStore((state) => state.setBankName);
  const roles = useStaffStore((state) => state.roles);

  const ownTenant = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => getOwnTenant(),
    // THE NAME CHANGES WHEN THE BANK RENAMES ITSELF, AND NEVER DURING A SESSION
    // OTHERWISE. Five minutes is short enough to notice a rename and long enough that
    // the read is not repeated on every navigation.
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  // A PLATFORM ADMINISTRATOR WORKS FOR EVERY BANK, SO THE STORE NEVER HOLDS A NAME FOR
  // THEM.
  //
  // The server answers "no bank" for them — that is the rule. But the server's answer
  // is not the only thing that could put a name in the store, and the store is what the
  // banner reads. So the rule is held here too: the name is never written for a
  // platform administrator, whatever the answer says.
  const isPlatformAdmin = roles.includes(STAFF_ROLES.platformAdmin);

  useEffect(() => {
    if (!ownTenant.isSuccess) {
      return;
    }

    const name = isPlatformAdmin ? null : (ownTenant.data?.name ?? null);

    // THE STORE IS ONLY WRITTEN WHEN THE ANSWER CHANGES. Writing it on every render
    // would make every component that reads it re-render on every render.
    if (name !== useStaffStore.getState().bankName) {
      setBankName(name);
    }
  }, [ownTenant.isSuccess, ownTenant.data, isPlatformAdmin, setBankName]);
}

export default useBankName;
