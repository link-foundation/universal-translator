// Node 24+. A host supplies collection handles, process input and file
// bindings for individually translated expressions. No filesystem access.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as library from '../../common-library/common-library.mjs';
import { translateFragment } from '../../js/src/index.js';
import { collectionOperations } from '../../js/src/meta/collections.js';

function collections(db) {
  const handles = new Map();
  const options = { directOnly: true, varargs: true };
  db.function('ut_collection', options, (op, ...args) => {
    const spec = collectionOperations.get(op);
    if (!spec || args.length !== spec.arity) {
      throw new Error('Unknown collection operation or wrong arity');
    }
    const name = op.replace(/-([a-z])/gu, (_, c) => c.toUpperCase());
    if (!spec.access) {
      const id = handles.size + 1;
      handles.set(id, { kind: spec.result, value: library[name]() });
      return id;
    }
    const handle = handles.get(args[0]);
    if (!handle || !op.startsWith(`${handle.kind}-`)) {
      throw new Error('Wrong collection handle');
    }
    if (spec.key && typeof args[1] !== 'string') {
      throw new TypeError('Expected a text key');
    }
    const result = library[name](handle.value, ...args.slice(1));
    switch (spec.result) {
      case 'nothing':
        return null;
      case 'array<text>':
        return JSON.stringify(result);
      case 'boolean':
        return Number(result);
      default:
        return result;
    }
  });
}

function inputs(db) {
  const direct = { directOnly: true };
  const lines = ['a', 'b'];
  const files = new Map();
  function read(path) {
    if (!files.has(path)) {
      throw new Error('Unknown input');
    }
    return files.get(path);
  }
  db.function('ut_read_line', direct, () => lines.shift() ?? '');
  db.function('ut_arguments', direct, () =>
    JSON.stringify(['first', 'second'])
  );
  db.function('ut_write_file', direct, (path, contents) => {
    files.set(path, contents);
    return null;
  });
  db.function('ut_read_file', direct, read);
  db.function('ut_read_file_lines', direct, (path) => {
    const values = read(path).split(/\r?\n/u);
    if (values.at(-1) === '') {
      values.pop();
    }
    return JSON.stringify(values);
  });
  db.function('ut_scalar_characters', direct, (word) =>
    JSON.stringify([...word])
  );
  db.function('ut_array_fill', direct, (length, value) => {
    if (!Number.isSafeInteger(length) || length < 0 || length > 1024) {
      throw new RangeError('Invalid array length in example');
    }
    return JSON.stringify(Array(length).fill(value));
  });
  db.function('ut_join', { ...direct, varargs: true }, (...parts) =>
    parts.join('')
  );
}

const db = new DatabaseSync(':memory:');
try {
  collections(db);
  inputs(db);
  // One projection per query over a single input row. Sibling expressions
  // in a SELECT list have no guaranteed evaluation order.
  function project(expression, items = 0) {
    const js = translateFragment(expression, 'sql', 'javascript');
    const sql = translateFragment(js, 'javascript', 'sql').trim();
    assert.equal(sql, expression);
    const input = 'WITH input("items","word","contents") AS (VALUES (?, ?, ?))';
    return db
      .prepare(`${input} SELECT ${sql} AS result FROM input`)
      .get(items, 'a😀', 'first\r\nsecond\n').result;
  }
  const map = project("ut_collection('map-create')");
  assert.equal(
    project(`ut_collection('map-set', "items", 'a😀', 12)`, map),
    null
  );
  assert.equal(project(`ut_collection('map-has', "items", "word")`, map), 1);
  assert.equal(project(`ut_collection('map-keys', "items")`, map), '["a😀"]');
  assert.equal(project(`ut_collection('map-size', "items")`, map), 1);
  assert.equal(
    project(
      `ut_join("word", ' ', ut_collection('map-get', "items", "word"))`,
      map
    ),
    'a😀 12'
  );
  for (const [kind, add, remove, first] of [
    ['stack', 'push', 'pop', 23],
    ['queue', 'enqueue', 'dequeue', 12],
  ]) {
    const items = project(`ut_collection('${kind}-create')`);
    for (const value of [12, 23]) {
      assert.equal(
        project(`ut_collection('${kind}-${add}', "items", ${value})`, items),
        null
      );
    }
    assert.equal(project(`ut_collection('${kind}-size', "items")`, items), 2);
    assert.equal(
      project(`ut_collection('${kind}-peek', "items")`, items),
      first
    );
    assert.equal(
      project(`ut_collection('${kind}-${remove}', "items")`, items),
      first
    );
    assert.throws(
      () => project(`ut_collection('${kind}-peek', "items")`, map),
      /Wrong collection/u
    );
  }
  assert.equal(project('ut_scalar_characters("word")'), '["a","😀"]');
  assert.equal(project('ut_array_fill(3, 0)'), '[0,0,0]');
  assert.throws(
    () => project('ut_array_fill(1025, 0)'),
    /Invalid array length/u
  );
  assert.equal(project('ut_arguments()'), '["first","second"]');
  assert.equal(project('ut_read_line()'), 'a');
  assert.equal(project('ut_read_line()'), 'b');
  assert.equal(project(`ut_write_file('demo', "contents")`), null);
  assert.equal(project("ut_read_file('demo')"), 'first\r\nsecond\n');
  assert.equal(project("ut_read_file_lines('demo')"), '["first","second"]');
  assert.throws(() => project("ut_read_file('missing')"), /Unknown input/u);
  console.log(
    'SQLite verified collections, scalar arrays, arguments and in-memory I/O.'
  );
} finally {
  db.close();
}
