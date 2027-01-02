// Node with TypeScript stripping and Elixir on PATH. The same five values
// run in the original, both TypeScript readbacks and the native target.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  inputs,
  expected,
  validator,
  captured,
  aliased,
  literal,
  translate,
} from '../issue-89/regex-validator.mjs';

const values = JSON.stringify(inputs);
const printed = expected.map(String);
function execute(command, args, input) {
  const output = execFileSync(command, args, { input, encoding: 'utf8' });
  assert.deepEqual(output.trim().split(/\r?\n/u), printed);
}

for (const source of [
  validator,
  captured,
  aliased,
  `function valid(value: string): boolean { return ${literal}.test(value); }`,
]) {
  const elixir = translate(source, 'typescript', 'elixir');
  const recovered = translate(elixir, 'elixir', 'typescript');
  assert.match(recovered, /function valid\(value: string\): boolean/u);
  for (const ts of [
    source,
    translate(source, 'typescript', 'typescript'),
    recovered,
  ]) {
    execute(
      'node',
      ['--input-type=module-typescript'],
      `${ts}
for (const value of ${values}) console.log(valid(value));`
    );
  }
  execute('elixir', [
    '-e',
    `${elixir}
Enum.each(${values}, fn value -> IO.puts(Main.valid(value)) end)`,
  ]);
}
console.log(
  'Passed 4 forms × 5 inputs in TypeScript, both readbacks and Elixir'
);
