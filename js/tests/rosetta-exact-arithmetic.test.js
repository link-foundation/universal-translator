import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect } from 'test-anywhere';
import { itNative as test } from './translation-only.js';
import { exampleRows } from './integer-rows.js';

function pythonExample(example) {
  const path = fileURLToPath(
    new URL(`../../examples/rosetta/${example}.py`, import.meta.url)
  );
  const result = spawnSync('python3', [path], {
    encoding: 'utf8',
    timeout: 5000,
  });
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  return result.stdout.replaceAll('\r\n', '\n');
}

for (const [id, example] of [
  [959, 'exponentiation'],
  [10218, 'integerness'],
  [7687, 'trit'],
]) {
  test(`checks ${example} with native Python types`, () => {
    expect(pythonExample(example)).toBe([...exampleRows(id), ''].join('\n'));
  });
}

test('labels the default and explicit exponentiation groupings', () => {
  const [implicit, left, right] = exampleRows(10021);
  expect(pythonExample('exponentiation-order')).toBe(
    `5**3**2 = ${implicit}\n(5**3)**2 = ${left}\n5**(3**2) = ${right}\n`
  );
});

test('recovers all six rational approximations from their Engel digits', () => {
  const lines = pythonExample('engel').trim().split('\n');
  expect(lines.length).toBe(12);
  const digits = [];
  for (const [i, count] of [18, 27, 17, 231, 150, 185].entries()) {
    const [decimal, ratio] = lines[i * 2].split(' = ');
    const [num, den] = ratio.split('/').map(BigInt);
    const [whole, fraction] = decimal.split('.');
    expect(BigInt(whole + fraction) * den).toBe(
      num * 10n ** BigInt(fraction.length)
    );
    const [size, prefix] = lines[i * 2 + 1].split(' digits ');
    expect(Number(size)).toBe(count);
    const terms = JSON.parse(prefix);
    expect(terms.length).toBe(Math.min(count, 30));
    if (i < 3) {
      digits.push(...terms, 0);
    }
  }
  expect(digits).toEqual(exampleRows(14393));
});

test('reconstructs the Egyptian examples and all four greedy records', () => {
  const lines = pythonExample('egyptian').trim().split('\n');
  expect(lines.map((line) => line.split(' ')[0])).toEqual([
    '43/48',
    '5/121',
    '2014/59',
    '44/53',
    '8/97',
    '641/796',
    '36/457',
  ]);
  const encoded = [];
  for (const [index, line] of lines.entries()) {
    const [ratio, expansion] = line.split(' = ');
    let [n, d] = ratio.split('/').map(BigInt);
    const parts = expansion.split(' + ');
    const whole = n / d;
    if (whole) {
      expect(parts.shift()).toBe(`[${whole}]`);
    }
    n %= d;
    expect(parts.length).toBe([3, 5, 4, 8, 8, 13, 12][index]);
    if (index < 3) {
      encoded.push(Number(whole));
    }
    for (const term of parts) {
      const q = BigInt(term.slice(2));
      expect(term).toBe(`1/${q}`);
      expect(q).toBe((d - 1n) / n + 1n);
      n = n * q - d;
      d *= q;
      if (index < 3) {
        let rest = q;
        for (let i = 0; i < 7; i++) {
          encoded.push(Number(rest % 10000n));
          rest /= 10000n;
        }
        expect(rest).toBe(0n);
      }
    }
    expect(n).toBe(0n);
    if (index < 3) {
      encoded.push(0, 0, 0, 0, 0, 0, 0);
    }
  }
  expect(encoded).toEqual(exampleRows(10075));
});

test('checks both Goodstein offsets and the full diagonal through 16', () => {
  const lines = pythonExample('goodstein').trim().split('\n');
  expect(lines.length).toBe(50);
  const rows = exampleRows(20290);
  for (let n = 0; n < 8; n++) {
    const row = rows.slice(10 * n, 10 * (n + 1));
    expect(lines[n]).toBe(row.join(' '));
    expect(lines[25 + n]).toBe([0, ...row.slice(0, 9)].join(' '));
    expect(Number(lines[8 + n])).toBe(row[n]);
    expect(Number(lines[33 + n])).toBe(n === 0 ? 0 : row[n - 1]);
  }
  for (let n = 8; n <= 10; n++) {
    const index = 80 + 2 * (n - 8);
    expect(Number(lines[8 + n])).toBe(1000000 * rows[index] + rows[index + 1]);
  }
  // At the first bump 16 becomes 3^27 - 1. At later bases each
  // of its 27 exponents has three ternary digits. Only the bottom
  // three coefficients need a borrow when decrementing through step 16.
  let low = 26n;
  for (let base = 4n; base <= 18n; base++) {
    const old = base - 1n;
    low =
      (low / old / old) * base * base +
      ((low / old) % old) * base +
      (low % old) -
      1n;
    if (base >= 17n) {
      let value = low;
      for (let i = 3n; i < 27n; i++) {
        value +=
          2n *
          base ** ((i / 9n) * base * base + ((i / 3n) % 3n) * base + (i % 3n));
      }
      expect(lines[base === 18n ? 24 : 49]).toBe(String(value));
    }
  }
  expect(lines.slice(19, 24)).toEqual([
    '2120126221988686',
    '155568095557812625',
    '6568408355712901455',
    '295147905179358418247',
    '14063084452070776884879',
  ]);
});
