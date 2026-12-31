// A projection fragment gets its columns from the surrounding SQL query.
// Compare both the returned values and the form read back by the translator.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createTranslator } from '../../js/src/index.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';

const translator = createTranslator();
const expressions = [
  ['42', 42],
  ['"O\'Reilly"', "O'Reilly"],
  ['limit + 1', 5],
  ['(count + 2) * 3', 21],
  ['number !== 1', 1],
  ['value % 2 === 0', 1],
  ['number <= 1', 0],
  ['Math.trunc(number / 2)', 3],
  ['number - (count - 1)', 3],
  ['number > 1 && count > 3', 1],
  ['!enabled', 1],
  ['-number', -7],
  ['true', 1],
  ['3.5', 3.5],
  ['3.0 / 2', 1.5],
  ['count * 9.0 / 5', 9],
  ['[1.0, 2.5]', [1, 2.5]],
  ['[31, 41, 59, 26, 53]', [31, 41, 59, 26, 53]],
  ['measurements[0] + 2.75', 4.25],
  ['numbers[index + 1]', 9],
  ['numbers.length', 3],
  ['Math.abs(value - 10)', 2],
  ['Math.abs(numbers[0])', 3],
];
const projections = expressions.map(([source]) => {
  const sql = translator.translateFragment(source, 'javascript', 'sql').trim();
  const back = translator.translateFragment(sql, 'sql', 'javascript');
  assert.equal(
    back,
    translator.translateFragment(source, 'javascript', 'javascript'),
    sql
  );
  console.log(source, '=>', sql);
  return sql;
});
const query = `WITH input("limit", "count", "number", "value", "enabled", "measurements", "numbers", "index")
AS (VALUES (4, 5, 7, 8, 0, '[1.5, 2.5]', '[-3, 6, 9]', 1))
SELECT json_array(${projections.join(', ')}) FROM input;`;
const output = execFileSync('sqlite3', ['-batch', '-bail', ':memory:', query], {
  encoding: 'utf8',
});
assert.deepEqual(
  JSON.parse(output),
  expressions.map(([, expected]) => expected)
);
console.log(expressions.length, 'native SQLite projections matched');

// Load the same SQLite extension as the full-program runner. The input
// column includes U+0000, where SQLite's builtin length would stop.
const textCases = [
  ['ut_scalar_length("word")', 5],
  ['ut_utf16_length("word")', 6],
  ['ut_scalar_at("word", 1)', '😀'],
  ['ut_scalar_at("word", 7)', ''],
  ['ut_scalar_slice("word", -1, 2)', 'a😀'],
  ['ut_scalar_slice("word", 4, 2)', ''],
  ['ut_scalar_slice("word", 3, 8)', 'é'],
  ["ut_compare('😀', '')", 1],
  ["ut_compare('cat', 'catalog')", -1],
  ['ut_compare("word", "word")', 0],
  [
    `ut_join('Item ', ("index" + 1), ': ', ut_scalar_at("word", 1))`,
    'Item 2: 😀',
  ],
  [`ut_scalar_length(ut_join("word", '!'))`, 6],
];
const textQueries = textCases.map(([expression]) => {
  const js = translator.translateFragment(expression, 'sql', 'javascript');
  const sql = translator.translateFragment(js, 'javascript', 'sql').trim();
  assert.equal(sql, expression);
  return sql;
});
const input = `WITH input("word", "index")
AS (VALUES ('a😀' || char(0) || 'é', 1))
SELECT json_array(${textQueries.join(', ')}) FROM input;`;
assertBehavior(observeProgram, input, 'sql', [
  { stdout: `${JSON.stringify(textCases.map(([, value]) => value))}\n` },
]);
console.log(textCases.length, 'SQLite extension projections matched');
