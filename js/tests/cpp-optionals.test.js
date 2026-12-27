import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const source = readFileSync(
  new URL(
    '../../examples/programs/library/cpp-container-initialization.cpp',
    import.meta.url
  ),
  'utf8'
);
const count = 'std::optional<unsigned> count = 7;';
const translator = createTranslator();
const from = 'cpp';

describe('read-only C++ optionals', () => {
  it('preserves presence and payload as distinct operations', () => {
    for (const to of ['python', 'javascript', 'c', 'rust', 'llvm', 'arm64']) {
      const check = checkEquivalence(translator, { source, from, to });
      assert.ok(check.equivalent, to);
    }
    const original = translator.translate(source, from, from);
    assert.ok(original.includes(count));
    assert.ok(original.includes('count.value()'));
  });

  it('accepts direct, braced and disengaged bindings', () => {
    for (const [declaration, expected] of [
      ['std::optional<int> count(12);', 12],
      ['std::optional<int> count{-7};', -7],
      ['const std::optional<int> count = 0;', 0],
    ]) {
      const variant = source
        .replace(count, declaration)
        .replace('count.value()', 'count.value_or(22)')
        .replaceAll('count', 'amount');
      const python = translator.translate(variant, from, 'python');
      assert.ok(python.includes(`amount = ${expected}`));
      assert.ok(python.includes('if True:\n    print(amount)'));
    }
    for (const declaration of [
      'std::optional<int> count{};',
      'std::optional<int> count = std::nullopt;',
    ]) {
      const variant = source
        .replace(count, declaration)
        .replace('count.has_value()', '!count.has_value()')
        .replace('count.value()', 'count.value_or(-4)');
      const python = translator.translate(variant, from, 'python');
      assert.ok(python.includes('if True:\n    print(-4)'));
    }
  });

  it('rejects unsafe or unobserved optionals as a unit', () => {
    for (const declaration of [
      'std::optional<unsigned> count = -1;',
      'std::optional<unsigned> count = 65536;',
      'std::optional<unsigned> count = 7; count.reset();',
      'std::optional<unsigned> count = 7; count = 1;',
      'std::optional<unsigned> count = 7; leak(count);',
      'std::optional<unsigned> count = 7; std::optional<int> other;',
      'std::optional<unsigned> count = std::nullopt;',
      'std::optional<int> count = 7; std::cout << count.value_or(side_effect()) << std::endl;',
    ]) {
      assert.throws(
        () =>
          translator.translate(
            source.replace(count, declaration),
            from,
            'python'
          ),
        /cpp-template-type/u,
        declaration
      );
    }
  });
});
