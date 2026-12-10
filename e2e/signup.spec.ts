import { expect, test } from '@playwright/test';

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

test('the sign-in page offers a way to the sign-up page', async ({ page }) => {
  await page.goto('/auth/login');

  // THE INVITED ADMINISTRATOR ARRIVES HERE FIRST. The browser starts everyone at the
  // sign-in page, and an invitee has never had a password — so without this link their
  // only route to the sign-up page is a URL somebody has to tell them.
  const link = page.getByRole('link', { name: 'ব্যাংকে আমন্ত্রিত? পাসওয়ার্ড নির্ধারণ করুন' });

  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', '/auth/password-set');

  await link.click();
  await expect(page.getByRole('heading', { name: 'পাসওয়ার্ড নির্ধারণ করুন' })).toBeVisible();
});

test('the sign-up page offers a way back to signing in', async ({ page }) => {
  await page.goto('/auth/password-set');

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
