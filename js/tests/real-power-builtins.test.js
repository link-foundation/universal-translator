import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator, checkEquivalence } from '../src/index.js';

const translator = createTranslator();
const source = [
  'x = 3',
  'y = 2.5',
  'print(x ** 2.5)',
  'print(y ** 2)',
  'print(y ** 2.5)',
  '',
].join('\n');

for (const [to, callee, cast, exponent] of [
  ['blood', 'std.f64.pow(', 'x.to_f64()', '2.5f64'],
  ['kova', 'math::pow(', 'f64(x)', 'f64(2.5)'],
  ['zig', 'std.math.pow(f64, ', '@as(f64, @floatFromInt(x))', '2.5'],
]) {
  it(`reads typed real powers in ${to}`, () => {
    const options = { source, from: 'python', to };
    const result = checkEquivalence(translator, options);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const { translation } = result;
    assert.ok(translation.includes(`${callee + cast}, ${exponent})`));
    const call = `${callee}y, ${exponent})`;
    const changed = translation.replace(call, call.replace('2.5', '3.5'));
    assert.notEqual(changed, translation);
    assert.equal(
      checkEquivalence(translator, { ...options, translation: changed })
        .equivalent,
      false
    );
    if (to === 'kova') {
      assert.throws(
        () =>
          translator.toMeta(translation.replace('import std::math', ''), to),
        /Expected import std::math/u
      );
    }
    if (to === 'zig') {
      for (const prefix of ['std.math.pow(f32, ', 'std.math.pow(']) {
        assert.throws(
          () => translator.toMeta(translation.replace(callee, prefix), to),
          /Expected std\.math\.pow/u
        );
      }
    }
  });
}

it('imports Kova math for standalone real power functions', () => {
  const result = checkEquivalence(translator, {
    source: 'def power(x: float) -> float:\n    return x ** 2.5\n',
    from: 'python',
    to: 'kova',
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  assert.ok(result.translation.includes('import std::math\n'));
});
