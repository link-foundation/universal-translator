import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

it('reads Kova list results and string list constructors', () => {
  const translator = createTranslator();
  const source = `import std
import std::stdout

fn words() List<String> {
    return List<String>.from(["a", "b"])
}
fn main(io: std::Io) !std::IoError {
    let items = words()
    let copies = List<String>.filled(usize(2), "c")
    try stdout::print("\${items[usize(0)]}\${copies[usize(1)]}\\n", io)
}
`;
  const js = translator.translate(source, 'kova', 'javascript');
  expect(js).toContain('return ["a", "b"]');
  expect(js).toContain('items[0]');
  expect(js).toContain('copies[1]');
});
