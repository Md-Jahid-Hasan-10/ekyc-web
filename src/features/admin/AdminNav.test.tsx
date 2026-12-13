import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import { canManageTenantSettings, canOpenReview, canOpenStaff } from '@/auth/landingFor';
import { AdminNav } from './AdminNav';

/**
 * THE SIDEBAR, PER ROLE.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The navigation is the app's promise to
 * the user about what they may open. A link to a page that would be refused is a broken
 * promise; a page the user may open but that the console hides is a page nobody can
 * reach. So the width of the sidebar is pinned per role here.
 *
 * <p><strong>THE FLAGS COME FROM THE PREDICATES, NOT FROM A HAND-WRITTEN TABLE.</strong>
 * Each test builds its flags by calling the same {@link landingFor} predicates the layout
 * calls. A test that wrote {@code platformAllowed: true, staffAllowed: false} by hand
 * would prove the sidebar renders what it was told — not that the console tells it the
 * truth. So a wrong predicate fails this test too.
 */

/** The flags a role's console is given, computed the way the layout computes them. */
function flagsFor(roles: string[]) {
  return {
    platformAllowed: roles.includes('PLATFORM_ADMIN'),
    settingsAllowed: canManageTenantSettings(roles),
    staffAllowed: canOpenStaff(roles),
    reviewAllowed: canOpenReview(roles),
  };
}

function renderNav(roles: string[]) {
  return render(
    <I18nProvider initialLocale="en">
      <MemoryRouter>
        <AdminNav {...flagsFor(roles)} />
      </MemoryRouter>
    </I18nProvider>,
  );
}

/** The labels of the sidebar's links, in the order they are drawn. */
function navLabels(): string[] {
  return screen
    .queryAllByRole('link')
    .map((link) => link.textContent?.trim() ?? '');
}

describe('the sidebar for a PLATFORM ADMIN', () => {
  it('shows ONLY "All banks"', () => {
    renderNav(['PLATFORM_ADMIN']);

    // THE BREAK: "Staff" and "Review queue" appearing here. The platform administrator
    // manages every bank; a bank's people and a bank's cases are that bank's own.
    expect(navLabels()).toEqual(['All banks']);
  });

  it('offers neither the staff list nor the review queue', () => {
    renderNav(['PLATFORM_ADMIN']);

    expect(screen.queryByRole('link', { name: 'Staff' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Review queue' })).toBeNull();
  });
});

describe('the sidebar for a TENANT ADMIN', () => {
  it('shows every link the tenant administrator uses today', () => {
    renderNav(['TENANT_ADMIN']);

    // The tenant administrator's own console: the staff list, the settings that are
    // the bank's decision, and the review queue — which they may work when a reviewer
    // is deactivated. NOT "All banks" — that link is the PLATFORM tier's, and a tenant
    // administrator is one bank.
    expect(navLabels()).toEqual([
      'Staff',
      'KYC steps',
      'Risk matrix',
      'Branches',
      'Review queue',
    ]);
  });
});

describe('the sidebar for a MAKER and a CHECKER', () => {
  it('shows the review queue to a maker', () => {
    renderNav(['MAKER']);

    expect(navLabels()).toEqual(['Review queue']);
  });

  it('shows the review queue to a checker', () => {
    renderNav(['CHECKER']);

    expect(navLabels()).toEqual(['Review queue']);
  });
});

describe('the sidebar for a user with no role', () => {
  it('shows nothing', () => {
    renderNav([]);

    expect(navLabels()).toEqual([]);
  });
});
