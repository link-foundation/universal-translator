import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { createGrammarTranslator } from '../src/translator.js';
import { execute } from '../src/live/execution-runtime.js';
import { demoInputForTask } from '../src/live/demo-input.js';

const translator = createGrammarTranslator();

async function run(source) {
  const language = 'javascript';
  const program = translator.toMeta(source, language);
  const result = await execute({ program, language, mode: 'wasm' });
  expect(result.error).toBe(undefined);
  return result.output;
}

for (const [name, expected] of [
  ['reverse-a-string', '\u0301e😀a\n'],
  ['palindrome-detection', 'yes\nno\nyes\n'],
  ['count-occurrences-of-a-substring', '2\n2\n0\n'],
  ['substring', '😀e\u0301\na😀\n\n'],
  ['string-comparison', '1\n-1\n0\n1\n'],
]) {
  it(`runs the ${name} demo in WebAssembly without fallback`, async () => {
    const file = new URL(`../../examples/programs/${name}.js`, import.meta.url);
    expect(await run(readFileSync(file, 'utf8'))).toBe(expected);
  });
}

it('preserves a leading BOM in both literal and stored text', async () => {
  const source =
    'const text = "\\uFEFFhello"; console.log(text); console.log("\\uFEFF");';
  expect(await run(source)).toBe('\uFEFFhello\n\uFEFF\n');
});

it('links the bounded random import in the isolated WebAssembly host', async () => {
  expect(await run('console.log(Math.floor(Math.random() * 1));')).toBe('0\n');
});

it('stores scalar sequences in distinct arrays including empty and NUL text', async () => {
  const file = new URL(
    '../../examples/programs/reverse-a-string.js',
    import.meta.url
  );
  const [helper] = readFileSync(file, 'utf8').split('const input');
  const source = `${helper}
const empty = ut_scalar_characters("");
const letters = ut_scalar_characters("😀\\u0000");
console.log(empty.length);
console.log(letters.length);
console.log(letters[0]);
console.log(letters[1]);
`;
  expect(await run(source)).toBe('0\n2\n😀\n\0\n');
});

for (const [name, output, error] of [
  ['command-line-arguments', 'one two\n\ncafé\n-flag\n', 'No demo arguments'],
  ['read-a-file-line-by-line', 'first\n\ncafé\nlast line\n', 'No demo file'],
  ['user-input-text', 'café au lait\n', 'No demo standard input'],
  ['write-entire-file', '', 'No demo file'],
]) {
  it(`isolates the ${name} fixture from the host and other runs`, async () => {
    const file = new URL(`../../examples/programs/${name}.js`, import.meta.url);
    const language = 'javascript';
    const program = translator.toMeta(readFileSync(file, 'utf8'), language);
    const request = { program, language, mode: 'wasm' };
    const demoInput = demoInputForTask(`${name}.js`);
    const result = await execute({ ...request, demoInput });
    expect(result.error).toBe(undefined);
    expect(result.output).toBe(output);
    if (name === 'write-entire-file') {
      expect(result.files).toEqual({
        'output.txt': demoInput.files['input.txt'],
      });
      expect(demoInput.files['output.txt']).toBe('stale output');
      expect(
        (await execute({ ...request, demoInput: { files: demoInput.files } }))
          .error
      ).toContain('No demo output file');
    }
    expect((await execute(request)).error).toContain(error);
  });
}
