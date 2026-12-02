import type { ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { LanguageSwitcher } from '@/i18n/LanguageSwitcher';

/**
 * The layout shell.
 *
 * <p><strong>Bangla-first typography.</strong> The customers this app serves read Bangla, so
 * the font stack leads with a Bangla face and the document declares {@code lang="bn"}. The
 * fallback chain is chosen for the handsets common in Bangladesh: Noto Sans Bengali first
 * (it is the most complete Bangla face), then Solaiman (the other widely-installed Bangla
 * font on Android), then the generic sans.
 *
 * <p><strong>Why the shell is minimal.</strong> Every pixel of chrome is a pixel the
 * customer's document camera does not get, and every element in the frame is an element the
 * customer might read by mistake. The shell does the three things that matter — the
 * language switcher, the landmark structure, and the skip link — and nothing else.
 */
export function AppShell() {
  const { t } = useTranslation();

  return (
    <div className="app-shell">
      {/*
        The skip link. A keyboard user on a form page would otherwise have to tab through
        the header on every step. It is hidden until focused, which is the standard pattern
        — visually hidden, but visible the moment it is focused.
      */}
      <a href="#main-content" className="skip-link">
        {t('app.skipToContent')}
      </a>

      <header className="app-header">
        <div className="app-header__brand">
          <span className="app-header__title">{t('app.title')}</span>
          <span className="app-header__tagline">{t('app.tagline')}</span>
        </div>
        <LanguageSwitcher />
      </header>

      <main id="main-content" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="app-footer">
        <p>{t('app.footerNote')}</p>
      </footer>
    </div>
  );
}

/**
 * A centred card, for the pages that need one.
 */
export function AuthCard({ children }: { children: ReactNode }) {
  return <div className="auth-card">{children}</div>;
}
