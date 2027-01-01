// Check the literal-call fallback when a comparison boundary contains two letters.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';

const translator = createTranslator();
const { source, runs } = JSON.parse(
  readFileSync(
    new URL('../../examples/rosetta/9670.json', import.meta.url),
    'utf8'
  )
);
const altered = source.replace('"a", "z"', '"aa", "z"');
const result = checkEquivalence(translator, {
  source: altered,
  from: 'javascript',
  to: 'sql',
});
assert.ok(result.equivalent, JSON.stringify(result.differences));
const sql = result.translation;
assert.ok(sql.includes("'aa', 'z'"));
const back = translator.translate(sql, 'sql', 'javascript');
assert.ok(back.includes('"aa", "z"'));
// Only the first call changed. A single "a" sorts before the new lower bound.
const expected = [
  {
    stdout: runs[0].stdout.replace('abcdefghijklmnopqrstuvwxyz', 'incomplete'),
  },
];
for (const [input, language] of [
  [altered, 'javascript'],
  [sql, 'sql'],
  [back, 'javascript'],
]) {
  assertBehavior(observeProgram, input, language, expected);
}
console.log(
  'Verified multi-character bounds in JavaScript, SQLite and JavaScript readback'
);
