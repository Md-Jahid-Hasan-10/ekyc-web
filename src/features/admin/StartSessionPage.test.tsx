import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@/i18n';
import { StartSessionPage } from './StartSessionPage';
import * as adminApi from './adminApi';
import * as branchesApi from './branchesApi';
import { ApiError } from '@/api/client';

/**
 * THE TENANT ADMINISTRATOR'S "START SESSION" PAGE.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The browser's half of the door:
 *
 * <ul>
 *   <li>The button creates a session and the page shows the LINK, the reference and the
 *       expiry — because those three are what the administrator needs to send the link
 *       and to answer "how long has this customer got?".</li>
 *   <li>The reference is OPTIONAL — a blank field sends null and the platform mints
 *       one — and a typed reference is sent as typed.</li>
 *   <li>Each click makes a NEW session, because the administrator's next customer is a
 *       different person.</li>
 *   <li>A failure is SHOWN, not swallowed.</li>
 * </ul>
 *
 * <p><strong>AND THAT THE RESPONSE CARRIES NO HANDOFF CODE.</strong> The code is inside
 * the link, and a second copy of a live credential in the page is a second place for it to
 * leak from. The page must not invent one.
 */
afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * The link the API returns.
 */
const CREATED = {
  sessionId: '0f9d2c6a-1111-4444-8888-aaaabbbbcccc',
  handoffUrl: 'http://localhost:5173/flow/0f9d2c6a-1111-4444-8888-aaaabbbbcccc?code=SECRETCODE',
  customerReference: 'ADMIN-abc',
  expiresAt: '2026-12-14T10:00:00Z',
};

/**
 * Renders the page.
 */
function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/tenant/start-session']}>
        <I18nProvider initialLocale="en">
          <StartSessionPage />
        </I18nProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('the Start session page', () => {
  it('shows the link, the reference and the expiry after a creation', async () => {
    const user = userEvent.setup();
    vi.spyOn(adminApi, 'createKycSession').mockResolvedValue(CREATED);
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Create link' }));

    await waitFor(() => {
      expect(screen.getByText(CREATED.handoffUrl)).toBeInTheDocument();
    });

    expect(screen.getByText('ADMIN-abc')).toBeInTheDocument();
    expect(screen.getByText('Expires at')).toBeInTheDocument();
  });

  it('offers a Copy link button and an Open in new tab link', async () => {
    const user = userEvent.setup();
    vi.spyOn(adminApi, 'createKycSession').mockResolvedValue(CREATED);
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Create link' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    });

    const open = screen.getByRole('link', { name: 'Open in new tab' });

    expect(open.getAttribute('href')).toBe(CREATED.handoffUrl);
    expect(open.getAttribute('target')).toBe('_blank');
  });

  it('shows NO separate handoff code', async () => {
    const user = userEvent.setup();
    vi.spyOn(adminApi, 'createKycSession').mockResolvedValue(CREATED);
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Create link' }));

    await waitFor(() => {
      expect(screen.getByText(CREATED.handoffUrl)).toBeInTheDocument();
    });

    // The code is inside the link. A second copy of it — in a field, or in the page's
    // own text — is a second place for a live credential to leak from.
    const code = CREATED.handoffUrl.split('code=')[1] ?? '';
    expect(code).not.toBe('');
    expect(screen.queryByText(code)).toBeNull();
    expect(screen.queryByLabelText(/code/i)).toBeNull();
  });

  it('sends NO reference when the field is left blank', async () => {
    const user = userEvent.setup();
    const create = vi.spyOn(adminApi, 'createKycSession').mockResolvedValue(CREATED);
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Create link' }));

    await waitFor(() => {
      expect(create).toHaveBeenCalled();
    });

    // NULL, NOT AN EMPTY STRING. The server mints a reference for a null one, and an
    // empty string would be a reference of its own — one that two administrators would
    // collide on.
    expect(create).toHaveBeenCalledWith(null);
  });

  it('sends the reference the administrator typed', async () => {
    const user = userEvent.setup();
    const create = vi.spyOn(adminApi, 'createKycSession').mockResolvedValue(CREATED);
    renderPage();

    await user.type(screen.getByLabelText('Customer reference'), 'CASE-42');
    await user.click(screen.getByRole('button', { name: 'Create link' }));

    await waitFor(() => {
      expect(create).toHaveBeenCalledWith('CASE-42');
    });
  });

  it('makes a NEW session on each click', async () => {
    const user = userEvent.setup();
    const create = vi
      .spyOn(adminApi, 'createKycSession')
      .mockResolvedValueOnce(CREATED)
      .mockResolvedValueOnce({ ...CREATED, sessionId: 'second-session' });
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Create link' }));
    await waitFor(() => {
      expect(create).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole('button', { name: 'Create link' }));
    await waitFor(() => {
      expect(create).toHaveBeenCalledTimes(2);
    });
  });

  it('shows the failure when the server refuses', async () => {
    const user = userEvent.setup();
    vi.spyOn(adminApi, 'createKycSession').mockRejectedValue(
      new ApiError(
        'client.tenant_not_active',
        'This bank is not active, so it cannot start a customer verification.',
        {},
        'req-1',
        422,
      ),
    );
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Create link' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    expect(
      screen.getByText('This bank is not active, so it cannot start a customer verification.'),
    ).toBeInTheDocument();
  });

  it('tells the administrator what the link is for', () => {
    renderPage();

    // THE NOTE IS THE POINT OF THE PAGE. An administrator is about to hand a live link
    // to a customer, and without this sentence they have no way to know whether the
    // link is reusable.
    expect(
      screen.getByText('Send this link to the customer. It works for one customer.'),
    ).toBeInTheDocument();
  });

  it('BREAK: the administrator is told when the bank has NO branch the customer can pick', async () => {
    // THE BRANCH WITH NO PLACE IS NOT COUNTED. The customer is asked which district and
    // which thana, so a branch in neither cannot be offered — and the administrator is
    // about to hand out a link that will run into exactly that.
    vi.spyOn(branchesApi, 'listBranches').mockResolvedValue([
      {
        code: 'BRANCH-001',
        name: 'ঢাকা প্রধান শাখা',
        nameEn: null,
        district: 'ঢাকা',
        districtCode: null,
        thana: null,
        thanaCode: null,
        address: null,
        status: 'ACTIVE',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ]);
    renderPage();

    await waitFor(() => {
      expect(
        screen.getByText(/Add at least one branch before starting customer sessions\./),
      ).toBeInTheDocument();
    });
  });

  it('BREAK: the warning is NOT shown when the bank HAS a branch the customer can pick', async () => {
    vi.spyOn(branchesApi, 'listBranches').mockResolvedValue([
      {
        code: 'BRANCH-001',
        name: 'ঢাকা প্রধান শাখা',
        nameEn: null,
        district: 'ঢাকা',
        districtCode: 'D01',
        thana: 'ধানমন্ডি',
        thanaCode: 'D01-0007',
        address: null,
        status: 'ACTIVE',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ]);
    renderPage();

    await waitFor(() => {
      expect(branchesApi.listBranches).toHaveBeenCalled();
    });

    expect(
      screen.queryByText(/Add at least one branch before starting customer sessions\./),
    ).toBeNull();
  });
});
