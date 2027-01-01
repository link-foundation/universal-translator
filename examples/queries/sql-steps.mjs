// Run with Node 24+. Each invocation uses a fresh connection. Only install
// trusted, generated SQL in it. The host provides the enclosing frame and a
// fixed set of pure callbacks. A pulse executes one statement or branch.
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { translateFragment } from '../../js/src/index.js';

export function execute(
  sql,
  frame,
  {
    entry,
    args = [],
    call,
    collection,
    output = [],
    budget = { steps: 100000 },
  } = {}
) {
  const bind = (value) => (Number.isSafeInteger(value) ? BigInt(value) : value);
  const db = new DatabaseSync(':memory:', {
    enableDoubleQuotedStringLiterals: false,
  });
  try {
    const names = Object.keys(frame);
    assert.ok(
      names.length &&
        names.every((key) => /^[a-zA-Z_][a-zA-Z_0-9]*$/u.test(key))
    );
    db.exec(`CREATE TEMP TABLE ut_frame (${names.map((key) => `"${key}"`).join(', ')});
  CREATE TEMP TABLE ut_output(line);
  CREATE TEMP TABLE ut_return(value);`);
    db.prepare(
      `INSERT INTO ut_frame VALUES (${names.map(() => '?').join(', ')})`
    ).run(...Object.values(frame).map(bind));
    const direct = { directOnly: true };
    db.function('ut_join', { ...direct, varargs: true }, (...parts) =>
      parts.join('')
    );
    db.function('ut_scalar_length', direct, (text) => [...text].length);
    db.function('ut_scalar_at', direct, (text, index) => [...text][index]);
    db.function('ut_scalar_slice', direct, (text, start, end) =>
      [...text].slice(Math.max(0, start), Math.max(0, end)).join('')
    );
    db.function('ut_compare', direct, (a, b) =>
      Buffer.compare(Buffer.from(a), Buffer.from(b))
    );
    if (collection) {
      db.function('ut_collection', { ...direct, varargs: true }, (...parts) =>
        bind(collection(...parts))
      );
    }
    if (call) {
      db.function('ut_call', { ...direct, varargs: true }, (...parts) =>
        bind(call(...parts))
      );
    }
    db.exec(sql);
    if (entry) {
      assert.match(entry, /^[a-zA-Z_][a-zA-Z_0-9]*$/u);
      db.prepare(
        `INSERT INTO "ut_fn_${entry}" VALUES (${args.map(() => '?').join(', ')})`
      ).run(...args.map(bind));
    }
    const read = db.prepare('SELECT line FROM ut_output ORDER BY rowid');
    const clear = db.prepare('DELETE FROM ut_output');
    const pulse = db.prepare("UPDATE ut_run SET tick=tick+1 WHERE pc <> ''");
    while (pulse.run().changes) {
      if (--budget.steps < 0) {
        throw new RangeError('SQL step limit');
      }
      for (const { line } of read.all()) {
        output.push(line);
      }
      clear.run();
    }
    const returned = db.prepare('SELECT value FROM ut_return').get();
    return {
      returned: Boolean(returned),
      output,
      frame: db.prepare('SELECT * FROM ut_frame').get(),
      result: returned?.value,
    };
  } finally {
    db.close();
  }
}

if (import.meta.main) {
  const sql = (source) => translateFragment(source, 'javascript', 'sql');
  const count = sql(
    'function sumUp(count) { let total = 0; for(let i = 0; i < count; i++) { total += i; } return total; }'
  );
  const frame = { count: null, total: null, i: null };
  assert.equal(
    execute(count, frame, { entry: 'sumUp', args: [2000] }).result,
    1999000
  );
  const search = sql(
    'for (const item of items) { if (item === wanted) { return item; } else { console.log(item); } }'
  );
  const found = execute(search, { item: null, items: '[1,2,3,4]', wanted: 3 });
  assert.equal(found.result, 3);
  assert.deepEqual(found.output, [1, 2]);
  const fizz = sql(
    'while (i < 5) { if (i % 3 === 0) { console.log("Fizz"); } else if (i % 2 === 0) { console.log("Even"); } else { console.log(i); } i++; }'
  );
  assert.deepEqual(execute(fizz, { i: 1 }).output, [1, 'Even', 'Fizz', 'Even']);
  console.log(
    'SQLite executed a function, 2,000 loop iterations, conditional output and an early return.'
  );
}
