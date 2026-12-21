// Independent full sieve for page 18762. Count distinct factors and
// disqualify multiples of prime squares. Include both upper neighbors.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const degrees = new Uint8Array(10000002);
for (let prime = 2; prime < degrees.length; prime++) {
  if (degrees[prime]) {
    continue;
  }
  for (let n = prime; n < degrees.length; n += prime) {
    degrees[n]++;
  }
  const square = prime * prime;
  for (let n = square; n < degrees.length; n += square) {
    degrees[n] += 10;
  }
}
const results = [];
for (const bound of [100000, 1000000, 10000000]) {
  const groups = [[], [], []];
  for (let prime = 3; prime < bound; prime += 2) {
    if (degrees[prime] !== 1) {
      continue;
    }
    for (const step of [-1, 1]) {
      const a = prime + step;
      const b = a + step;
      if (degrees[a] === 4 && degrees[b] === 4) {
        const hit = { prime, seven: a % 7 === 0 || b % 7 === 0 };
        groups[step === -1 ? 0 : 1].push(hit);
        groups[2].push(hit);
      }
    }
  }
  for (const group of groups) {
    if (bound === 100000 && group !== groups[2]) {
      results.push(group.map(({ prime }) => prime).join(' '));
    }
    const gaps = group.slice(1).map(({ prime }, i) => prime - group[i].prime);
    gaps.sort((a, b) => a - b);
    const median =
      (gaps[Math.floor((gaps.length - 1) / 2)] +
        gaps[Math.floor(gaps.length / 2)]) /
      2;
    results.push(
      [
        group.length,
        group.filter(({ seven }) => seven).length,
        gaps[0],
        median,
        gaps.at(-1),
      ].join(' ')
    );
  }
}
const stdout = `${results.join('\n')}\n`;
process.stdout.write(stdout);
if (process.argv.includes('--check')) {
  const fixture = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/18762.json', import.meta.url),
      'utf8'
    )
  );
  assert.equal(fixture.runs[0].stdout, stdout);
}
