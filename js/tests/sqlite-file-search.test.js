import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';
import reverse from '../../examples/rosetta/8931.json' with { type: 'json' };
import rotations from '../../examples/rosetta/12469.json' with { type: 'json' };
import alternate from '../../examples/rosetta/13292.json' with { type: 'json' };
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

it('requires an unconditional pair stride under an immutable scalar length', () => {
  const prefix = source.slice(
    0,
    source.indexOf('  if (ut_scalar_length(word)')
  );
  const input = `${prefix}  let count = ut_scalar_length(word);
  let pos = 0;
  while (pos < count) {
    console.log(ut_scalar_at(word, pos));
    pos = pos + 2;
  }
}
`;
  assert.match(sql(input), /ut_scalar_length/u);
  for (const [before, after] of [
    ['pos = 0', 'pos = -1'],
    ['pos = pos + 2', 'pos = pos + 0'],
    ['pos = pos + 2', 'if (pos > 0) { pos = pos + 2; }'],
    ['pos = pos + 2', 'pos = 0; pos = pos + 2'],
    ['pos = pos + 2', 'count = count + 2; pos = pos + 2'],
  ]) {
    const invalid = input.replace(before, after);
    assert.throws(() => sql(invalid));
  }
});

it('proves a stable inline length and progress or exit in every branch', () => {
  for (const { source: input } of [rotations, alternate]) {
    assert.match(sql(input), /ut_integer_divide/u);
  }
  for (const [task, before, after] of [
    [rotations, 'offset = n;', 'offset = 1;'],
    [rotations, 'offset++;', 'offset = 1; offset++;'],
    [rotations, 'offset++;', 'valid = 1;'],
    [alternate, 'i += 2;', 'word += "a"; i += 2;'],
  ]) {
    const invalid = task.source
      .replace('const word =', 'let word =')
      .replace(before, after);
    assert.ok(invalid.includes(after));
    assert.throws(() => sql(invalid));
  }
});

it('requires a single decrement from the last scalar through zero', () => {
  assert.match(sql(reverse.source), /ut_scalar_at/u);
  for (const [before, after] of [
    ['length(word) - 1', 'length(word) + 1'],
    ['i >= 0', 'i >= -1'],
    ['i--', 'i++'],
    ['candidate +=', 'i = 1; candidate +='],
  ]) {
    const invalid = reverse.source.replace(before, after);
    assert.notEqual(invalid, reverse.source);
    assert.throws(() => sql(invalid));
  }
});
