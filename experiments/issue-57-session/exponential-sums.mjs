import assert from 'node:assert/strict';
import { exponentialSums } from '../../examples/rosetta/priority/exponential-sums.mjs';

function reference(limit, maximum, minimum) {
  const rows = [];
  for (let base = 2; base <= limit; base++) {
    const matches = [];
    for (let exponent = 2; exponent <= maximum; exponent++) {
      const decimal = String(BigInt(base) ** BigInt(exponent));
      let sum = 0;
      for (const digit of decimal) {
        sum += Number(digit);
        if (sum > base) {
          break;
        }
      }
      if (sum === base) {
        matches.push(exponent);
      }
    }
    if (matches.length >= minimum) {
      rows.push([base, ...matches].join(' '));
    }
  }
  return rows.join('\n');
}

for (const [i, args] of exponentialSums.inputs.entries()) {
  const [limit, maximum, minimum] = args;
  const expected = exponentialSums.expected[i];
  assert.equal(reference(...args), expected);
  // Probe a wider range independently of the four bounded implementations.
  const extended = 3 * maximum;
  assert.equal(reference(limit, extended, minimum), expected);
  console.log({
    limit,
    minimum,
    maximum,
    extended,
    rows: expected ? expected.split('\n').length : 0,
  });
}
