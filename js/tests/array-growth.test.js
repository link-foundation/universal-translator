import { meaningDifference } from '../src/meta/tree.js';
import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();

describe('appending to a function result', () => {
  for (const [language, source] of [
    [
      'javascript',
      'function make() { const a = []; return a; } const xs = make(); xs.push(7);',
    ],
    [
      'python',
      'def make():\n    a = []\n    return a\nxs = make()\nxs.append(7)',
    ],
    [
      'go',
      'func makeList() []int { return []int{1} }\nfunc main() { xs := makeList()\n xs = append(xs, 7) }',
    ],
    [
      'rust',
      'fn make() -> Vec<i64> { let a = vec![1]; return a; } fn main() { let mut xs = make(); xs.push(7); }',
    ],
    [
      'javascript',
      'import { readFileBytes } from "./common-library.mjs";\nconst xs = readFileBytes("bytes.bin"); xs.push(7);',
    ],
  ]) {
    it(`recognizes ${language} growth in ${source.slice(0, 15)}`, () => {
      const target = language === 'python' ? 'javascript' : 'python';
      expect(translator.translate(source, language, target)).toContain(
        language === 'python' ? 'xs.push(7)' : 'xs.append(7)'
      );
    });
  }
  for (const body of [
    'if (true) return [];',
    'return 1;',
    'if (true) return []; return 1;',
    'let a = []; a = 1; return a;',
    'let a = []; if (true) { let a = 1; return a; } return a;',
  ]) {
    it(`leaves an uncertain receiver unresolved for ${body}`, () => {
      expect(() =>
        translator.translate(
          `function make() { ${body} } const xs = make(); xs.push(7);`,
          'javascript',
          'python'
        )
      ).toThrow('does not support unknown-member');
    });
  }
});

it('copies a cloned Rust vector even if the target has reference semantics', () => {
  const source = `fn main() {
    let index = 0;
    let a = vec![5, 8];
    let mut b = a.clone();
    b[index] = 9;
    b.push(11);
    println!("{}", a[index]);
    println!("{}", b[index]);
  }`;
  const meta = translator.toMeta(source, 'rust');
  for (const to of ['python', 'go', 'javascript', 'rust']) {
    const output = translator.fromMeta(meta, to);
    expect(output).not.toContain('b = a;');
    expect(output).not.toContain('b = a\n');
    expect(
      meaningDifference(meta, translator.toMeta(output, to))
    ).toBeUndefined();
  }
  expect(meta.main.statements[2].value.kind).toBe('NewArray');
  expect(meta.main.statements[3].variable).not.toBe('index');
});

it('keeps cloned scalar strings as values', () => {
  const source =
    'fn main() { let s = String::from("a"); let b = s.clone(); println!("{}", b); }';
  expect(translator.translate(source, 'rust', 'python')).toContain('b = s');
  expect(JSON.stringify(translator.toMeta(source, 'rust'))).not.toContain(
    'rustClone'
  );
});

it('preserves empty, text and real vector storage without shadowing a local', () => {
  for (const [items, vector, type] of [
    ['', 'Vec<i64>', 'array'],
    ['String::from("Hi")', 'Vec<String>', 'array<text>'],
    ['1.5, 2.7', 'Vec<f64>', 'array<real>'],
  ]) {
    const source = `fn main() {
      let copyindex0 = 0;
      let a: ${vector} = vec![${items}];
      let b = a.clone();
      println!("{}", b.len());
      println!("{}", copyindex0);
    }`;
    const meta = translator.toMeta(source, 'rust');
    expect(meta.main.statements[2].value.type).toBe(type);
    expect(meta.main.statements[3].variable).not.toBe('copyindex0');
    for (const to of ['python', 'go', 'javascript', 'rust']) {
      const output = translator.fromMeta(meta, to);
      expect(
        meaningDifference(meta, translator.toMeta(output, to))
      ).toBeUndefined();
    }
  }
});
