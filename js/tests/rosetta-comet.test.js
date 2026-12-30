import { itNative as test } from './translation-only.js';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'test-anywhere';
import { goldbach } from '../../examples/rosetta/priority/goldbach.mjs';

const path = fileURLToPath(
  new URL('../../examples/rosetta/priority/render-comet.mjs', import.meta.url)
);
function render(input) {
  return spawnSync(process.execPath, [path], { input, encoding: 'utf8' });
}

it('counts unordered pairs once, including identical primes', () => {
  const counts = goldbach.expected[0].split(' ').map(Number);
  expect(counts.length).toBe(1000);
  expect(counts.slice(0, 10)).toEqual([1, 1, 1, 2, 1, 2, 2, 2, 2, 3]);
  expect(counts[998]).toBe(37);
  expect(counts[999]).toBe(5402);
});
test('plots through 2,000 and displays exactly ten rows and the separate million count', () => {
  const { status, stdout } = render(goldbach.expected[0]);
  expect(status).toBe(0);
  expect(stdout.match(/<circle /gu).length).toBe(999);
  expect(stdout).toContain('G(2000) = 37</title>');
  expect(stdout).toContain('G(1,000,000) = 5402</text>');
  const rows = stdout.match(/<g>.*?<\/g>/gu);
  expect(rows.length).toBe(10);
  for (const row of rows) {
    expect(row.match(/<text /gu).length).toBe(10);
  }
  expect(render('1 1').status).toBe(1);
});
