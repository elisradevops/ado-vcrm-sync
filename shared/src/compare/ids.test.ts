// N-9 (owner, 2026-12-06): the Customer ID is the key, taken exactly as
// written and compared string by string. Only a blank cell means "no ID".
import { describe, expect, it } from 'vitest';
import { customerIdKey } from './ids';

describe('customerIdKey', () => {
  it('is the ID exactly as written', () => {
    expect(customerIdKey('SYS-3.10')).toBe('SYS-3.10');
    expect(customerIdKey('3-1.2.4.')).toBe('3-1.2.4.');
  });
  it('case, spaces, invisible marks and a trailing dot all count', () => {
    expect(customerIdKey('sys-3.10')).not.toBe(customerIdKey('SYS-3.10'));
    expect(customerIdKey('SYS-3.10 ')).not.toBe(customerIdKey('SYS-3.10'));
    expect(customerIdKey('‏SYS-1')).not.toBe(customerIdKey('SYS-1'));
    expect(customerIdKey('3-1.2.4.')).not.toBe(customerIdKey('3-1.2.4'));
    expect(customerIdKey('SYS-3.10')).not.toBe(customerIdKey('SYS-3.1'));
    expect(customerIdKey('007')).not.toBe(customerIdKey('7'));
  });
  it('a blank cell is no ID at all', () => {
    expect(customerIdKey('')).toBeNull();
    expect(customerIdKey('   ')).toBeNull();
    expect(customerIdKey(null)).toBeNull();
    expect(customerIdKey(undefined)).toBeNull();
  });
});
