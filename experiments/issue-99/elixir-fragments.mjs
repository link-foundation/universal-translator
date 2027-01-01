// Exercise tagged early returns with the native compiler as well as the reader.
// The finite reducer verifies that a return can cross an anonymous function.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createTranslator } from '../../js/src/index.js';

const translator = createTranslator();
const checks = [
  ['return 42;', '42'],
  ['return;', 'nil'],
  ['if (1 < 2) { return 3; }', '3'],
  ['return 2;\nconsole.log(3);', '2'],
  ['for (let i = 0; i < 3; i++) { if (i === 1) { return i; } }', '1'],
  ['let i = 0; while (i < 2) { i = i + 1; return i; } return i;', '1'],
];
const script = checks.map(([source]) => {
  const code = translator.translateFragment(source, 'javascript', 'elixir');
  console.log(code);
  return `IO.inspect((\n${code}))`;
});
const result = execFileSync('elixir', ['-e', script.join('\n')], {
  encoding: 'utf8',
});
assert.deepEqual(
  result.trim().split('\n'),
  checks.map(([, expected]) => expected)
);
console.log(result);
