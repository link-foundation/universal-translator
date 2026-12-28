import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';
import constants from '../../examples/rosetta/1200.json' with { type: 'json' };
import bits from '../../examples/rosetta/2330.json' with { type: 'json' };
import tour from '../../examples/rosetta/21137.json' with { type: 'json' };
import heap from '../../examples/rosetta/2337.json' with { type: 'json' };
import power from '../../examples/rosetta/10023.json' with { type: 'json' };

const translator = createTranslator();

function ada(source) {
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'ada',
    options: { mode: 'literal' },
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  return result.translation;
}

it('keeps tests against a literal dynamic on either side of a comparison', () => {
  for (const source of [
    constants.source,
    constants.source.replace('x < 0', '0 > x'),
  ]) {
    assert.match(ada(source), /X := Ut_Input_integer \(0 - 2750\);/u);
  }
});

it('sorts a writable copy when the caller supplies array literals', () => {
  assert.match(ada(heap.source), /A : Integer_Array := Initial_A;/u);
});

it('retains signed computed exponents and the empty product', () => {
  const output = ada(power.source);
  assert.match(output, /ut_integer_power\s*\(Factor, Degree\)/iu);
  assert.match(output, /Product : Long_Float := 1\.0;/u);
});

it('keeps Boolean negation and integer candidate comparisons dynamic', () => {
  assert.match(ada(bits.source), /On := Ut_Input_boolean \(True\);/u);
  assert.match(ada(tour.source), /Viaa := Ut_Input_integer \(Cb \+ 13001\);/u);
});

it('avoids collisions with Ada input functions ignoring case', () => {
  const output = ada(
    'const ut_input_boolean = true; console.log(!ut_input_boolean);'
  );
  assert.match(output, /Ut_Input_Boolean := Ut_Input2_boolean \(True\);/u);
});
