// Run with node experiments/issue-89/regex-elixir.mjs and Elixir on PATH.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import {
  inputs,
  expected,
  declaration,
  literal,
  validator,
  aliased,
  captured,
  translate,
} from './regex-validator.mjs';

const header = 'function valid(value) {';
const body = 'return pattern.test(value);\n}';

function check(source, expression, reference = expected) {
  const output = translate(source, 'typescript', 'elixir');
  const harness = `Enum.each(System.argv(), fn value -> IO.puts(${expression}) end)`;
  const result = execFileSync(
    'elixir',
    ['-e', `${output}\n${harness}`, ...inputs],
    { encoding: 'utf8' }
  );
  assert.deepEqual(
    result.trim().split(/\r?\n/u),
    reference.map(String),
    output
  );
}

check(declaration, 'Regex.match?(pattern, value)');
check(validator, 'Main.valid(value)');
check(aliased, 'Main.valid(value)');
check(captured, 'Main.valid(value)');
check(
  `${declaration}\nfunction get() { return pattern; }`,
  'Regex.match?(Main.get(), value)'
);
for (const source of [
  `${header}\n${declaration}\n${body}`,
  `${declaration}\n${header}\n${body}`,
  `${header}\n${body}\n${declaration}`,
  `${header}\nreturn ${literal}.test(value);\n}`,
]) {
  const valid = runInNewContext(`${source}\nvalid`);
  const original = inputs.map((value) => valid(value));
  assert.deepEqual(original, expected);
  check(source, 'Main.valid(value)', original);
}
