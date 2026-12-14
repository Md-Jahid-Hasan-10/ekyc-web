import { useTranslation } from '@/i18n';
import { useStaffStore } from '@/stores/staffStore';
import { useBankName } from '@/hooks/useBankName';
import { useCurrentStaff } from '@/hooks/useCurrentStaff';
import { STAFF_ROLES } from '@/auth/landingFor';
import type { UseQueryResult } from '@tanstack/react-query';
import type {
  AssignedBranch,
  CurrentStaffMember,
} from '@/features/admin/currentStaffApi';

/**
 * The bank's name, large, at the top of the console — and who is looking at it.
 *
 * <p><strong>WHY THE NAME IS THE LARGEST THING ON THE SCREEN.</strong> A maker looking at
 * a case, and a tenant administrator looking at a staff list, are both working INSIDE one
 * bank. The name is what tells them which one — and a screen that lists a bank's customers
 * without saying whose bank it is invites the one mistake this whole console exists to
 * prevent: acting on another bank's case.
 *
 * <p><strong>AND WHY A PLATFORM ADMINISTRATOR SEES NO BANK NAME.</strong> They work for
 * every bank, so there is no one name to give. The banner renders no name for them — not
 * an empty space with a rule under it, not a placeholder. The absence is the answer.
 *
 * <p><strong>WHY THE NAME IS TRUNCATED WITH A TOOLTIP RATHER THAN WRAPPED.</strong> A
 * bank's name is a title, not a sentence. A name that wraps onto three lines pushes the
 * page's own heading off the screen on a phone, and the console's heading is what the
 * page IS — "Staff", "Requests", "KYC steps". So the name takes the space it needs up to a
 * point, then truncates, and the full name is available on hover and to a screen reader.
 *
 * <p><strong>AND WHY THERE IS NO FONT DEPENDENCY.</strong> The app is used on mobile data
 * in Bangladesh, where an extra font download is a real cost — so the weight, the tracking
 * and the size do the work, using the stack the whole app already uses. Nothing here can
 * fail to load, and nothing here waits for a network round trip to look right.
 *
 * <p><strong>AND WHY THE ROLE AND THE BRANCH SIT UNDER THE NAME.</strong> The name says
 * WHICH bank; the role says WHAT the person does there; the branch says WHICH queue. A
 * maker and a checker in the same branch read the same cases and do different things with
 * them, so the header has to say which one this is — and a bank administrator, who
 * administers the whole bank, has no queue at all, so they get no branch line.
 *
 * <p><strong>THE ROLE IS THE SERVER'S WORD.</strong> "Bank Admin", "Checker", "Maker",
 * "Platform Admin" — the server owns those strings, because it also owns the navigation
 * that names them the same way. A client-side copy would be right until a role was added,
 * and then the header and the menu would disagree.
 */
export function BankNameBanner() {
  const { t } = useTranslation();
  const bankName = useStaffStore((state) => state.bankName);
  const roles = useStaffStore((state) => state.roles);
  const roleLabel = useStaffStore((state) => state.roleLabel);
  const branch = useStaffStore((state) => state.branch);

  // THE NAME IS FETCHED HERE, BY THE BANNER THAT SHOWS IT.
  //
  // The read is cached by its query key, so the administrator's console and the
  // reviewer's console — and every navigation between pages — cost ONE request, not
  // one per banner. Putting the read here rather than in each layout is what makes the
  // banner correct wherever it is placed: a component that renders a name it did not
  // ask for is a component that can show a stale one.
  useBankName();

  // THE ROLE AND THE BRANCH COME FROM THE SAME READ, AND THE HEADER IS WHAT ASKS FOR
  // THEM. The bank name is a separate read because it is a separate question — and it
  // is answered by a different endpoint, one the platform console also uses.
  const currentStaff = useCurrentStaff();

  // A PLATFORM ADMINISTRATOR IS SHOWN NO BANK NAME — AND THE CLIENT SAYS SO ITSELF.
  //
  // The server already answers "no bank" for them, and that is the rule that matters.
  // But a platform administrator IS anchored at a tenant row — the platform's own
  // tenant — so an answer of "eKYC Platform" would be a truthful description of which
  // tenant row they are attached to, and it would be painted across their console as
  // though it were a bank.
  //
  // So the rule is held on BOTH sides. The server refuses to name a bank for a
  // platform administrator, and so does {@link useBankName}, which never writes a name
  // for one into the store. This component therefore does not repeat the rule: it reads
  // the name, and the name is absent for a platform administrator because the rule was
  // already applied where the name is fetched. A client that renders whatever it is given
  // has no protection at all if the server's rule ever changes — and this is the one
  // screen where a wrong name is a wrong decision.

  // SOMEONE WHO WORKS A QUEUE GETS A BRANCH LINE, WHETHER OR NOT THEY HAVE ONE.
  //
  // A maker and a checker work a branch's queue; an administrator administers the whole
  // bank. So "no branch" means two different things — "you work at no branch yet" and
  // "you work at every branch" — and the header has to say which one it is. The ROLE
  // decides that, and it is the SAME predicate the Staff page uses to decide whether to
  // ASK for a branch, so the two can never disagree.
  const worksAtABranch =
    roles.includes(STAFF_ROLES.maker) || roles.includes(STAFF_ROLES.checker);

  // NO BANK, NO BANNER — UNLESS THERE IS A ROLE TO SHOW.
  //
  // A platform administrator has no bank, so the band that says "your bank" has nothing
  // to be a band about. But they DO have a role, and "Platform Admin" is the one fact the
  // header can honestly give them. So the band is drawn without the name for them, and
  // the band is not drawn at all only when there is neither a name nor a role.
  if (bankName === null || bankName === '') {
    if (roleLabel === null) {
      return null;
    }

    return (
      <header
        className="rounded-xl bg-gradient-to-r from-brand-900 to-brand-700 px-5 py-4 shadow-sm sm:px-6 sm:py-5"
        data-testid="bank-name-banner"
      >
        <RoleAndBranch
          roleLabel={roleLabel}
          branch={branch}
          worksAtABranch={worksAtABranch}
        />
        <ProfileStatus query={currentStaff} />
      </header>
    );
  }

  return (
    <header
      // THE NAME IS THE PAGE'S SUBJECT, SO IT IS THE HEADING. The console's own <h1>
      // names the page; this names the bank the page belongs to.
      //
      // AND IT IS A BAND, NOT A CARD. A band with square corners and a full-bleed
      // colour reads as a masthead; a rounded panel with a border reads as one more
      // thing on the page, and the bank's name should not be one more thing.
      className="rounded-xl bg-gradient-to-r from-brand-900 to-brand-700 px-5 py-5 shadow-sm sm:px-6 sm:py-6"
      data-testid="bank-name-banner"
    >
      <p
        className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-200"
        aria-hidden="true"
      >
        {t('admin.bankName.label')}
      </p>

      <h2
        className="mt-1 truncate text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl"
        title={bankName}
      >
        {bankName}
      </h2>

      <RoleAndBranch
        roleLabel={roleLabel}
        branch={branch}
        worksAtABranch={worksAtABranch}
      />
      <ProfileStatus query={currentStaff} />
    </header>
  );
}

/**
 * The small loading mark and the retry, under the header's own line.
 *
 * <p><strong>THE HEADER IS NOT BLOCKED BY A FAILED READ.</strong> The role and the branch
 * are a convenience on top of a console that works without them, so a network blip must
 * not put an error banner across every page and must not stop the page the user actually
 * asked for. So the failure shows here, in the header, as a small retry — and everything
 * else on the page carries on.
 *
 * <p><strong>AND THE LOADING MARK IS SMALL, BECAUSE IT IS A WAIT, NOT A PAGE.</strong> A
 * full-page spinner for a decoration would be a page that appears broken for half a
 * second on every console open. A quiet mark in the corner says "this is coming" without
 * pretending anything is wrong.
 *
 * @param query the current-user read
 */
function ProfileStatus({
  query,
}: {
  query: UseQueryResult<CurrentStaffMember, Error>;
}) {
  const { t } = useTranslation();

  if (query.isPending) {
    return (
      <p
        className="mt-2 text-xs text-brand-200"
        data-testid="staff-profile-loading"
        aria-live="polite"
      >
        {t('admin.bankName.loadingProfile')}
      </p>
    );
  }

  if (query.isError) {
    return (
      <p className="mt-2 flex flex-wrap items-center gap-2 text-xs" data-testid="staff-profile-error">
        <span className="text-brand-100">{t('admin.bankName.profileFailed')}</span>
        <button
          type="button"
          className="rounded bg-white/15 px-2 py-0.5 text-xs font-semibold text-white hover:bg-white/25"
          onClick={() => void query.refetch()}
        >
          {t('app.retry')}
        </button>
      </p>
    );
  }

  return null;
}

/**
 * The role badge and the branch line, under the bank's name.
 *
 * <p><strong>THE ROLE IS A BADGE AND THE BRANCH IS PLAIN TEXT, BECAUSE THEY ARE NOT THE
 * SAME KIND OF THING.</strong> The role is a small, closed set of words — four of them —
 * and a badge is how the console shows a closed set. The branch is a name the bank chose,
 * of any length, and a badge around it would turn a place into a status.
 *
 * <p><strong>AND THE BRANCH LINE IS ONLY DRAWN FOR SOMEONE WHO WORKS AT A BRANCH.</strong> A
 * bank administrator administers every branch, so a branch line under their role would be
 * a lie about where they work. A maker with no assignment yet is a real state the
 * platform allows — the bank administrator can assign one later — so their line says "No
 * branch assigned" rather than being blank, which would look like a broken layout.
 */
function RoleAndBranch({
  roleLabel,
  branch,
  worksAtABranch,
}: {
  roleLabel: string | null;
  branch: AssignedBranch | null;
  worksAtABranch: boolean;
}) {
  const { t } = useTranslation();

  if (roleLabel === null && branch === null && !worksAtABranch) {
    return null;
  }

  // A MAKER WITH NO BRANCH IS NOT A BROKEN LAYOUT — IT IS A FACT THE BANK CAN FIX.
  //
  // The line says so in words, so a maker who sees it knows to ask their administrator
  // rather than to think the console has failed. An administrator gets no line at all,
  // because "No branch assigned" would be a falsehood about them.
  const branchLine =
    branch !== null ? branchText(branch) : worksAtABranch ? t('admin.bankName.noBranch') : null;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {roleLabel !== null ? (
        <span
          className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white"
          data-testid="staff-role-badge"
        >
          {roleLabel}
        </span>
      ) : null}

      {branchLine !== null ? (
        <span
          className="min-w-0 truncate text-sm text-brand-100"
          data-testid="staff-branch-line"
          title={branchLine}
        >
          {branchLine}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The branch as a person reads it.
 *
 * <p><strong>THE NAME, AND THE CODE IN BRACKETS — UNLESS THERE IS NO CODE.</strong> The
 * code is what a case carries and what a person quotes when they ask which queue they
 * work, so it belongs beside the name. A branch with no code has only a name to give, and
 * a pair of empty brackets would be a hole in the middle of a sentence.
 *
 * @param branch the branch
 * @returns the text
 */
function branchText(branch: AssignedBranch): string {
  if (branch.name === null || branch.name === '') {
    return branch.code;
  }

  if (branch.code === null || branch.code === '') {
    return branch.name;
  }

  return `${branch.name} (${branch.code})`;
}

export default BankNameBanner;
