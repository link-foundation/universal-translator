// Confirm both 10000th terms by sieving a finite prefix. Later entries
// can never change an earlier survivor. An insufficient prefix must fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = process.argv.includes('--check');
const runs = read
  ? JSON.parse(
      readFileSync(
        new URL('../../examples/rosetta/9984.json', import.meta.url),
        'utf8'
      )
    ).runs
  : [];
for (const even of [false, true]) {
  let active = Array.from({ length: 65536 }, (_, i) => i * 2 + (even ? 2 : 1));
  for (let k = 1; k < active.length && active[k] <= active.length; k++) {
    const step = active[k];
    active = active.filter((_, index) => (index + 1) % step !== 0);
  }
  assert(active.length >= 10000);
  console.log(
    even,
    active.slice(0, 20).join(' '),
    active.filter((x) => x >= 6000 && x <= 6100).join(' '),
    active[9999]
  );
  for (const { args, stdout } of runs) {
    if (
      stdout === 'invalid\n' ||
      (args[2]?.toLowerCase() === 'evenlucky') !== even
    ) {
      continue;
    }
    const first = Number(args[0]);
    const last = !args[1] || args[1] === ',' ? first : Number(args[1]);
    const selected =
      last < 0
        ? active.filter((x) => x >= first && x <= -last)
        : active.slice(first - 1, last);
    assert.equal(stdout, `${selected.join(' ')}\n`);
  }
}
