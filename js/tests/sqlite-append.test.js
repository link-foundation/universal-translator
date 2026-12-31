import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { checkEquivalence, createTranslator } from '../src/index.js';
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { translationOnly } from './translation-only.js';
import records from '../../examples/rosetta/7796.json' with { type: 'json' };

const t = createTranslator();

function verify({ source, runs }) {
  const result = checkEquivalence(t, { source, from: 'javascript', to: 'sql' });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const sql = result.translation;
  assert.match(sql, /ut_append_file\(/u);
  const reverse = checkEquivalence(t, {
    source: sql,
    from: 'sql',
    to: 'javascript',
  });
  assert.ok(reverse.equivalent, JSON.stringify(reverse.differences));
  const back = reverse.translation;
  if (!translationOnly) {
    const observe = fixtureObserver();
    assertBehavior(observe, sql, 'sql', runs);
    assertBehavior(observe, back, 'javascript', runs);
  }
  return sql;
}

it('appends UTF-8 bytes in order without truncating an existing file', () => {
  const source = `import { appendFile } from './common-library.mjs';
appendFile("notes.txt", "été");
appendFile("notes.txt", "\\n");`;
  verify({
    source,
    runs: ['', 'prefix'].map((prefix) => ({
      files: prefix ? { 'notes.txt': prefix } : {},
      written: { 'notes.txt': `${prefix}été\n` },
      stdout: '',
    })),
  });
});

it('keeps record formatting, writes, append and the last line in order', () => {
  const sql = verify(records);
  assert.match(sql, /json_array_length\(v_records\) - 1/u);
  for (const edit of [
    sql.replace("ut_append_file('passwd'", "ut_append_file('other'"),
    sql.replace(
      'json_array_length(v_records) - 1',
      'json_array_length(v_records) - 2'
    ),
  ]) {
    assert.notEqual(edit, sql);
    assert.throws(() => t.translate(edit, 'sql', 'javascript'));
  }
});

it('requires proof of a nonempty input before indexing the last line', () => {
  const source = `import { appendFile, writeFile, readFileLines } from './common-library.mjs';
appendFile("a", "data");
writeFile("a", "");
const rows = readFileLines("a");
console.log(rows[rows.length - 1]);`;
  assert.throws(() => t.translate(source, 'javascript', 'sql'));
  assert.throws(() =>
    t.translate(
      source.replace('appendFile("a", "data");\nwriteFile', 'appendFile'),
      'javascript',
      'sql'
    )
  );
  verify({
    source: source.replace('writeFile("a", "");', 'writeFile("a", "\\n");'),
    runs: [{ files: {}, written: { a: '\n' }, stdout: '\n' }],
  });
});

it('does not substitute effectful arguments into a repeated field', () => {
  const source = `import { appendFile, readLine } from './common-library.mjs';
function twice(value) {
  return \`\${value},\${value}\\n\`;
}
appendFile("a", twice(readLine()));`;
  assert.throws(
    () => t.translate(source, 'javascript', 'sql'),
    /file-append: The SQLite stream planner/u
  );
});
