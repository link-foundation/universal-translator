// Run with node experiments/issue-89/regex-elixir.mjs and Elixir on PATH.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { createTranslator } from '../../js/src/index.js';

const inputs = ['abc_X-7', '', 'abc!', 'abc\n', 'é'];
const expected = [true, false, false, false, false];
const literal = '/^[A-Za-z0-9_-]+$/u';
const declaration = `const pattern = ${literal};`;
const header = 'function valid(value) {';
const body = 'return pattern.test(value);\n}';
const translator = createTranslator();

for (const source of [
  `${header}\n${declaration}\n${body}`,
  `${declaration}\n${header}\n${body}`,
  `${header}\n${body}\n${declaration}`,
  `${header}\nreturn ${literal}.test(value);\n}`,
]) {
  const valid = runInNewContext(`${source}\nvalid`);
  const original = inputs.map((value) => valid(value));
  assert.deepEqual(original, expected);
  const output = translator.translate(source, 'typescript', 'elixir', {
    allOrNothing: true,
  });
  const harness =
    'Enum.each(System.argv(), fn value -> IO.puts(Main.valid(value)) end)';
  const result = execFileSync(
    'elixir',
    ['-e', `${output}\n${harness}`, ...inputs],
    { encoding: 'utf8' }
  );
  assert.deepEqual(result.trim().split(/\r?\n/u), original.map(String), output);
}
