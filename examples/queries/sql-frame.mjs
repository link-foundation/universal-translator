// Run with Node 24+. An application embeds individual statements into
// a SQLite script by allocating one row for the current scope. Columns
// are supplied by the caller. Array indices must be in bounds.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { translateFragment } from '../../js/src/index.js';

const db = new DatabaseSync(':memory:');
try {
  db.exec(`
    CREATE TEMP TABLE ut_frame (measurements, itemCount, i, total);
    INSERT INTO ut_frame (i, total) VALUES (1, 0);
    CREATE TEMP TABLE ut_output (line);
    CREATE TEMP TABLE ut_return (value);`);
  function invoke(statements) {
    db.exec('DELETE FROM ut_return');
    const read = db.prepare('SELECT value FROM ut_return');
    for (const source of statements) {
      const sql = translateFragment(source, 'javascript', 'sql');
      assert.equal(
        translateFragment(sql, 'sql', 'javascript'),
        translateFragment(source, 'javascript', 'javascript')
      );
      db.exec(sql);
      const returned = read.get();
      if (returned) {
        return returned.value;
      }
    }
    throw new Error('Expected a return');
  }
  assert.equal(
    invoke([
      'const measurements = [1.0, 2.5];',
      'const itemCount = measurements.length;',
      'measurements[i] = measurements[i] + 2.75;',
      'total += measurements[i];',
      'console.log(total);',
      'console.log(itemCount === 2);',
      'return total;',
      'total = 99;',
    ]),
    5.25
  );
  assert.equal(invoke(['return;', 'total = 0;']), null);
  const row = db.prepare('SELECT * FROM ut_frame').get();
  assert.deepEqual(JSON.parse(row.measurements), [1, 5.25]);
  assert.equal(row.itemCount, 2);
  assert.equal(row.total, 5.25);
  assert.deepEqual(
    db
      .prepare('SELECT line FROM ut_output ORDER BY rowid')
      .all()
      .map((r) => r.line),
    [5.25, 'true']
  );
  console.log(
    'SQLite verified frame updates, ordered output and both early returns.'
  );
} finally {
  db.close();
}
