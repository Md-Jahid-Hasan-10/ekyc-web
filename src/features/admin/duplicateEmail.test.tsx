import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@/i18n';
import { PlatformTenantsPage } from './PlatformTenantsPage';
import { TenantStaffPage } from './TenantStaffPage';
import * as adminApi from './adminApi';
import * as branchesApi from './branchesApi';
import { ApiError } from '@/api/client';

/**
 * The duplicate-address refusal, shown next to the field.
 *
 * <p><strong>WHY THIS IS A COMPONENT TEST AND NOT AN API TEST.</strong> The API's half of
 * the rule is proven in the API's own integration test — the refusal is a 409 with the
 * code {@code auth.duplicate_email}, and the API's test asserts exactly that. What this
 * test proves is the half only the browser can prove: that the refusal lands NEXT TO THE
 * EMAIL FIELD, and that it does not leak who holds the address.
 *
 * <p><strong>AND THAT IT SAYS NOTHING ABOUT THE OWNER.</strong> The refusal deliberately
 * does not name the owning bank or role, and the console must not add that detail back.
 */
afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * Builds the refusal the API sends.
 */
function duplicateEmailError(): ApiError {
  return new ApiError(
    'auth.duplicate_email',
    'This email is already in use. Use a different email.',
    { field: 'email' },
    'req-1',
    409,
  );
}

/**
 * Renders the platform console's bank directory.
 */
function renderTenantsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/platform']}>
        <I18nProvider initialLocale="bn">
          <PlatformTenantsPage />
        </I18nProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/**
 * Renders the tenant console's staff list.
 */
function renderStaffPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/tenant/staff']}>
        <I18nProvider initialLocale="bn">
          <TenantStaffPage />
        </I18nProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('the duplicate staff address refusal', () => {
  it('is shown next to the first administrator’s email when a bank is onboarded', async () => {
    const user = userEvent.setup();
    vi.spyOn(adminApi, 'listTenants').mockResolvedValue([]);
    vi.spyOn(adminApi, 'createTenant').mockRejectedValue(duplicateEmailError());
    renderTenantsPage();

    await user.click(screen.getByRole('button', { name: 'নতুন ব্যাংক যুক্ত করুন' }));
    await user.type(screen.getByLabelText('ব্যাংকের নাম'), 'ডেমো ব্যাংক');
    await user.type(screen.getByLabelText('প্রথম প্রশাসকের ইমেইল'), 'taken@bank.test');
    await user.click(screen.getByRole('button', { name: 'নতুন ব্যাংক যুক্ত করুন' }));

    await waitFor(() => {
      expect(
        screen.getByText('এই ইমেইলটি ইতিমধ্যে ব্যবহার করা হচ্ছে। অন্য একটি ইমেইল ব্যবহার করুন।'),
      ).toBeInTheDocument();
    });

    // THE MESSAGE IS NEXT TO THE FIELD — the element that carries it is the one the
    // input points at through aria-describedby.
    const input = screen.getByLabelText('প্রথম প্রশাসকের ইমেইল');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'tenant-admin-error');
  });

  it('is shown next to the email when a staff member is invited', async () => {
    const user = userEvent.setup();
    vi.spyOn(adminApi, 'listOwnStaff').mockResolvedValue([]);
    vi.spyOn(branchesApi, 'listBranches').mockResolvedValue([
      {
        code: 'BR-001',
        name: 'প্রধান শাখা',
        nameEn: 'Principal',
        district: null,
        districtCode: null,
        thana: null,
        thanaCode: null,
        address: null,
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    vi.spyOn(adminApi, 'inviteStaff').mockRejectedValue(duplicateEmailError());
    renderStaffPage();

    await user.click(screen.getByRole('button', { name: 'কর্মকর্তা আমন্ত্রণ করুন' }));
    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'taken@bank.test');
    // THE BRANCH IS CHOSEN, because the browser's own validation would otherwise stop
    // the form before it ever reaches the API — and the test would then be measuring
    // the browser, not the console.
    await user.selectOptions(screen.getByLabelText('শাখা'), 'BR-001');
    await user.click(screen.getByRole('button', { name: 'কর্মকর্তা আমন্ত্রণ করুন' }));

    await waitFor(() => {
      expect(
        screen.getByText('এই ইমেইলটি ইতিমধ্যে ব্যবহার করা হচ্ছে। অন্য একটি ইমেইল ব্যবহার করুন।'),
      ).toBeInTheDocument();
    });

    const input = screen.getByLabelText('ইমেইল ঠিকানা');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'staff-email-error');
  });

  it('names neither the owning bank nor the role', async () => {
    const user = userEvent.setup();
    vi.spyOn(adminApi, 'listOwnStaff').mockResolvedValue([]);
    vi.spyOn(branchesApi, 'listBranches').mockResolvedValue([
      {
        code: 'BR-001',
        name: 'প্রধান শাখা',
        nameEn: 'Principal',
        district: null,
        districtCode: null,
        thana: null,
        thanaCode: null,
        address: null,
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    vi.spyOn(adminApi, 'inviteStaff').mockRejectedValue(duplicateEmailError());
    renderStaffPage();

    await user.click(screen.getByRole('button', { name: 'কর্মকর্তা আমন্ত্রণ করুন' }));
    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'taken@bank.test');
    // THE BRANCH IS CHOSEN, because the browser's own validation would otherwise stop
    // the form before it ever reaches the API — and the test would then be measuring
    // the browser, not the console.
    await user.selectOptions(screen.getByLabelText('শাখা'), 'BR-001');
    await user.click(screen.getByRole('button', { name: 'কর্মকর্তা আমন্ত্রণ করুন' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    // THE MESSAGE IS THE THING THAT IS READ — not the whole page, because the role
    // DROPDOWN legitimately lists MAKER, CHECKER and TENANT_ADMIN as the roles this
    // bank may hire. Those are the CONSOLE'S OWN options, not a disclosure.
    //
    // The refusal must say what to do and NOTHING about who holds the address: no
    // bank, no role, no tenant.
    const message = screen.getByRole('alert').textContent ?? '';
    expect(message).toBe(
      'এই ইমেইলটি ইতিমধ্যে ব্যবহার করা হচ্ছে। অন্য একটি ইমেইল ব্যবহার করুন।',
    );
    expect(message).not.toMatch(/TENANT_ADMIN|MAKER|CHECKER|PLATFORM_ADMIN/);
    expect(message).not.toMatch(/ব্যাংক|bank/i);
  });

  it('clears as soon as the admin types a different address', async () => {
    const user = userEvent.setup();
    vi.spyOn(adminApi, 'listOwnStaff').mockResolvedValue([]);
    vi.spyOn(branchesApi, 'listBranches').mockResolvedValue([
      {
        code: 'BR-001',
        name: 'প্রধান শাখা',
        nameEn: 'Principal',
        district: null,
        districtCode: null,
        thana: null,
        thanaCode: null,
        address: null,
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    vi.spyOn(adminApi, 'inviteStaff').mockRejectedValue(duplicateEmailError());
    renderStaffPage();

    await user.click(screen.getByRole('button', { name: 'কর্মকর্তা আমন্ত্রণ করুন' }));
    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'taken@bank.test');
    // THE BRANCH IS CHOSEN, because the browser's own validation would otherwise stop
    // the form before it ever reaches the API — and the test would then be measuring
    // the browser, not the console.
    await user.selectOptions(screen.getByLabelText('শাখা'), 'BR-001');
    await user.click(screen.getByRole('button', { name: 'কর্মকর্তা আমন্ত্রণ করুন' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'x');

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  it('does not show the address refusal when the failure is something else', async () => {
    const user = userEvent.setup();
    vi.spyOn(adminApi, 'listOwnStaff').mockResolvedValue([]);
    vi.spyOn(branchesApi, 'listBranches').mockResolvedValue([
      {
        code: 'BR-001',
        name: 'প্রধান শাখা',
        nameEn: 'Principal',
        district: null,
        districtCode: null,
        thana: null,
        thanaCode: null,
        address: null,
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    vi.spyOn(adminApi, 'inviteStaff').mockRejectedValue(
      new ApiError('client.last_tenant_admin', 'the last admin', {}, 'req-1', 422),
    );
    renderStaffPage();

    await user.click(screen.getByRole('button', { name: 'কর্মকর্তা আমন্ত্রণ করুন' }));
    await user.type(screen.getByLabelText('ইমেইল ঠিকানা'), 'someone@bank.test');
    // THE BRANCH IS CHOSEN, because the browser's own validation would otherwise stop
    // the form before it ever reaches the API — and the test would then be measuring
    // the browser, not the console.
    await user.selectOptions(screen.getByLabelText('শাখা'), 'BR-001');
    await user.click(screen.getByRole('button', { name: 'কর্মকর্তা আমন্ত্রণ করুন' }));

    await waitFor(() => {
      expect(screen.getByText('the last admin')).toBeInTheDocument();
    });

    // THE FIELD IS NOT MARKED AS HAVING A DUPLICATE ADDRESS.
    expect(screen.getByLabelText('ইমেইল ঠিকানা')).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});
