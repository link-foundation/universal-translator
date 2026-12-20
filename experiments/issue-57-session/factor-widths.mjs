// Independent check for page 14351. Divide by the smallest known factor
// repeatedly and use string lengths for both the prime and its exponent.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const factors = new Uint32Array(1000000);
for (let prime = 2; prime < factors.length; prime++) {
  if (factors[prime]) {
    continue;
  }
  for (let j = prime; j < factors.length; j += prime) {
    factors[j] ||= prime;
  }
}

function reference(limit, radix) {
  const size = (n) => n.toString(radix).length;
  const counts = [0, 0, 0];
  const rows = [[], [], []];
  for (let n = 1; n < limit; n++) {
    let value = n;
    let width = Number(n === 1);
    while (value > 1) {
      const prime = factors[value];
      let copies = 0;
      do {
        value /= prime;
        copies++;
      } while (factors[value] === prime);
      width += size(prime) + (copies === 1 ? 0 : size(copies));
    }
    const category = 1 + Math.sign(size(n) - width);
    const count = ++counts[category];
    if (count <= 50 || count === 10000) {
      rows[category].push(n);
    }
  }
  return rows.map((row, i) => [...row, counts[i]].join(' ')).join('\n');
}

const values = [
  reference(33, 2),
  reference(1000000, 10),
  reference(1000000, 11),
];
if (process.argv.includes('--print')) {
  console.log(JSON.stringify(values));
} else {
  const data = await readFile(
    new URL('../../examples/rosetta/14351.json', import.meta.url),
    'utf8'
  );
  assert.equal(JSON.parse(data).runs[0].stdout, [...values, ''].join('\n'));
  console.log('Verified each category in bases 2, 10 and 11');
}
