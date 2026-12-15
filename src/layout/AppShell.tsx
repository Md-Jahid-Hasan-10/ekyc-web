import type { ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { LanguageSwitcher } from '@/i18n/LanguageSwitcher';
import { ProfileMenu } from '@/features/settings/ProfileMenu';
import { isStaffRoute } from '@/auth/routeAudience';
import { useStaffStore } from '@/stores/staffStore';

/**
 * The layout shell.
 *
 * <p><strong>A FONT STACK THAT SERVES BOTH CATALOGUES.</strong> The customers this app
 * serves read Bangla and the app opens in English, so the font stack leads with a Bangla
 * face and falls through to a Latin one for English glyphs — which is why the chain ends
 * {@code 'Noto Sans Bengali', 'Solaiman', 'Noto Sans', sans-serif} rather than naming one
 * face. The fallback chain is chosen for the handsets common in Bangladesh: Noto Sans
 * Bengali first (it is the most complete Bangla face), then Solaiman (the other
 * widely-installed Bangla font on Android), then a generic sans. The document declares
 * {@code lang="en"} because that is the locale the app opens in.
 *
 * <p><strong>Why the shell is minimal.</strong> Every pixel of chrome is a pixel the
 * customer's document camera does not get, and every element in the frame is an element the
 * customer might read by mistake. The shell does the three things that matter — the
 * language switcher, the landmark structure, and the skip link — and nothing else.
 *
 * <p><strong>WHY THE HEADER IS STICKY.</strong> On the customer's phone the journey is a
 * long scroll. A header that scrolls away takes the language switcher with it, and a
 * customer who wants to switch to Bangla mid-journey has to scroll back up to find it.
 * The header is short, so the cost of pinning it is one line of screen.
 */
export function AppShell() {
  const { t } = useTranslation();
  const location = useLocation();
  // THE STAFF CHROME IS FOR STAFF ONLY, AND ONLY ON A STAFF ROUTE.
  //
  // <p><strong>WHY THE ROUTE IS PART OF THE TEST AND NOT JUST THE SIGN-IN STATE.</strong>
  // The staff access token lives in a module-level variable and the staff store is plain
  // in-memory state, and NEITHER IS CLEARED BY A NAVIGATION. So a staff user who is signed
  // in and then opens a customer's handoff link on the same browser arrives at the
  // customer's journey with {@code signedIn} still true — and the customer's header drew a
  // "Sign out" button, whose only job is to revoke the REVIEWER's refresh token. Measured
  // on 13 Dec 2026: the customer's document-camera screen carried a button that would have
  // thrown the reviewer out of their console.
  //
  // <p><strong>AND NOW THE PROFILE MENU CARRIES THE SIGN-OUT TOO.</strong> The menu is
  // the one thing that gathers what belongs to the person's own account, so the sign-out
  // sits inside it — below the settings link — rather than beside it in the header. The
  // gate is unchanged, and it now gates the whole menu, sign-out included.
  //
  // <p>The customer holds a session token and the staff hold a staff credential, so the
  // SURFACE decides. {@link isStaffRoute} names the reviewer's queue and the two admin
  // consoles; the customer's flow and resume routes are not on it, and a route in neither
  // list gets no staff chrome either.
  const signedIn = useStaffStore((state) => state.signedIn);
  const onStaffRoute = isStaffRoute(location.pathname);

  return (
    /*
      THE SHELL FILLS THE VIEWPORT, AND THE FOOTER SITS AT ITS BOTTOM.

      <p><strong>THE HEIGHT IS THE ARBITRARY-VALUE FORM, AND IT HAS TO BE.</strong> The
      class this used to carry — {@code min-h-100dvh} — DOES NOT EXIST IN TAILWIND v4,
      and the build did not complain: an unknown utility is simply not emitted. So the
      shell had no height at all, {@code main}'s {@code flex-1} had nothing to fill, and
      on a short page — the sign-in page, above all — the footer sat directly under the
      card, halfway up the screen, instead of at the bottom.

      <p><strong>WHY {@code min-h-[100dvh]} AND NOT {@code min-h-full}.</strong> A
      percentage min-height resolves against the PARENT's height, and {@code #root}'s
      height is itself only a min-height — so {@code min-h-full} would resolve against an
      indefinite height and fall back to the content's own height, which is the same bug
      wearing a different name. The arbitrary value is the viewport, stated directly.

      <p><strong>WHY dvh AND NOT vh.</strong> On a phone the browser's chrome slides in
      and out as the page scrolls, so {@code vh} is taller than the visible area and
      {@code dvh} tracks it. The footer is at the bottom of what the user can actually
      see.
    */
    <div className="flex min-h-[100dvh] flex-col bg-ink-50 text-ink-900">
      {/*
        The skip link. A keyboard user on a form page would otherwise have to tab through
        the header on every step. It is hidden until focused, which is the standard pattern
        — visually hidden, but visible the moment it is focused.
      */}
      <a href="#main-content" className="skip-link">
        {t('app.skipToContent')}
      </a>

      <header className="sticky top-0 z-20 border-b border-ink-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-col">
            {/*
              THE HEADER CARRIES THE PRODUCT NAME AND NOTHING ELSE.

              <p><strong>WHY THE TAGLINE IS GONE.</strong> It used to read "Secure, simple,
              in your language", under the product name. It made a promise the screen
              could not keep — the language switcher is a small select in the corner, and
              a customer who never noticed it was reading a Bangla app under an English
              promise. And it was the second line of a header that sits on every screen
              the customer will ever see, including the document camera's, where every
              pixel is a pixel the camera does not get.

              <p><strong>SO THE HEADER IS THE PRODUCT NAME AND THE CONTROLS.</strong> The
              language switcher is still there — it is one tap away for the customer who
              wants Bangla — and the sign-out button is still there for the staff on a
              staff route. That is the whole of what this bar needs to carry.
            */}
            <span className="truncate text-base font-bold text-ink-900">{t('app.title')}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {/*
              THE STAFF CONTROLS, AND THEY ARE GATED ON THE ROUTE EXACTLY AS THE
              SIGN-OUT BUTTON IS.

              <p><strong>WHY THE PROFILE MENU IS HERE AND NOT IN THE ADMIN CONSOLE.</strong>
              The console's sidebar is drawn only for the people who have a console — a
              platform administrator, a tenant administrator. A maker and a checker do not
              have one; the console bounces them to the review queue. So a settings page
              reached from the console's sidebar would be reachable for two of the four
              roles it is for. The profile menu lives in the SHELL, which every staff
              surface sits inside, so all four roles have it.

              <p><strong>AND WHY IT IS NOT DRAWN FOR THE CUSTOMER.</strong> The same
              argument the sign-out button's gate makes: a customer holds no staff
              credential, has no profile to manage, and every pixel of the customer's
              header is a pixel the customer's document camera does not get. So the
              staff controls are behind the same test — signed in, and on a staff route.

              <p><strong>AND WHY THE SIGN-OUT IS NOT BESIDE IT.</strong> It used to be a
              second button here, next to the profile button, and the header said two
              unrelated things at once. The sign-out lives INSIDE the menu now, under the
              settings link, so the header carries one control and the menu gathers
              everything that belongs to the person's own account.
            */}
            {signedIn && onStaffRoute ? <ProfileMenu /> : null}
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 px-4 py-6" tabIndex={-1}>
        <div className="mx-auto w-full max-w-6xl">
          <Outlet />
        </div>
      </main>

      <footer className="border-t border-ink-200 bg-white px-4 py-4">
        <div className="mx-auto w-full max-w-6xl">
          <p className="text-xs text-ink-500">{t('app.footerNote')}</p>
        </div>
      </footer>
    </div>
  );
}

/**
 * A centred card, for the pages that need one.
 *
 * <p><strong>WHY THE CARD IS CENTRED AND NARROW.</strong> The sign-in pages are read on a
 * phone, in a hand, sometimes in a branch queue. A single narrow column with generous
 * padding gives the form one obvious axis, and the tap targets are large enough for a
 * thumb rather than a stylus.
 */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-ink-200 bg-white p-5 shadow-sm sm:p-7">
      {children}
    </div>
  );
}
