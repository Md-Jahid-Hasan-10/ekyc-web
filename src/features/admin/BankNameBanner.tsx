import { useTranslation } from '@/i18n';
import { useStaffStore } from '@/stores/staffStore';
import { useBankName } from '@/hooks/useBankName';
import { STAFF_ROLES } from '@/auth/landingFor';

/**
 * The bank's name, large, at the top of the console.
 *
 * <p><strong>WHY THE NAME IS THE LARGEST THING ON THE SCREEN.</strong> A maker looking at
 * a case, and a tenant administrator looking at a staff list, are both working INSIDE one
 * bank. The name is what tells them which one — and a screen that lists a bank's customers
 * without saying whose bank it is invites the one mistake this whole console exists to
 * prevent: acting on another bank's case.
 *
 * <p><strong>AND WHY A PLATFORM ADMINISTRATOR SEES NOTHING HERE.</strong> They work for
 * every bank, so there is no one name to give. The banner renders nothing at all for them
 * — not an empty space with a rule under it, not a placeholder. The absence is the answer.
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
 */
export function BankNameBanner() {
  const { t } = useTranslation();
  const bankName = useStaffStore((state) => state.bankName);
  const roles = useStaffStore((state) => state.roles);

  // THE NAME IS FETCHED HERE, BY THE BANNER THAT SHOWS IT.
  //
  // The read is cached by its query key, so the administrator's console and the
  // reviewer's console — and every navigation between pages — cost ONE request, not
  // one per banner. Putting the read here rather than in each layout is what makes the
  // banner correct wherever it is placed: a component that renders a name it did not
  // ask for is a component that can show a stale one.
  useBankName();

  // A PLATFORM ADMINISTRATOR IS SHOWN NO BANK NAME — AND THE CLIENT SAYS SO ITSELF.
  //
  // The server already answers "no bank" for them, and that is the rule that matters.
  // But a platform administrator IS anchored at a tenant row — the platform's own
  // tenant — so an answer of "eKYC Platform" would be a truthful description of which
  // tenant row they are attached to, and it would be painted across their console as
  // though it were a bank.
  //
  // So the rule is held on BOTH sides. The server refuses to name a bank for a
  // platform administrator, and the client refuses to display one. A client that
  // renders whatever it is given has no protection at all if the server's rule ever
  // changes — and this is the one screen where a wrong name is a wrong decision.
  if (roles.includes(STAFF_ROLES.platformAdmin)) {
    return null;
  }

  // NO BANK, NO BANNER. The platform administrator works for every bank, so there is no
  // name to show — and a rule under an empty space would read as a broken layout.
  if (bankName === null || bankName === '') {
    return null;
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
    </header>
  );
}

export default BankNameBanner;
