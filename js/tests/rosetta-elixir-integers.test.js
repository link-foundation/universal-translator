import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { integerInputs } from '../../examples/rosetta/priority/supplemental.mjs';

it('compiles nested Elixir output with its enclosing tuple bindings', () => {
  for (const pageid of [130, 144, 2457, 9548]) {
    const file = new URL(
      `../../examples/rosetta/${pageid}.json`,
      import.meta.url
    );
    const { sources } = JSON.parse(readFileSync(file, 'utf8'));
    const { elixir } = integerInputs(sources.python);
    assert.match(elixir, /^defmodule Main do\n {2}def main\(\) do\n/u);
    assert.match(elixir, /\n {2}end\nend\nMain\.main\(\)\n$/u);
  }
});

it('keeps output after sibling branches at the Elixir script level', () => {
  const { elixir } = integerInputs(`n = 1
if n == 1:
    n = 2
if n == 2:
    print(n)`);
  assert.doesNotMatch(elixir, /defmodule/u);
});
