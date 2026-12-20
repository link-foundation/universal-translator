// Exercise the extra-credit perimeter bounds with the same two programs.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import {
  rightTriangles,
  triplePrograms,
} from './integer-search/pythagorean.mjs';

for (const bound of [100, 1_000_000, 10_000_000, 100_000_000]) {
  const { js, python } = triplePrograms(bound);
  const output = execFileSync(process.execPath, ['-e', js], {
    encoding: 'utf8',
  });
  assert.equal(
    execFileSync('python3', ['-c', python], { encoding: 'utf8' }),
    output
  );
  if (bound === 100) {
    assert.equal(output, rightTriangles.expected.join('\n') + '\n');
  }
  console.log(bound, ...output.trim().split('\n'));
}
