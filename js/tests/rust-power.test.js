import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator, checkEquivalence } from '../src/index.js';

const translator = createTranslator();
const source = [
  'x = 3',
  'y = 2.5',
  'print(x ** 2)',
  'print(x ** 2.5)',
  'print(y ** 2)',
  'print(y ** 2.5)',
  'print((2 + 3) ** (2 + 1))',
  'print(2 ** -2)',
  'print((2 ** 3) ** 2)',
  'print(2 ** 3 ** 2)',
  '',
].join('\n');
for (const to of ['rust', 'rattle']) {
  it(`reads typed power calls in ${to}`, () => {
    const result = checkEquivalence(translator, { source, from: 'python', to });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    for (const expected of [
      '(x as i64).pow(2 as u32)',
      '(x as f64).powf(2.5 as f64)',
      '((2 + 3) as f64).powf((2 + 1) as f64)',
    ]) {
      assert.ok(result.translation.includes(expected), expected);
    }
    const changed = result.translation.replace(
      'pow(2 as u32)',
      'pow(4 as u32)'
    );
    assert.equal(
      checkEquivalence(translator, {
        source,
        from: 'python',
        to,
        translation: changed,
      }).equivalent,
      false
    );
  });
  it(`requires exact numeric casts on power calls in ${to}`, () => {
    const program = (value) =>
      `fn main() { let x: i64 = 3; println!("{}", ${value}); }`;
    for (const value of [
      '(x as f64).pow(2 as u32)',
      '(x as i64).pow(-1 as u32)',
      '(x as i64).pow(4294967296 as u32)',
      '(x as f64).powf(2.5 as f32)',
      '(x as i64).pow(2 as u32, 3 as u32)',
      '(x + 1 as f64).powf(2.5 as f64)',
    ]) {
      assert.throws(
        () => translator.toMeta(program(value), to),
        /Invalid Rust power/u,
        value
      );
    }
    const value = translator.toMeta(program('x.pow(2)'), to).main.statements[1]
      .value;
    assert.equal(value.kind, 'Call');
    assert.equal(value.callee, 'x.pow');
  });
}
