import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { routines } from './helpers/rosetta-routines.js';

// Build the decimal expansion first. The number of letters controls the
// parity of the first digit. Keep every leading zero in the expansion.
function valid(code) {
  if (!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/u.test(code)) {
    return false;
  }
  const expanded = Array.from(code, (ch) => parseInt(ch, 36).toString()).join(
    ''
  );
  const sum = Array.from(expanded)
    .reverse()
    .reduce((total, digit, index) => {
      const value = Number(digit) * (1 + (index % 2));
      return total + Math.floor(value / 10) + (value % 10);
    }, 0);
  return sum % 10 === 0;
}

it('checks single substitutions and each possible count of letters in an ISIN', () => {
  const predicates = routines(10529, 'isin');
  if (!predicates.length) {
    return;
  }
  for (let letters = 0; letters <= 9; letters++) {
    const prefix = `AB${'Z'.repeat(letters)}${'0'.repeat(9 - letters)}`;
    let code = '';
    for (let i = 0; i < 10; i++) {
      const candidate = `${prefix}${i}`;
      if (valid(candidate)) {
        assert.equal(code, '');
        code = candidate;
      }
    }
    assert.equal(code.length, 12);
    for (let position = 0; position < 12; position++) {
      for (const token of '09AZa!🐝') {
        const candidate = `${code.slice(0, position)}${token}${code.slice(position + 1)}`;
        const expected = valid(candidate);
        for (const predicate of predicates) {
          assert.equal(predicate(candidate), expected, candidate);
        }
      }
    }
  }
});

it('rejects every single-digit change and adjacent unequal transposition of Verhoeff codes', () => {
  for (const checksum of routines(13823, 'verhoeff')) {
    for (const [digits, expected] of [
      ['236', 3],
      ['12345', 1],
      ['123456789012', 0],
    ]) {
      assert.equal(checksum(digits, 1, 0), expected);
      const code = digits + expected;
      assert.equal(checksum(code, 0, 0), 1);
      for (let i = 0; i < code.length; i++) {
        for (const replacement of '0123456789') {
          const changed = code.slice(0, i) + replacement + code.slice(i + 1);
          assert.equal(
            checksum(changed, 0, 0),
            Number(changed === code),
            changed
          );
        }
        if (i > 0) {
          const swapped =
            code.slice(0, i - 1) + code[i] + code[i - 1] + code.slice(i + 1);
          assert.equal(
            checksum(swapped, 0, 0),
            Number(swapped === code),
            swapped
          );
        }
      }
    }
    const long = '00123456789'.repeat(12);
    const digit = checksum(long, 1, 0);
    assert.equal(checksum(long + digit, 0, 0), 1);
    for (const invalid of ['', '236 ', '23x', '🐝3']) {
      assert.equal(checksum(invalid, 1, 0), -1);
      assert.equal(checksum(invalid, 0, 0), -1);
    }
  }
});
