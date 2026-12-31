// A projection fragment gets its columns from the surrounding SQL query.
// Compare both the returned values and the form read back by the translator.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createTranslator } from '../../js/src/index.js';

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
