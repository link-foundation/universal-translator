import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const reader = createTranslator();
const source = `defmodule Main do
  def twice(f) do
    fn x -> f.(f.(x)) end
  end
  def main() do
    IO.puts twice(&inc/1).(5)
  end
  def inc(n) do
    n + 1
  end
end
Main.main()
`;

it('reads an Elixir closure with a captured callback and a forward reference', () => {
  const js = reader.translate(source, 'elixir', 'javascript');
  expect(js).toContain('f(f(x))');
  expect(js).toContain('twice(inc)(5)');
});

it('rejects unresolved Elixir captures and parameter patterns', () => {
  for (const invalid of [
    source.replace('&inc/1', '&inc/0'),
    source.replace('&inc/1', '&missing/1'),
    source.replace('fn x', 'fn x, x'),
  ]) {
    expect(() => reader.toMeta(invalid, 'elixir')).toThrow();
  }
});
