import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const source = readFileSync(
  new URL(
    '../../examples/programs/library/cpp-scoped-library.cpp',
    import.meta.url
  ),
  'utf8'
);
const translator = createTranslator();
const from = 'cpp';

describe('scoped C++ library predicates', () => {
  it('emits a search with both return paths and preserves the outer guard', () => {
    for (const to of ['python', 'javascript', 'c', 'rust', 'llvm']) {
      const check = checkEquivalence(translator, { source, from, to });
      assert.ok(check.equivalent, to);
      const translation = translator.translate(
        source.replace('if (true)', 'if (false)'),
        from,
        to
      );
      assert.ok(
        !checkEquivalence(translator, { source, from, to, translation })
          .equivalent,
        to
      );
    }
    const original = translator.translate(source, from, from);
    assert.ok(original.includes('using std::endl;'));
    assert.ok(original.includes('text.find(needle)'));
  });

  it('derives reversed comparisons, names and return values from the function', () => {
    const inverse = source
      .replaceAll('contains', 'search')
      .replaceAll('text', 'phrase')
      .replaceAll('needle', 'pattern')
      .replace('!=', '==')
      .replace('return 1;', 'return 8;')
      .replace('"universal", "versal"', '"β🐦a", "🐦"');
    const python = translator.translate(inverse, from, 'python');
    assert.ok(python.includes('def search(phrase, pattern):'));
    assert.ok(python.includes('ut_scalar_slice(phrase,'));
    assert.ok(python.includes('ut_scalar_length(pattern)'));
    assert.match(python, /return 0\s+utposition \+= 1\s+return 8/u);
  });

  it('keeps refusals for unresolved imports, overloads and NUL truncation', () => {
    for (const unsafe of [
      source.replace('std::endl;', 'std::flush;'),
      source.replace('find(needle)', 'find(needle, 1)'),
      source.replace('"versal"', String.raw`"ver\0sal"`),
      source.replace('const char*', 'char*'),
      source.replace('std::string::npos', '0'),
    ]) {
      assert.throws(
        () => translator.translate(unsafe, from, 'python'),
        /cpp-scoped-using/u
      );
    }
  });
});
