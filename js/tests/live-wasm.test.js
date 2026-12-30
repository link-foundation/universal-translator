import { itNative, translationOnly } from './translation-only.js';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';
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

// Keep the interactive examples below on their own input and file fixtures.
const programs = new URL('../../examples/programs/', import.meta.url);
const examples = readdirSync(programs).filter((name) => name.endsWith('.js'));
const standalone = examples.filter((name) => !demoInputForTask(name));
for (const name of standalone) {
  itNative(
    `runs the ${name} demo in WebAssembly with native stdout`,
    async () => {
      const file = new URL(name, programs);
      const expected = execFileSync('node', [fileURLToPath(file)], {
        encoding: 'utf8',
      });
      expect(await run(readFileSync(file, 'utf8'))).toBe(expected);
    }
  );
}

itNative(
  'preserves a leading BOM in both literal and stored text',
  async () => {
    const source =
      'const text = "\\uFEFFhello"; console.log(text); console.log("\\uFEFF");';
    expect(await run(source)).toBe('\uFEFFhello\n\uFEFF\n');
  }
);

itNative(
  'links the bounded random import in the isolated WebAssembly host',
  async () => {
    expect(await run('console.log(Math.floor(Math.random() * 1));')).toBe(
      '0\n'
    );
  }
);

itNative(
  'stores scalar sequences in distinct arrays including empty and NUL text',
  async () => {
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
  }
);

const interactive = [
  ['command-line-arguments', 'one two\n\ncafé\n-flag\n', 'No demo arguments'],
  ['read-a-file-line-by-line', 'first\n\ncafé\nlast line\n', 'No demo file'],
  ['user-input-text', 'café au lait\n', 'No demo standard input'],
  ['write-entire-file', '', 'No demo file'],
];
it('checks every input-dependent example with its own fixture', () => {
  const names = examples.filter((name) => demoInputForTask(name)).sort();
  expect(names).toEqual(interactive.map(([name]) => `${name}.js`).sort());
});
for (const [name, output, error] of interactive) {
  it(`isolates the ${name} fixture from the host and other runs`, async () => {
    const file = new URL(`../../examples/programs/${name}.js`, import.meta.url);
    const language = 'javascript';
    const program = translator.toMeta(readFileSync(file, 'utf8'), language);
    const request = { program, language, mode: 'wasm' };
    if (translationOnly) {
      return;
    }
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

it('orders scalar keys and preserves real magnitudes and map membership', async () => {
  const source = `
import { mapCreate, mapSet, mapKeys, mapHas, mapGet } from '../../common-library/common-library.mjs';
const colors = mapCreate();
mapSet(colors, "😀", -3.5);
mapSet(colors, "\uE000", -2.5);
if (mapHas(colors, "😀")) {
  console.log(Math.abs(mapGet(colors, "😀")));
}
const keys = mapKeys(colors);
for (const key of keys) { console.log(key); }
`;
  if (!translationOnly) {
    expect(await run(source)).toBe('3.5\n\uE000\n😀\n');
  }
  for (const target of ['wat', 'nasm', 'gas', 'arm64', 'llvm', 'jvm', 'cil']) {
    const assembly = translator.translate(source, 'javascript', target);
    if (['llvm', 'jvm', 'cil'].includes(target)) {
      expect(assembly).toContain('map_set_f64');
      expect(assembly).toContain('map_get_f64');
      expect(assembly).toContain('absolute_real_f64');
    }
    const lifted = translator.translate(assembly, target, 'javascript');
    if (!translationOnly) {
      expect(await run(lifted)).toBe('3.5\n\uE000\n😀\n');
    }
  }
});

it('reports missing map keys and empty collection reads', async () => {
  for (const [access, error] of [
    ['mapGet(items, "missing")', 'Map key is absent'],
    ['stackPop(items)', 'Collection is empty'],
    ['queuePeek(items)', 'Collection is empty'],
  ]) {
    const read = access.split('(')[0];
    const create = read.replace(/[A-Z].*$/u, 'Create');
    const source = `
import { ${create}, ${read} } from '../../common-library/common-library.mjs';
const items = ${create}();
${access};
`;
    const program = translator.toMeta(source, 'javascript');
    if (!translationOnly) {
      expect(
        (await execute({ program, language: 'javascript', mode: 'wasm' })).error
      ).toContain(error);
    }
  }
});

it('rejects unsafe machine collection types before generating native calls', () => {
  for (const store of [
    'mapSet(a, 1, 2);',
    'mapSet(a, "x", [1, 2]);',
    'mapSet(a, "x", "text"); mapSet(a, "x", 1);',
  ]) {
    const source = `
import { mapCreate, mapSet } from '../../common-library/common-library.mjs';
const a = mapCreate();
${store}`;
    expect(() => translator.translate(source, 'javascript', 'llvm')).toThrow(
      'Machine targets cannot lower a CollectionCall value'
    );
  }
});

it('prints and recovers boolean literals, slots and comparisons in machine code', async () => {
  const source = `const flag = true;
console.log(7 < 9);
console.log(false);
console.log(flag);
console.log(9.2 < 8.5);
`;
  if (!translationOnly) {
    expect(await run(source)).toBe('true\nfalse\ntrue\nfalse\n');
  }
  for (const target of ['wat', 'nasm', 'gas', 'arm64', 'llvm', 'jvm', 'cil']) {
    const assembly = translator.translate(source, 'javascript', target);
    expect(translator.translate(assembly, target, 'javascript')).toBe(source);
  }
});

for (const name of readdirSync(new URL('callables/', programs)).filter((file) =>
  file.endsWith('.js')
)) {
  itNative(`runs the ${name} callback example with native stdout`, async () => {
    const file = new URL(`callables/${name}`, programs);
    const expected = execFileSync('node', [fileURLToPath(file)], {
      encoding: 'utf8',
    });
    expect(await run(readFileSync(file, 'utf8'))).toBe(expected);
  });
}
