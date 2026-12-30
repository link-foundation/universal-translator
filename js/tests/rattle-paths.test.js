import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';

const translator = createTranslator();

it('borrows resolved paths for embedded and linked Rattle file operations', () => {
  const source = `import { realPath, writeFile, appendFile } from './common-library.mjs';

const path = realPath("book");
writeFile(path, "first");
appendFile(path, "second");
`;
  const { equivalent, translation } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'rattle',
  });
  expect(translation).toContain(
    'use common_library::{real_path, append_file};'
  );
  expect(translation).toContain('ut_write_file(&path, "first");');
  expect(translation).toContain('append_file(&path, "second");');
  expect(equivalent).toBe(true);
});

it('keeps the range bound when a Rattle loop reads directory length again', () => {
  const source = `import { listDirectory } from './common-library.mjs';

const names = listDirectory(".");
for (let i = 0; i < names.length; i++) {
  console.log(names.length);
}
`;
  const { equivalent, translation } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'rattle',
  });
  expect(translation).toContain('for i in 0..names.len() as i64');
  expect(equivalent).toBe(true);
});

it('keeps an ordinary loop with a bare break portable', () => {
  const source =
    'fn main() { loop { let first: i64 = 10; if first == 10 { break; } } }';
  const output = translator.translate(source, 'rattle', 'javascript');
  expect(output).toContain('break;');
});

it('keeps borrowed source types distinct from foreign handles', () => {
  for (const type of ['Socket', 'Thread', 'common_library::TcpStream']) {
    const source = `pub fn show(socket: &${type}) -> bool { true }`;
    const out = translator.translate(source, 'rattle', 'rattle');
    expect(out.replaceAll(' ', '')).toContain(`socket:&${type}`);
    expect(translator.translate(out, 'rattle', 'rattle')).toBe(out);
  }
});
