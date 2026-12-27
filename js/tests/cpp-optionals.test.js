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
const bound = readFileSync(
  new URL(
    '../../examples/programs/library/cpp-bound-initializer.cpp',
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
      ['std::optional<int> count(-8);', -8],
      ['std::optional<int> count(+9);', 9],
      ['std::optional<int> count((-10));', -10],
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
      'std::optional<int> count(std::nullopt);',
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

  it('still skips prototypes containing signed default arguments', () => {
    const variant = source.replace(
      'int main()',
      'std::optional<int> make(int n = -1);\nint main()'
    );
    assert.equal(
      translator.translate(variant, from, 'python'),
      translator.translate(source, from, 'python')
    );
  });

  it('keeps immutable copies and parameter reads local to each invocation', () => {
    for (const to of ['python', 'javascript', 'c', 'rust', 'llvm', 'arm64']) {
      const check = checkEquivalence(translator, { source: bound, from, to });
      assert.ok(check.equivalent, to);
    }
    const variant = bound
      .replace('displaySize(dimension)', 'displaySize((dimension))')
      .replace('report(copy, 3);', 'report(copy, -9); report(copy, 0);');
    const python = translator.translate(variant, from, 'python');
    assert.ok(python.includes('copy = input\n    display_size = dimension'));
    assert.ok(python.includes('print(f"{copy} {display_size}")'));
    assert.ok(
      python.includes('copy = original\nreport(copy, -9)\nreport(copy, 0)')
    );
    assert.ok(
      translator
        .translate(bound, from, from)
        .includes('std::optional<int> display_size(dimension)')
    );
  });

  it('resolves repeated reads inside a guard after an integer copy', () => {
    const variant = `#include <iostream>
#include <optional>
void show(int n) {
    int width(n);
    std::optional<int> payload{width};
    if (payload.has_value()) {
        std::cout << payload.value_or(-1) << ":" << payload.value() << std::endl;
    }
}
int main() { show(5); }`;
    const python = translator.translate(variant, from, 'python');
    assert.ok(python.includes('width = n\n    payload = width'));
    assert.ok(
      python.includes('if True:\n        print(f"{payload}:{payload}")')
    );
  });

  it('rejects conversions, mutation and side effects anywhere in a function', () => {
    for (const [before, after] of [
      ['int dimension', 'long dimension'],
      ['<int>', '<unsigned>'],
      ['displaySize(dimension)', 'displaySize(dimension); dimension = 3'],
      ['displaySize(dimension)', 'displaySize(dimension); leak(displaySize)'],
      ['displaySize.value()', 'displaySize.value_or(side_effect())'],
      ['report(copy, 3);', 'unsigned n = -1; report(copy, n);'],
    ]) {
      assert.throws(
        () =>
          translator.translate(bound.replace(before, after), from, 'python'),
        /cpp-(?:direct-initialization|template-type)/u,
        after
      );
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
