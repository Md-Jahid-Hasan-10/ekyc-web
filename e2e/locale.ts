import type { Page } from '@playwright/test';

/**
 * The e2e locale helper.
 *
 * <p><strong>WHY THE LOCALE IS SWITCHED EXPLICITLY AND NOT ASSUMED.</strong> The app opens
 * in English, and the specs that assert Bangla copy — the customer's flow, the sign-up
 * journey, the OTP step — are proving that the BANGLA catalogue works. If they relied on
 * the app's default they would be proving the default instead, and the day the default
 * moved (it did, on 13 Dec 2026) every one of them would have failed at once, telling
 * the reader that a copy regression had happened when nothing had regressed.
 *
 * <p><strong>AND WHY THE SWITCH IS DONE THROUGH THE REAL CONTROL.</strong> The switcher is
 * a {@code <select>} in the shell's header, and choosing an option in it is the only way
 * a user reaches the Bangla catalogue. A helper that set the locale through some other
 * door would prove a path no user has.
 *
 * <p>So a spec that wants Bangla switches to it the way a customer does: open the
 * page, pick বাংলা from the switcher, and then assert.
 */

/**
 * Switches the app into Bangla through the language switcher.
 *
 * <p><strong>WHY IT WAITS FOR THE CONTROL FIRST.</strong> The switcher lives in the shell's
 * sticky header, which renders with the page. Selecting an option on a control that has
 * not mounted yet throws, and the throw reads as a failed assertion rather than as a race.
 *
 * @param page the page to switch
 */
export async function switchToBangla(page: Page): Promise<void> {
  const switcher = page.getByLabel('ভাষা / Language');
  await switcher.waitFor({ state: 'visible', timeout: 15_000 });
  await switcher.selectOption('bn');
  // The catalogue swaps under the whole tree, so the first assertion must not run
  // against the half-rendered English tree.
  await page.waitForTimeout(300);
}
