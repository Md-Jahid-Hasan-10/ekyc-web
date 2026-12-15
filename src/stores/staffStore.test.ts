import { describe, expect, it } from 'vitest';
import { useStaffStore } from './staffStore';

/**
 * The staff store's test.
 *
 * <p><strong>WHY THE BANK NAME IS THE SUBJECT OF THIS TEST.</strong> The store holds
 * every piece of the signed-in staff member's identity, and every one of them has to be
 * cleared when the session ends. The bank name is the newest of them, and it is the one
 * that would be most embarrassing to leave behind: a sign-out followed by a sign-in as
 * somebody else would show the FIRST bank's name above the SECOND bank's console.
 *
 * <p><strong>AND WHY THIS IS WORTH A TEST AT ALL.</strong> The store's state is reset by
 * spreading its initial value — so a slice added to the state but forgotten in the
 * initial value would survive a sign-out silently. Nothing else would notice.
 */
describe('the staff store', () => {
  it('holds the bank name when it is set', () => {
    useStaffStore.getState().setBankName('Demo Bank of Bangladesh');

    expect(useStaffStore.getState().bankName).toBe('Demo Bank of Bangladesh');
  });

  it('CLEARS the bank name on sign-out — it must not survive to the next user', () => {
    useStaffStore.getState().setBankName('Demo Bank of Bangladesh');
    useStaffStore.getState().signIn({
      email: 'admin@demobank.bd',
      roles: ['TENANT_ADMIN'],
    });

    useStaffStore.getState().signOut();

    expect(useStaffStore.getState().bankName).toBeNull();
  });

  it('clears the bank name on sign-out even when the sign-out follows a sign-in', () => {
    // THE SEQUENCE THAT MATTERS: a staff member signs out, and somebody else signs in.
    // The second sign-in must not find the first bank's name waiting for them.
    useStaffStore.getState().signIn({
      email: 'admin@demobank.bd',
      roles: ['TENANT_ADMIN'],
    });
    useStaffStore.getState().setBankName('Demo Bank of Bangladesh');

    useStaffStore.getState().signOut();

    expect(useStaffStore.getState().bankName).toBeNull();
    expect(useStaffStore.getState().email).toBeNull();
    expect(useStaffStore.getState().roles).toEqual([]);
  });

  it('starts with no bank name at all', () => {
    // The store's INITIAL value — the one the sign-out spreads back to. If the bank
    // name were missing from it, the slice would survive every sign-out.
    expect(useStaffStore.getState().bankName).toBeNull();
  });
});
