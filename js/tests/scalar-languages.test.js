import { readFileSync as readExample } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import functions from '../../examples/scalar/functions.mjs';
import {
  createTranslator,
  scalarLanguageIds,
  reconstructConcrete,
} from '../src/index.js';
import { languageSyntax } from '../src/formal/languages.js';
import { parseProgram } from '../src/formal/parser.js';
import { meaningDifference } from '../src/meta/tree.js';

const translator = createTranslator();
const addition =
  'function add(a, b) { return a + b; }\nconsole.log(add(13, 9));\n';

describe('scalar programming languages', () => {
  it('lists every dialect and reports its coverage', () => {
    expect(
      translator
        .languages()
        .filter(({ scalar }) => scalar)
        .map(({ id }) => id)
    ).toEqual(scalarLanguageIds);
    expect(Object.keys(functions)).toEqual(scalarLanguageIds);
  });
  for (const [id, source] of Object.entries(functions)) {
    it(`reads hand-written ${id} and keeps its concrete source`, () => {
      const syntax = parseProgram(source, languageSyntax(id)).syntax;
      expect(reconstructConcrete(syntax)).toBe(source);
      expect(
        meaningDifference(
          translator.toMeta(addition, 'javascript'),
          translator.toMeta(source, id)
        )
      ).toBe(undefined);
    });
    it(`writes arbitrary scalar values and nested calls to ${id}`, () => {
      for (const text of [
        'print("שלום")\n',
        'print(True)\n',
        'def square(n):\n    return n * n\n\nvalue = 3\nprint(square(square(value)))\n',
      ]) {
        const meta = translator.toMeta(text, 'python');
        const code = translator.fromMeta(meta, id, { from: 'python' });
        expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
          undefined
        );
      }
      const fragment = translator.translateFragment(
        'console.log(47);',
        'javascript',
        id
      );
      expect(translator.translateFragment(fragment, id, 'python')).toBe(
        'print(47)\n'
      );
    });
  }
});

it('keeps script main callable and interpolation markers literal in every scalar dialect', () => {
  for (const source of [
    'def main(x):\n    return x + 2\n\nprint(main(4))\n',
    'print("literal #{value} ${value}")\n',
  ]) {
    const meta = translator.toMeta(source, 'python');
    for (const id of scalarLanguageIds) {
      const code = translator.fromMeta(meta, id, { from: 'python' });
      expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
        undefined
      );
    }
  }
});

it('reads implicit results of script functions named main consistently', () => {
  for (const id of ['ruby', 'crystal']) {
    const code = 'def main(n)\n  n + 1\nend\nputs main(2)\n';
    expect(translator.translate(code, id, 'python')).toContain('return n + 1');
  }
});

it('reuses the compiler keyword tables when emitting names', async () => {
  const { readFileSync } = await import('node:fs');
  const { reservedWords } = await import('../src/formal/names.js');
  for (const id of scalarLanguageIds) {
    const words = readFileSync(
      new URL(`../../data/grammars/scalar/${id}.keywords`, import.meta.url),
      'utf8'
    )
      .trim()
      .toLowerCase()
      .split(/\s+/u);
    expect([...reservedWords[id]]).toEqual([...new Set(words)]);
  }
});

it('preserves scalar branches, loop exits, reserved words and nested quotes', () => {
  const branch =
    'function sign(x) { if (x < 0) { return 0; } else { return 1; } } console.log(sign(2));';
  const flow =
    'let next = 0; for (let i = 1; i < 7; i++) { if (i === 3) { continue; } next = next + i; } while (next > 0) { if (next === 2) { break; } next = next - 1; } console.log(next);';
  const call =
    'function echo(text) { return text; } console.log(echo("שלום"));';
  for (const id of ['blood', 'crystal', 'elixir', 'kova', 'rattle']) {
    for (const source of [branch, flow, call]) {
      const meta = translator.toMeta(source, 'javascript');
      const code = translator.fromMeta(meta, id, { from: 'javascript' });
      expect(meaningDifference(meta, translator.toMeta(code, id))).toBe(
        undefined
      );
      if (source === flow && id === 'crystal') {
        expect(code).toContain('(1...7).each do |i|');
        expect(code).toContain('next_ =');
      }
      if (source === flow && id === 'kova') {
        expect(code).toContain('for i in i64(1)..<7');
        expect(code).toContain('for next > 0');
      }
      if (source === branch && id === 'elixir') {
        expect(code).toContain('if x < 0 do');
      }
    }
  }
});

it('passes Elixir rebinding through both branches and nested reductions', () => {
  for (const source of [
    'let x = 1; if (x > 3) { x = 0; } else if (x > 0) { x = 8; } else { x = 2; } console.log(x);',
    'const data = [1, 2]; for (const x of data) { console.log(x); } const x = 4; console.log(x);',
    'let x = 1; for(let i=0;i<3;i++){ x = x + i; } console.log(x);',
    'let x=1; if (x > 0) { x = 2; } console.log(x);',
    'let x = 7; while (x > 0) { if (x % 2 === 1) { x = x - 1; } x = Math.trunc(x / 2); } console.log(x);',
    'let a=3; let b=1; while(a>0){ while(b<3){ b = b + 1; } if(a>1){ b = b + a; } else { b = b - a; } a = a - 1; } console.log(b);',
  ]) {
    const meta = translator.toMeta(source, 'javascript');
    const code = translator.fromMeta(meta, 'elixir', { from: 'javascript' });
    expect(meaningDifference(meta, translator.toMeta(code, 'elixir'))).toBe(
      undefined
    );
    expect(
      reconstructConcrete(parseProgram(code, languageSyntax('elixir')).syntax)
    ).toBe(code);
    if (code.includes('reduce_while')) {
      expect(() =>
        translator.toMeta(code.replace('{:halt,', '{:cont,'), 'elixir')
      ).toThrow();
    }
  }
});

it('nests Agda actions and preserves dynamic remainders while rejecting literal zero', () => {
  const source =
    'for (let n=1; n<9; n++) { if (n % 2 === 0) { console.log(n); } else if (n < 5) { console.log(1); } else { console.log(2); } }';
  const meta = translator.toMeta(source, 'javascript');
  const code = translator.fromMeta(meta, 'agda', { from: 'javascript' });
  expect(code).toContain('Data.Nat.DivMod');
  expect(meaningDifference(meta, translator.toMeta(code, 'agda'))).toBe(
    undefined
  );
  const dynamic = 'let n = 2; console.log(13 % n);';
  const agda = translator.translate(dynamic, 'javascript', 'agda');
  expect(agda).toContain('remainderI (integer (pos 13)) (fetch v-n)');
  expect(
    meaningDifference(
      translator.toMeta(dynamic, 'javascript'),
      translator.toMeta(agda, 'agda')
    )
  ).toBe(undefined);
  expect(() =>
    translator.translate(
      'let n = 2; console.log(13 % 0);',
      'javascript',
      'agda'
    )
  ).toThrow();
});

it('keeps effects distinct across every scalar dialect', () => {
  for (const source of [
    readExample(
      new URL(
        '../../examples/programs/library/copy-file-bytes.js',
        import.meta.url
      ),
      'utf8'
    ),
    'console.error("Goodbye, World!");\n',
  ]) {
    const program = translator.toMeta(source, 'javascript');
    for (const id of scalarLanguageIds) {
      const code = translator.fromMeta(program, id, { from: 'javascript' });
      expect(meaningDifference(program, translator.toMeta(code, id))).toBe(
        undefined
      );
    }
  }
});

it('checks the accumulator and handler of each Elixir transfer', () => {
  const source =
    'let x=0; while (x<9){ x=x+1; if(x===2){continue;} if(x===4){break;} } console.log(x);';
  const meta = translator.toMeta(source, 'javascript');
  const code = translator.fromMeta(meta, 'elixir', { from: 'javascript' });
  expect(meaningDifference(meta, translator.toMeta(code, 'elixir'))).toBe(
    undefined
  );
  for (const altered of [
    code.replace('{:halt, {x}}', '{:halt, {}}'),
    code.replace('-> result', '-> nil'),
  ]) {
    expect(() => translator.toMeta(altered, 'elixir')).toThrow();
  }
});

it('runs an empty Agda program without printing a line', () => {
  const meta = translator.toMeta('', 'javascript');
  const code = translator.fromMeta(meta, 'agda', { from: 'javascript' });
  expect(code).toContain('main : Main\nmain = run (return tt)');
  expect(meaningDifference(meta, translator.toMeta(code, 'agda'))).toBe(
    undefined
  );
});
