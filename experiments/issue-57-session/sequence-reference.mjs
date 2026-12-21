// Reference values independent of the four executable sources.
// Bound the set of retained intervals to 500,500 and the sieves to 1 MB.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function check(pageid, answer) {
  const file = new URL(
    `../../examples/rosetta/${pageid}.json`,
    import.meta.url
  );
  const { runs } = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(runs[0].stdout.trimEnd().split('\n').at(-1), answer);
  console.log(pageid, answer);
}

function measurement(count) {
  const sums = new Set();
  const lengths = [];
  let end = 0;
  const ticks = [end];
  for (let gap = 1; lengths.length < count; gap++) {
    if (!sums.has(gap)) {
      lengths.push(gap);
      end += gap;
      for (const tick of ticks) {
        sums.add(end - tick);
      }
      ticks.push(end);
    }
  }
  return lengths;
}
const rulers = measurement(1000);
check(21050, [rulers.slice(0, 100).join(' '), rulers[999]].join(' / '));

function achilles(limit) {
  // All powerful numbers have the form a² b³. Strike every perfect power.
  const possible = new Set();
  for (let b = 1; b ** 3 < limit; b++) {
    for (let a = 1; a ** 2 * b ** 3 < limit; a++) {
      possible.add(a ** 2 * b ** 3);
    }
  }
  possible.delete(1);
  for (let base = 2; base * base < limit; base++) {
    for (let x = base * base; x < limit; x *= base) {
      possible.delete(x);
    }
  }
  const phi = Uint32Array.from({ length: limit }, (_, i) => i);
  for (let p = 2; p < limit; p++) {
    if (phi[p] === p) {
      for (let i = p; i < limit; i += p) {
        phi[i] -= phi[i] / p;
      }
    }
  }
  const ordered = [...possible].sort((a, b) => a - b);
  const strong = ordered.filter((x) => possible.has(phi[x]));
  assert(strong.length >= 20);
  check(
    14184,
    [
      ordered.slice(0, 50).join(' '),
      strong.slice(0, 20).join(' '),
      [2, 3, 4, 5]
        .map((n) => ordered.filter((x) => String(x).length === n).length)
        .join(' '),
    ].join(' / ')
  );
}
achilles(100000);

function happyPrimes(limit) {
  const composite = new Uint8Array(limit);
  composite[1] = 1;
  for (let p = 2; p * p < limit; p++) {
    if (!composite[p]) {
      for (let i = p * p; i < limit; i += p) {
        composite[i] = 1;
      }
    }
  }
  const happy = [false, true];
  const primes = [];
  const records = [];
  let count = 0;
  let denominator = 2;
  for (let n = 1; n < limit && denominator <= 12; n++) {
    const seen = new Set();
    let x = n;
    while (happy[x] === undefined && !seen.has(x)) {
      seen.add(x);
      x = [...String(x)].reduce((s, c) => s + Number(c) ** 2, 0);
    }
    for (const item of seen) {
      happy[item] = Boolean(happy[x]);
    }
    if (!happy[n]) {
      continue;
    }
    count++;
    if (!composite[n]) {
      primes.push(n);
    }
    if (n >= 7 && denominator * primes.length <= count) {
      records.push([denominator, count, n]);
      denominator++;
    }
  }
  check(
    21351,
    [primes.slice(0, 50).join(' '), records.flat().join(' ')].join(' / ')
  );
  assert.equal(denominator, 13);
}
happyPrimes(1000000);
