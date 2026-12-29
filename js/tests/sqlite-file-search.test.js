import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';
import task from '../../examples/rosetta/13402.json' with { type: 'json' };

const translator = createTranslator();
const source = task.source;
const sql = (input) => translator.translate(input, 'javascript', 'sql');

it('preserves lower bounds and short-circuited probes of a line vector', () => {
  const query = sql(source);
  assert.match(query, /ut_integer_divide/u);
  const text = translator.translate(query, 'sql', 'javascript');
  assert.match(text, /ut_scalar_compare/u);
});

it('requires shrinking bounds and a guarded final probe of the same array', () => {
  for (const [before, after] of [
    ['candidateLow = 0', 'candidateLow = -1'],
    ['candidateHigh = size', 'candidateHigh = size + 1'],
    ['candidateHigh = candidateMid;', 'candidateHigh = candidateMid + 1;'],
    ['candidateLow = candidateMid + 1;', 'candidateLow = candidateMid;'],
    ['candidateLow < size &&', 'candidateLow <= size &&'],
    ['candidateLow < size &&', 'candidateLow < size ||'],
    ['candidateLow + candidateHigh', 'candidateHigh + candidateHigh'],
    ['words[candidateMid]', 'words[candidateHigh]'],
    [
      '} else {\n          candidateHigh',
      '} else {\n          candidateLow = 0; candidateHigh',
    ],
  ]) {
    const invalid = source.replace(before, after);
    assert.notEqual(invalid, source);
    assert.throws(() => sql(invalid));
  }
});
