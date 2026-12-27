import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';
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

it('sorts a writable copy when the caller supplies array literals', () => {
  assert.match(ada(heap.source), /A : Integer_Array := Initial_A;/u);
});

it('retains signed computed exponents and the empty product', () => {
  const output = ada(power.source);
  assert.match(output, /ut_integer_power\s*\(Factor, Degree\)/iu);
  assert.match(output, /Product : Long_Float := 1\.0;/u);
});
