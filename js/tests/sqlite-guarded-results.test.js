import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();
const { source, sources } = JSON.parse(
  readFileSync(
    new URL('../../examples/rosetta/5187.json', import.meta.url),
    'utf8'
  )
);

it('preserves ordered guard branches in calls interpolated into text', () => {
  for (const [from, input] of [
    ['javascript', source],
    ['rust', sources.rust],
  ]) {
    const result = checkEquivalence(translator, {
      source: input,
      from,
      to: 'sql',
    });
    assert.ok(result.equivalent);
    assert.match(result.translation, /v_utleafresult5/u);
    assert.match(result.translation, /json_extract\(v_utarg0,/u);
    assert.match(result.translation, /json_extract\(v_utarg1,/u);
  }
});

it('checks the entire input table and prevents capture of generated bindings', () => {
  for (const changed of [
    source.replace('holidays(2076, 2)', 'holidays(2077, 2)'),
    source.replace('holidays(2076, 2)', 'holidays(2076, 3)'),
    source.replaceAll('year', 'utleafinput1'),
    source.replace('return 300 + day', 'return 300 + year'),
  ]) {
    assert.notEqual(changed, source);
    assert.throws(() =>
      translator.translate(changed, 'javascript', 'sql', { allOrNothing: true })
    );
  }
});
