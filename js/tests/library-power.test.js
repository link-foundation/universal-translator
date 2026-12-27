import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();
const from = 'javascript';
for (const to of [
  'c',
  'cpp',
  'objc',
  'java',
  'go',
  'nim',
  'swift',
  'csharp',
  'kotlin',
  'scala',
  'dart',
  'pascal',
  'gml',
  'javascript@es5',
  'elixir',
  'rust',
]) {
  it(`preserves integer and real powers in ${to}`, () => {
    for (const expression of ['7 ** 2', '7.5 ** 2', '7 ** 2.5', '7.5 ** 2.5']) {
      const source = `console.log(${expression});`;
      const result = checkEquivalence(translator, { source, from, to });
      assert.ok(result.equivalent, result.translation);
    }
  });
}

it('writes nested Pascal real powers as Math calls', () => {
  const source = 'console.log(2.5 ** (3.25 ** 0.5));';
  const result = checkEquivalence(translator, { source, from, to: 'pascal' });
  assert.ok(result.equivalent, result.translation);
  assert.ok(result.translation.includes('uses Math;'));
  assert.ok(result.translation.includes('power(2.5, power(3.25, 0.5))'));
});

it('leaves an unrelated or shadowed power call alone', () => {
  const arity = translator.toMeta('console.log(Math.pow(2));', from);
  assert.equal(arity.main.statements[0].value.kind, 'Call');
  const local = translator.toMeta(
    'function f(Math){return Math.pow(2,3);}',
    from
  );
  assert.equal(local.functions[0].body.statements[0].value.kind, 'Call');
  const standard = translator.toMeta('console.log(Math.pow(2, 3));', from);
  assert.equal(standard.main.statements[0].value.operator, 'power');
});

it('retains the integer helper when a call supplies a negative exponent', () => {
  const program = translator.translate('console.log(7 ** 2);', from, 'c');
  assert.match(program, /ut_integer_power\(7, 2\)/u);
  const source = program.replace('(7, 2)', '(7, -2)');
  const restored = translator.toMeta(source, 'c');
  assert.equal(restored.functions.length, 1);
  assert.equal(restored.main.statements[0].value.kind, 'Call');
});

it('rejects out of range Rust integer exponents before an as u32 cast', () => {
  assert.throws(
    () => translator.translate('console.log(2 ** 4294967296);', from, 'rust'),
    /must fit u32/u
  );
});
