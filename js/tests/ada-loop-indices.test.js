import { expect, it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';
import hash from '../../examples/rosetta/130.json' with { type: 'json' };

it('qualifies an outer Ada loop index compared outside its range', () => {
  const result = checkEquivalence(createTranslator(), {
    source: hash.source,
    from: 'javascript',
    to: 'ada',
    options: { mode: 'literal' },
  });
  expect(result.equivalent).toBe(true);
  expect(result.translation).toContain("Long_Long_Integer'(Pass) /= 2");
  expect(result.translation).toContain("Long_Long_Integer'(Pass) /= 1");
});
