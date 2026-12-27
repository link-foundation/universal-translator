import { it, expect } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();
function read(id, reference = id) {
  const source = `pub fn main() void {
    var @"${id}": i64 = 1;
    @"${id}" = (@"${reference}" + 1);
  }`;
  return translator.toMeta(source, 'zig').main.statements;
}

it('reads Zig quoted keywords as names in assignments and expressions', () => {
  for (const id of ['if', 'return', 'while', 'break', 'true', 'and']) {
    const [declaration, assignment] = read(id);
    expect(declaration.name).toBe(id);
    expect(assignment.name).toBe(id);
    expect(assignment.value.left.name).toBe(id);
  }
});

it('decodes Unicode and UTF-8 escapes in Zig identifiers', () => {
  const [declaration, assignment] = read('Δ', String.raw`\xce\x94`);
  expect(declaration.name).toBe('Δ');
  expect(assignment.value.left.name).toBe('Δ');
  expect(read(String.raw`\u{394}`)[0].name).toBe('Δ');
  expect(() => read(String.raw`\xff`)).toThrow();
});
