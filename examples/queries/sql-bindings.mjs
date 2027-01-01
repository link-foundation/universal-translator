// Run with Node 24 or newer. A fragment refers to functions supplied
// by the caller. Only these named scalar functions are available.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { translateFragment } from '../../js/src/index.js';

const functions = new Map([
  ['add', (x, y) => x + y],
  ['scale', (x) => 2 * x],
  ['Scale', (x) => 3 * x],
  ['toCelsius', (x) => ((x - 32) * 5) / 9],
  ['repeat', (x, n) => x.repeat(n)],
  ['abs', (x) => `value ${x}`],
]);

const db = new DatabaseSync(':memory:');
try {
  db.function('ut_call', { varargs: true, directOnly: true }, (id, ...args) => {
    const fn = functions.get(id);
    if (!fn || args.length !== fn.length) {
      throw new Error(`Unknown function or wrong arity for ${id}`);
    }
    return fn(...args);
  });
  function project(source) {
    const sql = translateFragment(source, 'javascript', 'sql').trim();
    const js = translateFragment(sql, 'sql', 'javascript');
    assert.equal(js, translateFragment(source, 'javascript', 'javascript'));
    const query = `WITH input("value") AS (VALUES (7)) SELECT ${sql} AS result FROM input`;
    return db.prepare(query).get().result;
  }
  assert.equal(project('add(scale(value), Scale(value))'), 35);
  assert.equal(project('toCelsius(77)'), 25);
  assert.equal(project('repeat("😀", 2)'), '😀😀');
  assert.equal(project('abs(-3)'), 'value -3');
  assert.equal(project('Math.abs(-3)'), 3);
  assert.throws(() => project('add(1)'), /wrong arity/u);
  assert.throws(() => project('unknown(1)'), /Unknown function/u);
  console.log(
    'SQLite checked five projections and rejected two invalid calls.'
  );
} finally {
  db.close();
}
