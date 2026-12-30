// Syntax check selected independent recipes without building any executable.
// ZIG=zig bun --smol experiments/issue-89/zig-recipes.mjs 117 1450 1606
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { zigSource } from '../../examples/rosetta/priority/recipe-zig.mjs';

const recipes = new URL(
  '../../examples/rosetta/priority/controlled.jsonl',
  import.meta.url
);
const pages = process.argv.slice(2).map(Number);
const selected = new Set(
  pages.length ? pages : [117, 252, 1450, 1606, 6667, 9167]
);
const wide = (digits) => [[0, 'print-line', { value: ['number', digits] }]];
assert.match(zigSource(wide('9223372036854775807')), /9223372036854775807/u);
assert.throws(() => zigSource(wide('9223372036854775808')), /i64 range/u);
assert.throws(
  () => zigSource([[0, 'unknown', {}]]),
  /Unsupported Zig statement/u
);

let passed = 0;
for (const line of readFileSync(recipes, 'utf8').trimEnd().split('\n')) {
  const { pageid, rows } = JSON.parse(line);
  if (!selected.delete(pageid)) {
    continue;
  }
  const before = JSON.stringify(rows);
  const source = zigSource(rows);
  assert.equal(JSON.stringify(rows), before);
  assert.match(source, /pub fn main\(/u);
  try {
    execFileSync(process.env.ZIG ?? 'zig', ['ast-check'], {
      input: source,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    passed++;
  } catch (error) {
    console.error(pageid, error.stderr?.toString() || error.message);
    process.exitCode = 1;
  }
}
assert.deepEqual([...selected], []);
console.log('Checked Zig syntax for', passed, 'recipes');
