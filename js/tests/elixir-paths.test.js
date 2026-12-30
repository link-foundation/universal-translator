import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

it('round-trips an interpolated Elixir path inside a file operation', () => {
  const translator = createTranslator();
  const source = `import { fileSize } from './common-library.mjs';
const root = "dir/";
console.log(fileSize(root + "input.txt"));
`;
  const elixir = translator.translate(source, 'javascript', 'elixir');
  expect(elixir).toContain('ut_file_size("#{root}input.txt")');
  const js = translator.translate(elixir, 'elixir', 'javascript');
  expect(js).toContain('fileSize(`${root}input.txt`)');
});
