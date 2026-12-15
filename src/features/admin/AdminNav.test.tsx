import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import {
  canManageTenantSettings,
  canMonitorTenantRequests,
  canOpenReview,
  canOpenStaff,
  canStartSession,
} from '@/auth/landingFor';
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
    monitoringAllowed: canMonitorTenantRequests(roles),
    startSessionAllowed: canStartSession(roles),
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

    // THE BREAK: "Staff", "Review queue" or "Requests" appearing here. The platform
    // administrator manages every bank; a bank's people and a bank's cases are that
    // bank's own.
    expect(navLabels()).toEqual(['All banks']);
  });

  it('offers neither the staff list nor the review queue nor the monitoring console', () => {
    renderNav(['PLATFORM_ADMIN']);

    expect(screen.queryByRole('link', { name: 'Staff' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Review queue' })).toBeNull();
    // AND NOT THE MONITORING CONSOLE. It reads the bank's review queue, and the API
    // refuses the platform administrator on that route — so the navigation must not
    // offer it either.
    expect(screen.queryByRole('link', { name: 'Requests' })).toBeNull();
  });

  it('offers NO "Start session" — the platform tier is not tied to any one bank', () => {
    renderNav(['PLATFORM_ADMIN']);

    // THE BREAK: "Start session" appearing here. Starting a customer's journey is one
    // bank's own act, and the platform administrator is not tied to one bank — so there
    // is no bank whose customer this would be. The API refuses them on the route.
    expect(screen.queryByRole('link', { name: 'Start session' })).toBeNull();
  });
});

describe('the sidebar for a TENANT ADMIN', () => {
  it('shows every link the tenant administrator uses today', () => {
    renderNav(['TENANT_ADMIN']);

    // The tenant administrator's own console: the staff list, the settings that are
    // the bank's decision, the read-only monitoring console, and the page that opens a
    // customer's journey. NOT "All banks" — that link is the PLATFORM tier's, and a
    // tenant administrator is one bank.
    expect(navLabels()).toEqual([
      'Staff',
      'Start session',
      'KYC steps',
      'Risk matrix',
      'Branches',
      'Webhook',
      'Requests',
    ]);
  });

  it('offers the "Start session" link, and it points at the tenant tier', () => {
    renderNav(['TENANT_ADMIN']);

    const link = screen.getByRole('link', { name: 'Start session' });

    expect(link.getAttribute('href')).toBe('/admin/tenant/start-session');
  });

  it('offers NO review queue — the reviewer\'s working page is the reviewer\'s', () => {
    renderNav(['TENANT_ADMIN']);

    // THE BREAK: the review queue appearing in the administrator's console. The queue is
    // where a case is picked up and decided, and the API refuses an administrator on the
    // decision endpoint — so the link would lead to a page the administrator cannot act
    // in. Their view of the same records is the Requests console.
    expect(screen.queryByRole('link', { name: 'Review queue' })).toBeNull();
  });

  it('offers the monitoring console, which stays INSIDE the console', () => {
    renderNav(['TENANT_ADMIN']);

    const link = screen.getByRole('link', { name: 'Requests' });

    // THE LOAD-BEARING ASSERTION. A link to /review leaves the console — /review is a
    // sibling of /admin/* under the root route — and the navigation bar disappears with
    // it. That is the bug the monitoring page was named for.
    expect(link.getAttribute('href')).toBe('/admin/requests');
  });

  it('does NOT point the monitoring link at the reviewer\'s working page', () => {
    renderNav(['TENANT_ADMIN']);

    const link = screen.getByRole('link', { name: 'Requests' });
    expect(link.getAttribute('href')).not.toBe('/review');
  });

  it('offers the webhook configuration, and it points at the tenant tier', () => {
    // The webhook configuration holds the bank's own receiving URL and the secret the
    // platform signs with. It is the tenant administrator's page, exactly like the
    // branches and the risk matrix.
    renderNav(['TENANT_ADMIN']);

    const link = screen.getByRole('link', { name: 'Webhook' });

    expect(link.getAttribute('href')).toBe('/admin/tenant/webhook');
  });

  it('offers NO webhook configuration to the platform tier', () => {
    // The platform administrator manages the TIER, not one bank's receiving endpoint —
    // so the navigation must not offer it, the same way it offers neither the staff
    // list nor the review queue.
    renderNav(['PLATFORM_ADMIN']);

    expect(screen.queryByRole('link', { name: 'Webhook' })).toBeNull();
  });

  it('offers NO webhook configuration to a maker or a checker', () => {
    renderNav(['MAKER']);
    expect(screen.queryByRole('link', { name: 'Webhook' })).toBeNull();

    renderNav(['CHECKER']);
    expect(screen.queryByRole('link', { name: 'Webhook' })).toBeNull();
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

  it('offers NO "Start session" to either of them', () => {
    // A maker and a checker work on cases that have already been opened. Starting a
    // customer's journey is the administrator's act, and the API refuses both on the
    // route — so the navigation must not offer them the link either.
    renderNav(['MAKER']);
    expect(screen.queryByRole('link', { name: 'Start session' })).toBeNull();

    renderNav(['CHECKER']);
    expect(screen.queryByRole('link', { name: 'Start session' })).toBeNull();
  });
});

describe('the sidebar for a user with no role', () => {
  it('shows nothing', () => {
    renderNav([]);

    expect(navLabels()).toEqual([]);
  });
});
