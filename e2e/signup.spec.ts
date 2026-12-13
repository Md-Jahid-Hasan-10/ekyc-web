import { expect, test } from '@playwright/test';
import { switchToBangla } from './locale';

/**
 * The tenant administrator's sign-up, in a browser.
 *
 * <p><strong>WHY THIS SUITE EXISTS.</strong> The sign-up page — the one screen that makes
 * the platform usable by a new bank — was broken on BOTH sides at once, and neither defect
 * was visible to the suite that was supposed to catch it.
 *
 * <ul>
 *   <li><strong>THE WEB POSTED TO A ROUTE THAT DOES NOT EXIST.</strong> It called
 *       {@code /api/v1/auth/password-set}. The API's route is
 *       {@code /api/v1/auth/accept-invite}, and it expects {@code invitationToken} and
 *       {@code password} — not the page's own spelling of them. So every invitee got a
 *       401 and no tenant administrator could ever complete their sign-up.</li>
 *   <li><strong>THE API RETURNED NO SESSION.</strong> The acceptance returned nothing, so
 *       even a correct request left the invitee holding an account they could not enter:
 *       they had to go and type the password they had just chosen into the sign-in form.</li>
 * </ul>
 *
 * <p><strong>WHY A UNIT TEST WAS NOT ENOUGH.</strong> The page's unit tests all stubbed
 * {@code authApi.setPassword} — which is right for testing the PAGE, but it means none of
 * them could see the URL or the field names. The whole file stayed green with the broken
 * route in place: a stubbed function cannot see the thing that was broken.
 *
 * <p>So this suite intercepts the network and asserts on what the client ACTUALLY sends.
 * If the route or the body changes, this fails — which is the point of a contract test.
 *
 * <p><strong>WHY THE RESPONSE IS SCRIPTED.</strong> The acceptance is on the API-key
 * exempt list, so it needs no credential — but a browser test that created a real
 * invitation and consumed it would leave a used invitation and a real user behind in the
 * database, and the suite would not be repeatable. So the server's answer is scripted here
 * in the server's own vocabulary.
 */

/** The envelope the API wraps every answer in. */
function envelope(data: unknown): { data: unknown; error: null; requestId: string } {
  return { data, error: null, requestId: 'e2e-request-id' };
}

test('a tenant admin signs up and lands in their console', async ({ page }) => {
  // What the client actually sent. Captured, not asserted inline, because the
  // assertion is the point.
  let sentPath = '';
  let sentBody: { invitationToken?: string; password?: string } | null = null;

  await page.route('**/api/v1/auth/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path === '/api/v1/auth/accept-invite' && request.method() === 'POST') {
      sentPath = path;
      sentBody = JSON.parse(request.postData() ?? '{}');

      // THE SERVER'S ANSWER. A session, so the invitee lands in their console rather
      // than being bounced to the sign-in page to type the password a second time.
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            accessToken: 'staff-access-token-e2e',
            refreshToken: 'staff-refresh-token-e2e',
            roles: ['TENANT_ADMIN'],
            email: 'new.admin@demobank.bd',
            mustChangePassword: false,
          }),
        ),
      });
      return;
    }

    // Anything else under /api/v1/auth/ is a route the client called that the server
    // does not serve. Answer 404 rather than hanging the test — and let the assertion
    // below name the wrong route.
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({
        data: null,
        error: { code: 'NOT_FOUND', message: 'no such endpoint' },
        requestId: 'e2e-request-id',
      }),
    });
  });

  // The tenant console's own data endpoints. The shell draws the staff table from
  // these, and without them the console renders an empty frame.
  await page.route('**/dashboard/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;

    if (path === '/dashboard/v1/client/staff') {
      // THE STAFF LIST IS A BARE ARRAY. It is not a paged envelope — the client types
      // it as `StaffMember[]` and renders it directly, so a paged object here renders
      // an empty table and the landing assertion below times out.
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope([
            {
              id: 'user-e2e-1',
              email: 'new.admin@demobank.bd',
              status: 'ACTIVE',
              mustChangePassword: false,
              createdAt: '2026-12-10T00:00:00Z',
              lastLoginAt: null,
              roles: ['TENANT_ADMIN'],
            },
          ]),
        ),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(envelope([])),
    });
  });

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/auth/password-set');
  await switchToBangla(page);

  // The invitation code is labelled as a CODE on screen, but the field the API
  // expects is the TOKEN — the request body's spelling is what matters.
  await page.getByLabel('আমন্ত্রণ কোড').fill('the-invitation-code');
  await page.getByLabel('নতুন পাসওয়ার্ড', { exact: true }).fill('a-long-enough-password');
  await page.getByLabel('নতুন পাসওয়ার্ড নিশ্চিত করুন', { exact: true }).fill(
    'a-long-enough-password',
  );
  await page.getByRole('button', { name: 'পাসওয়ার্ড সেট করুন' }).click();

  // THE ROUTE. `/api/v1/auth/password-set` does not exist on the API.
  await expect.poll(() => sentPath).toBe('/api/v1/auth/accept-invite');

  // AND THE BODY'S FIELD NAMES. The API's request record is `invitationToken` and
  // `password` — the page's own spelling of them was silently ignored.
  expect(sentBody).toEqual({
    invitationToken: 'the-invitation-code',
    password: 'a-long-enough-password',
  });

  // THE LANDING. A TENANT_ADMIN opens the tenant console, and the console's own
  // staff table shows the user who just signed up.
  await expect(page.getByText('new.admin@demobank.bd').first()).toBeVisible({
    timeout: 15_000,
  });
});

/**
 * THE BANK ADMINISTRATOR'S SIGN-UP — NO CODE AT ALL.
 *
 * <p><strong>WHY THIS IS A SEPARATE BROWSER TEST.</strong> The unit tests for the page
 * all stub {@code authApi.tenantSignUp}, so none of them can see the URL or the body —
 * and the URL is the thing that has broken before, on this very page. So this test
 * intercepts the network and asserts on what the client ACTUALLY sends.
 *
 * <p><strong>AND THE ASSERTION IS ON THE ABSENCE OF THE CODE.</strong> The body must
 * carry an address and a password and NOTHING ELSE. An {@code invitationToken} in there
 * would mean the administrator is being asked for a secret they were never given — which
 * is the defect this page exists to remove.
 */
test('a bank administrator signs up with an address and a password — no code', async ({
  page,
}) => {
  let sentPath = '';
  let sentBody: Record<string, unknown> | null = null;

  await page.route('**/api/v1/auth/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path === '/api/v1/auth/tenant-signup' && request.method() === 'POST') {
      sentPath = path;
      sentBody = JSON.parse(request.postData() ?? '{}');

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            accessToken: 'staff-access-token-e2e',
            refreshToken: 'staff-refresh-token-e2e',
            roles: ['TENANT_ADMIN'],
            email: 'bank.admin@demobank.bd',
            mustChangePassword: false,
          }),
        ),
      });
      return;
    }

    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({
        data: null,
        error: { code: 'NOT_FOUND', message: 'no such endpoint' },
        requestId: 'e2e-request-id',
      }),
    });
  });

  await page.route('**/dashboard/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;

    if (path === '/dashboard/v1/client/staff') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope([
            {
              id: 'user-e2e-2',
              email: 'bank.admin@demobank.bd',
              status: 'ACTIVE',
              mustChangePassword: false,
              createdAt: '2026-12-11T00:00:00Z',
              lastLoginAt: null,
              roles: ['TENANT_ADMIN'],
            },
          ]),
        ),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(envelope([])),
    });
  });

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/auth/tenant-signup');
  await switchToBangla(page);

  // THERE IS NO CODE FIELD TO FILL. That is the point of the page, and the absence is
  // asserted rather than assumed.
  await expect(page.getByLabel('আমন্ত্রণ কোড')).toHaveCount(0);

  await page.getByLabel('ইমেইল ঠিকানা').fill('bank.admin@demobank.bd');
  await page.getByLabel('নতুন পাসওয়ার্ড', { exact: true }).fill('a-long-enough-password');
  await page.getByLabel('নতুন পাসওয়ার্ড নিশ্চিত করুন', { exact: true }).fill(
    'a-long-enough-password',
  );
  await page.getByRole('button', { name: 'আমার অ্যাকাউন্ট তৈরি করুন' }).click();

  await expect.poll(() => sentPath).toBe('/api/v1/auth/tenant-signup');

  // THE BODY. An address and a password, and NOTHING ELSE — no invitation token, and
  // no clientId, because the server resolves the bank from the address.
  expect(sentBody).toEqual({
    email: 'bank.admin@demobank.bd',
    password: 'a-long-enough-password',
  });

  // THE LANDING. A TENANT_ADMIN opens the tenant console, and the console's own
  // staff table shows the administrator who just signed up.
  await expect(page.getByText('bank.admin@demobank.bd').first()).toBeVisible({
    timeout: 15_000,
  });
});

test('the sign-in page offers a way to the sign-up page', async ({ page }) => {
  await page.goto('/auth/login');
  await switchToBangla(page);

  // THE BANK ADMINISTRATOR ARRIVES HERE FIRST. The browser starts everyone at the
  // sign-in page, and an administrator has never had a password — so without this link
  // their only route to the sign-up page is a URL somebody has to tell them.
  //
  // AND IT POINTS AT THE ADMINISTRATOR'S PAGE, NOT THE INVITATION'S. The
  // administrator's proof is their ADDRESS — the platform registered it when the bank
  // was created — so their page asks for an address and a password and no code. The
  // invitation page is for a maker or a checker who was sent a token.
  const link = page.getByRole('link', {
    name: 'নতুন ব্যাংকের প্রশাসক? পাসওয়ার্ড নির্ধারণ করুন',
  });

  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/auth/tenant-signup');

  await link.click();
  await expect(
    page.getByRole('heading', { name: 'আপনার ব্যাংকের প্রশাসকের অ্যাকাউন্ট তৈরি করুন' }),
  ).toBeVisible();
});

test('the sign-up page offers a way to the invitation page, for somebody with a code', async ({
  page,
}) => {
  await page.goto('/auth/tenant-signup');
  await switchToBangla(page);

  // A MAKER OR A CHECKER who was invited with a code has no registered address, so the
  // administrator's page refuses them — and the other door has to be visible from here.
  const link = page.getByRole('link', {
    name: 'কোড দিয়ে আমন্ত্রিত? এখানে পাসওয়ার্ড নির্ধারণ করুন',
  });

  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/auth/password-set');

  await link.click();
  await expect(page.getByRole('heading', { name: 'পাসওয়ার্ড নির্ধারণ করুন' })).toBeVisible();
});

test('the sign-up page offers a way back to signing in', async ({ page }) => {
  await page.goto('/auth/password-set');
  await switchToBangla(page);

  // SOMEBODY WHO ALREADY HAS A PASSWORD can land here by mistake — a stale link, a
  // bookmark, a colleague's invitation email. Without a way out they are stuck.
  const link = page.getByRole('link', { name: 'পাসওয়ার্ড আছে? লগ ইন করুন' });

  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/auth/login');

  await link.click();
  await expect(page.getByRole('heading', { name: 'লগ ইন করুন' })).toBeVisible();
});

test('a refused invitation shows the Bangla message, not the raw server text', async ({
  page,
}) => {
  await page.route('**/api/v1/auth/**', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({
        data: null,
        // THE CODE THE SERVER ACTUALLY SENDS. It used to send
        // `auth.invalid_invitation`, which the server has never sent — so the
        // branch that handled it was dead and the raw English message was shown
        // on a Bangla page.
        error: {
          code: 'auth.invalid_credentials',
          message: 'Invalid invitation token',
          details: {},
        },
        requestId: 'e2e-request-id',
      }),
    });
  });

  await page.goto('/auth/password-set');
  await switchToBangla(page);

  await page.getByLabel('আমন্ত্রণ কোড').fill('a-stale-code');
  await page.getByLabel('নতুন পাসওয়ার্ড', { exact: true }).fill('a-long-enough-password');
  await page.getByLabel('নতুন পাসওয়ার্ড নিশ্চিত করুন', { exact: true }).fill(
    'a-long-enough-password',
  );
  await page.getByRole('button', { name: 'পাসওয়ার্ড সেট করুন' }).click();

  await expect(
    page.getByText('আমন্ত্রণ কোডটি সঠিক নয় বা মেয়াদ শেষ। নতুন আমন্ত্রণ ইমেইল চাইুন।'),
  ).toBeVisible();
});
