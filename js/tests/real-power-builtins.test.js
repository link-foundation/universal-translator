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

for (const to of ['python@2', 'bash', 'llvm', 'sql']) {
  it(`preserves both groupings of nested powers in ${to}`, () => {
    const source = [
      'console.log(5 ** 3 ** 2);',
      'console.log((5 ** 3) ** 2);',
      'console.log(5 ** (3 ** 2));',
    ].join('\n');
    const report = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    const recovered = translator.translate(
      report.translation,
      to,
      'javascript'
    );
    assert.equal(
      recovered.trim(),
      source.replace('5 ** (3 ** 2)', '5 ** 3 ** 2')
    );
  });
}

it('rejects an unsafe inner or outer exponent in a closed expression', () => {
  for (const target of ['bash', 'sql']) {
    for (const expr of ['2 ** 8 ** 2', '0 ** 2 ** 54']) {
      assert.throws(() =>
        translator.translate(`console.log(${expr});`, 'javascript', target)
      );
    }
  }
  for (const expr of [
    'pow(2, 3)',
    'CAST(pow(2, -1) AS INTEGER)',
    'CAST(pow(2, 54) AS INTEGER)',
  ]) {
    assert.throws(() => translator.toMeta(`SELECT ${expr};`, 'sql'));
  }
});
