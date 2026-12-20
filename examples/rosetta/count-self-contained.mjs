// Verify both requested counts against an independent bounded search.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { trajectoryPrograms } from './integer-search/self-contained.mjs';

const hits = [];
for (let n = 1; n < 100001 && hits.length < 7; n += 2) {
  let x = n;
  let step = 0;
  do {
    if (step++ > 1000) {
      throw new RangeError(String(n));
    }
    x = x % 2 ? 3 * x + 1 : x / 2;
    if (x % 2 === 0 && x % n === 0) {
      hits.push([n, x, step]);
      break;
    }
  } while (x !== 1);
}
assert.equal(hits.length, 7);
for (const count of [6, 7]) {
  const { js, python } = trajectoryPrograms(count);
  const expected = hits.slice(0, count).map(([n]) => n);
  for (const [command, args] of [
    [process.execPath, ['-e', js]],
    ['python3', ['-c', python]],
  ]) {
    const output = execFileSync(command, args, { encoding: 'utf8' });
    assert.deepEqual(output.trim().split('\n').map(Number), expected);
  }
  console.log(count, ...expected);
}
console.table(hits.map(([n, multiple, steps]) => ({ n, multiple, steps })));
