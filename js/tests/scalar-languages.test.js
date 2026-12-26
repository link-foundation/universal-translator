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
