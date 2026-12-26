import { describe, expect, it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';
import { termsOf } from '../src/meta/ontology.js';

const translator = createTranslator();
const bindings = {
  abs: [
    'php',
    'php@7',
    'php@5',
    'swift',
    'swift@2',
    'swift@1',
    'perl',
    'julia',
    'r',
    'nim',
    'pascal',
    'fortran',
    'ada',
    'matlab',
    'gml',
    'elixir',
  ],
  'math.abs': ['lua', 'lua@5.3', 'lua@5.1', 'scala', 'scala@2.10', 'scala@2.9'],
  'Math.abs': ['groovy'],
  'kotlin.math.abs': ['kotlin'],
  'std.math.abs': ['d'],
  'std::abs': ['cpp'],
  '.abs': ['dart', 'crystal'],
  '@abs': ['zig'],
  ut_integer_abs: ['go'],
  'abs/fabs': ['c', 'objc'],
};

describe('native absolute value bindings', () => {
  it('round trips grouped integer arguments and preserves real arguments', () => {
    for (const [binding, targets] of Object.entries(bindings)) {
      for (const to of targets) {
        let source = 'const n = -4;\nconsole.log(Math.abs(n - 2));';
        if (!['crystal', 'elixir'].includes(to)) {
          source += '\nconsole.log(Math.abs(-1.25));';
        }
        const translation = translator.translate(source, 'javascript', to);
        for (const name of binding.split('/')) {
          expect(translation).toContain(`${name}(`);
        }
        if (to === 'go') {
          expect(translation).toContain('math.Abs(-1.25)');
          expect(translation).toContain('import "math"');
          expect(translation).toContain('return -value');
        }
        const result = checkEquivalence(translator, {
          source,
          from: 'javascript',
          to,
          translation,
        });
        expect([to, result.differences]).toEqual([to, []]);
      }
    }
  });

  it('does not trust a modified Go helper', () => {
    const source = 'console.log(Math.abs(-4));';
    const go = translator.translate(source, 'javascript', 'go');
    const changed = go.replace('return -value', 'return value');
    expect(
      termsOf(translator.toMeta(changed, 'go')).has('library-absolute-value')
    ).toBe(false);
  });
});

it('preserves wide C and Objective-C absolute values', () => {
  const source = 'console.log(Math.abs(-4294967296));';
  for (const to of ['c', 'objc']) {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    expect(result.translation).toContain('llabs(-4294967296LL)');
    expect(result.differences).toEqual([]);
  }
});
