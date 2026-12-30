import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { integerInputs } from '../../examples/rosetta/priority/supplemental.mjs';

it('compiles Elixir output with the branches that update tuple bindings', () => {
  for (const pageid of [130, 144, 2457, 3839, 9548, 11548, 11662, 21208]) {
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

it('keeps unconditional loop output at the script level', () => {
  const { elixir } = integerInputs(`n = 1
while n < 3:
    print(n)
    n = n + 1`);
  assert.doesNotMatch(elixir, /defmodule/u);
});
