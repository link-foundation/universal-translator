import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { checkEquivalence } from '../src/translation/equivalence.js';

const translator = createTranslator();
const source = `function zeroFirst(list) {
    list[0] = 0;
}
const values = [5, 6];
zeroFirst(values);
console.log(\`first = \${values[0]}\`);`;

describe('source scopes and argument passing', () => {
  it('keeps main as an ordinary function in a script', () => {
    const definition = 'def main():\n    a = 10\n    b = 20\n';
    for (const suffix of ['', '\nmain()\n', '\nmain()\nmain()\n']) {
      const result = translator.translateFragment(
        definition + suffix,
        'python',
        'javascript'
      );
      expect(result).toContain('function main()');
      expect(result.match(/main\(\);/gu)?.length ?? 0).toBe(
        suffix.match(/main/gu)?.length ?? 0
      );
    }
  });

  for (const to of [
    'julia',
    'java',
    'scala',
    'scala@2.9',
    'kotlin',
    'csharp',
    'go',
    'rust',
  ]) {
    it(`separates a script's main from the ${to} entry point`, () => {
      const { translation, differences } = checkEquivalence(translator, {
        source: 'function main() { console.log("started"); }\nmain();\n',
        from: 'javascript',
        to,
      });
      expect(translation.toLowerCase()).toContain('main_(');
      expect(differences).toEqual([]);
      expect(translator.translate(translation, to, 'javascript')).toContain(
        'function main()'
      );
    });
  }

  for (const mode of ['context-dependent', 'same-effect']) {
    it(`preserves observable writes in ${mode} mode`, () => {
      const meta = translator.toMeta(source, 'javascript');
      expect(meta.functions[0].parameters[0].passing).toBe('mutable-reference');
      const written = translator.fromMeta(meta, 'rust', { mode });
      expect(written).toContain('zero_first(list: &mut Vec<i64>)');
      expect(written).toContain('let mut values');
      expect(written).toContain('zero_first(&mut values);');
      expect(written).not.toContain('clone()');
      expect(
        translator.toMeta(written, 'rust').functions[0].parameters[0].passing
      ).toBe('mutable-reference');
    });
  }

  it('reborrows forwarded arrays and distinguishes separate parameters', () => {
    const code =
      'function write(x, y) { x[0] = y[0]; } function forward(a,b) { write(a,b); } const v = [1]; const w = [2]; forward(v,w);';
    const result = translator.translate(code, 'javascript', 'rust');
    expect(result).toContain('forward(a: &mut Vec<i64>, b: Vec<i64>)');
    expect(result).toContain('write(a, b.clone())');
    expect(result).toContain('forward(&mut v, w.clone())');
  });
});

it('returns ownership on direct replacement and clones a borrowed return', () => {
  const change = 'function touch(v) { v[0] = 4; return v; } let data = [1]; ';
  const replace = translator.translate(
    `${change}data = touch(data);`,
    'javascript',
    'rust'
  );
  expect(replace).toContain('fn touch(v: Vec<i64>)');
  expect(replace).not.toContain('&mut');
  const share = translator.translate(
    `${change}const out = touch(data); console.log(data[0]);`,
    'javascript',
    'rust'
  );
  expect(share).toContain('touch(&mut data)');
  expect(share).toContain('return v.clone()');
});

it('infers the vector from an isolated indexed write and translates every part', () => {
  const body = source.slice(0, source.indexOf('}') + 1);
  expect(translator.translateFragment(body, 'javascript', 'rust')).toContain(
    'zero_first(list: &mut Vec<i64>)'
  );
  for (const part of [
    'list[0] = 0;',
    'const values = [5, 6];',
    'zeroFirst(values);',
    'console.log(`first = ${values[0]}`);',
    '`first = ${values[0]}`',
    'zeroFirst(values)',
    'values[0]',
    'list[0]',
    'list',
    'values',
    '[5,6]',
    '0',
    '5',
    '6',
  ]) {
    const written = translator.translateFragment(part, 'javascript', 'rust');
    expect(written).not.toContain('untranslated');
    expect(translator.translateFragment(written, 'rust', 'javascript')).toBe(
      translator.translateFragment(part, 'javascript', 'javascript')
    );
  }
});

it('preserves indexed writes across shared arrays and explicit reference parameters', () => {
  const script =
    'function zeroFirst(list) { list[0] = 0; } const values = [5, 6]; zeroFirst(values); console.log(values[0]);';
  for (const target of [
    'javascript',
    'typescript',
    'python',
    'ruby',
    'java',
    'csharp',
    'go',
    'lua',
    'julia',
    'dart',
    'kotlin',
    'scala',
    'rust',
    'cpp',
    'swift',
    'swift@1',
    'vb',
    'd',
    'nim',
    'gml',
    'php',
    'zig',
    'groovy',
    'c',
    'objc',
    'pascal',
    'fortran',
  ]) {
    const text = translator.translate(script, 'javascript', target);
    const meta = translator.toMeta(text, target);
    expect(meta.functions[0].parameters[0].passing).toBe('mutable-reference');
    expect(translator.fromMeta(meta, 'rust', { from: target })).toContain(
      'zero_first(&mut values)'
    );
    if (target.startsWith('swift')) {
      expect(text).toContain('zeroFirst(&values)');
    }
    if (target.startsWith('swift') || target === 'nim') {
      expect(text).toContain('var values');
      expect(text).not.toContain('var list = list');
    }
  }
});

it('propagates an indexed write through a fragment without an outer caller', () => {
  const functions = `function forward(values) { relay(values); }
function relay(batch) { reset(batch); }
function reset(items) { items[0] = 0; }`;
  for (const mode of ['same-effect', 'context-dependent']) {
    const rust = translator.translateFragment(functions, 'javascript', 'rust', {
      mode,
    });
    expect(rust.match(/&mut Vec<i64>/gu)?.length).toBe(3);
    expect(rust).toContain('relay(values);');
    expect(rust).toContain('reset(batch);');
    expect(rust).not.toContain('.clone()');
  }
});

it('borrows a temporary vector when other calls mutate named arrays', () => {
  const mixed = `${source}\nzeroFirst([8]);`;
  const rust = translator.translate(mixed, 'javascript', 'rust');
  expect(rust).toContain('zero_first(&mut values);');
  expect(rust).toContain('zero_first(&mut vec![8]);');
  expect(translator.translate(rust, 'rust', 'javascript')).toContain(
    'zeroFirst([8]);'
  );
});

it('borrows the original vector through a chain of local aliases', () => {
  const script = `function reset(items) { items[0] = 0; }
const numbers = [5, 6];
const second = numbers;
const third = second;
reset(third);
console.log(numbers[0]);`;
  for (const mode of ['context-dependent', 'same-effect']) {
    const rust = translator.translate(script, 'javascript', 'rust', { mode });
    expect(rust).toContain('let mut numbers: Vec<i64>');
    expect(rust).toContain('reset(&mut numbers);');
    expect(rust).toContain('println!("{}", numbers[0]);');
    expect(rust).not.toContain('= numbers;');
  }
});

it('retains captured and reassigned array bindings in Meta', () => {
  for (const body of [
    'function read() { return alias[0]; } const alias = numbers; reset(alias); console.log(read());',
    'let alias = numbers; alias = [2]; reset(alias); console.log(numbers[0]);',
  ]) {
    const meta = translator.toMeta(
      `function reset(items) { items[0] = 0; } const numbers = [1]; ${body}`,
      'javascript'
    );
    expect(
      meta.main.statements.some(
        (item) => item.kind === 'Declaration' && item.name === 'alias'
      )
    ).toBe(true);
  }
});
