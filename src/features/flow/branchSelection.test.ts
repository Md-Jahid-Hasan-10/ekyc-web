import { describe, expect, it } from 'vitest';
import {
  normaliseMode,
  readBranchMode,
  readBranches,
  readFixedBranch,
  readShortlist,
  selectableBranches,
  searchBranches,
} from './branchSelection';

/**
 * The branch-selection model's test.
 *
 * <p><strong>WHY BOTH SPELLINGS OF THE MODE ARE TESTED.</strong> The shared contracts
 * and MASTER.md name the modes {@code BANK_FIXED}, {@code CUSTOMER_SELECT} and
 * {@code CUSTOMER_SELECT_WITHIN_SHORTLIST}. The API's own {@code client_settings}
 * column carries a CHECK constraint of {@code CUSTOMER_SELECT | AUTO_ASSIGN | FIXED} —
 * a different value set for the same setting. The client accepts both, because the
 * two sides disagree and it is the client that would be blamed for the mismatch.
 *
 * <p><strong>AND WHY AN UNRECOGNISED MODE IS NOT GUESSED AT.</strong> It falls back to
 * {@code BANK_FIXED}: the mode where the customer does not choose. A picker shown by
 * mistake collects an answer that is discarded, and the customer believes they chose
 * a branch. Read-only is visibly not a choice, so the mistake is visible rather than
 * silent.
 */

describe('normaliseMode', () => {
  it('keeps the canonical modes', () => {
    expect(normaliseMode('BANK_FIXED')).toBe('BANK_FIXED');
    expect(normaliseMode('CUSTOMER_SELECT')).toBe('CUSTOMER_SELECT');
    expect(normaliseMode('CUSTOMER_SELECT_WITHIN_SHORTLIST')).toBe(
      'CUSTOMER_SELECT_WITHIN_SHORTLIST',
    );
  });

  it('maps the API\'s spellings onto the canonical ones', () => {
    // FIXED is BANK_FIXED under a different name.
    expect(normaliseMode('FIXED')).toBe('BANK_FIXED');
    // AUTO_ASSIGN is BANK_FIXED in substance: the bank assigns the branch.
    expect(normaliseMode('AUTO_ASSIGN')).toBe('BANK_FIXED');
  });

  it('ignores case and surrounding whitespace', () => {
    expect(normaliseMode('  customer_select  ')).toBe('CUSTOMER_SELECT');
    expect(normaliseMode('fixed')).toBe('BANK_FIXED');
  });

  it('falls back to BANK_FIXED for a mode it does not recognise', () => {
    expect(normaliseMode('SOMETHING_ELSE')).toBe('BANK_FIXED');
    expect(normaliseMode('')).toBe('BANK_FIXED');
  });
});

describe('readBranchMode', () => {
  it('reads the mode from the config', () => {
    expect(readBranchMode({ mode: 'CUSTOMER_SELECT' })).toBe('CUSTOMER_SELECT');
  });

  it('reads the mode from the alternate key', () => {
    expect(readBranchMode({ branchSelectionMode: 'CUSTOMER_SELECT' })).toBe(
      'CUSTOMER_SELECT',
    );
  });

  it('falls back to BANK_FIXED when the config names no mode', () => {
    expect(readBranchMode(undefined)).toBe('BANK_FIXED');
    expect(readBranchMode({})).toBe('BANK_FIXED');
    expect(readBranchMode({ mode: 42 })).toBe('BANK_FIXED');
  });
});

describe('readBranches', () => {
  it('reads the branches the server sent', () => {
    const branches = readBranches({
      branches: [
        { id: 'b-1', name: 'ঢাকা বিভাগীয় কেন্দ্র', nameEn: 'Dhaka', district: 'ঢাকা' },
        { id: 'b-2', name: 'গ্রীল্যান্ড ব্রাঞ্চ' },
      ],
    });

    expect(branches).toHaveLength(2);
    expect(branches[0]?.nameEn).toBe('Dhaka');
    expect(branches[1]?.nameEn).toBeUndefined();
  });

  it('falls back to the id when the branch has no name', () => {
    const branches = readBranches({ branches: [{ id: 'b-1' }] });
    expect(branches[0]?.name).toBe('b-1');
  });

  it('drops a branch with no id', () => {
    // The id is what the customer submits. A branch with no id cannot be chosen.
    const branches = readBranches({
      branches: [{ name: 'নাম' }, null, 'nonsense', { id: 'b-1', name: 'ঠিক আছে' }],
    });

    expect(branches).toHaveLength(1);
    expect(branches[0]?.id).toBe('b-1');
  });

  it('reads no branches from a config with no branches', () => {
    expect(readBranches(undefined)).toEqual([]);
    expect(readBranches({})).toEqual([]);
    expect(readBranches({ branches: 'not an array' })).toEqual([]);
  });
});

describe('readShortlist', () => {
  it('reads a shortlist of ids', () => {
    expect(readShortlist({ shortlist: ['b-1', 'b-2'] })).toEqual(['b-1', 'b-2']);
  });

  it('reads a shortlist of objects with ids', () => {
    expect(readShortlist({ shortlist: [{ id: 'b-1' }, { id: 'b-2' }] })).toEqual([
      'b-1',
      'b-2',
    ]);
  });

  it('reads no shortlist when the config names none', () => {
    expect(readShortlist(undefined)).toBeNull();
    expect(readShortlist({})).toBeNull();
  });
});

describe('selectableBranches', () => {
  const branches = readBranches({
    branches: [
      { id: 'b-1', name: 'এক' },
      { id: 'b-2', name: 'দুই' },
      { id: 'b-3', name: 'তিন' },
    ],
  });

  it('offers every branch under CUSTOMER_SELECT', () => {
    expect(selectableBranches('CUSTOMER_SELECT', branches, null)).toHaveLength(3);
  });

  it('offers only the shortlisted branches under the shortlist mode', () => {
    const offered = selectableBranches(
      'CUSTOMER_SELECT_WITHIN_SHORTLIST',
      branches,
      ['b-1', 'b-3'],
    );

    expect(offered.map((branch) => branch.id)).toEqual(['b-1', 'b-3']);
  });

  it('offers nothing under the shortlist mode when there is no shortlist', () => {
    expect(
      selectableBranches('CUSTOMER_SELECT_WITHIN_SHORTLIST', branches, null),
    ).toEqual([]);
  });

  it('offers nothing under BANK_FIXED', () => {
    // The branch is the server's. There is nothing for the customer to choose.
    expect(selectableBranches('BANK_FIXED', branches, null)).toEqual([]);
  });
});

describe('readFixedBranch', () => {
  it('reads the branch the server assigned', () => {
    const branch = readFixedBranch({
      assignedBranch: { id: 'b-1', name: 'ঢাকা বিভাগীয় কেন্দ্র' },
    });

    expect(branch?.id).toBe('b-1');
    expect(branch?.name).toBe('ঢাকা বিভাগীয় কেন্দ্র');
  });

  it('reads the branch from the alternate key', () => {
    const branch = readFixedBranch({ branch: { id: 'b-1', name: 'ঢাকা' } });
    expect(branch?.id).toBe('b-1');
  });

  it('reads no branch when the config names none', () => {
    expect(readFixedBranch(undefined)).toBeNull();
    expect(readFixedBranch({})).toBeNull();
    expect(readFixedBranch({ assignedBranch: { name: 'নাম' } })).toBeNull();
  });
});

describe('searchBranches', () => {
  const branches = readBranches({
    branches: [
      { id: 'b-1', name: 'ঢাকা বিভাগীয় কেন্দ্র', nameEn: 'Dhaka', district: 'ঢাকা' },
      { id: 'b-2', name: 'গ্রীল্যান্ড ব্রাঞ্চ', nameEn: 'Gulshan', district: 'ঢাকা' },
      { id: 'b-3', name: 'চট্টগ্রাম বিভাগীয় কেন্দ্র', district: 'চট্টগ্রাম' },
    ],
  });

  it('groups the branches by district', () => {
    const groups = searchBranches(branches, '');

    expect(groups).toHaveLength(2);
    expect(groups[0]?.district).toBe('ঢাকা');
    expect(groups[0]?.branches).toHaveLength(2);
    expect(groups[1]?.district).toBe('চট্টগ্রাম');
  });

  it('matches the Bangla name', () => {
    // The customer reads Bangla, so the customer types Bangla. A search that only
    // matched the English name would find nothing for a customer who does not read
    // English — and the branch list is long.
    const groups = searchBranches(branches, 'গ্রীল্যান্ড');
    expect(groups[0]?.branches).toHaveLength(1);
    expect(groups[0]?.branches[0]?.id).toBe('b-2');
  });

  it('matches the English name', () => {
    const groups = searchBranches(branches, 'dhaka');
    expect(groups[0]?.branches).toHaveLength(1);
    expect(groups[0]?.branches[0]?.id).toBe('b-1');
  });

  it('matches the district', () => {
    const groups = searchBranches(branches, 'চট্টগ্রাম');
    expect(groups).toHaveLength(1);
    expect(groups[0]?.branches[0]?.id).toBe('b-3');
  });

  it('ignores case and surrounding whitespace', () => {
    expect(searchBranches(branches, '  DHAKA  ')[0]?.branches).toHaveLength(1);
  });

  it('matches nothing for a term that matches nothing', () => {
    expect(searchBranches(branches, 'কোথাও নেই')).toEqual([]);
  });
});
