import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { checkEquivalence, createTranslator } from '../src/index.js';
import scripts from '../../rust/tests/fixtures/sqlite-actions.json' with { type: 'json' };

const translator = createTranslator();
const sourceOf = (id) =>
  readFileSync(
    new URL(`../../examples/programs/${id}.js`, import.meta.url),
    'utf8'
  );
function execute(input) {
  return execFileSync(
    'python3',
    [
      '-c',
      `import sqlite3,sys
db=sqlite3.connect(':memory:')
for line in sys.stdin:
    for row in db.execute(line):
        print(*row)
assert not db.in_transaction
assert not list(db.execute("SELECT name FROM sqlite_temp_master"))
`,
    ],
    { input, encoding: 'utf8' }
  );
}
const expected = {
  stack: '2\n2\n1\n0\n',
  'queue-definition': '1\n1\n2\n0\n',
  'associative-array-creation': '2\n3\n',
  'associative-array-iteration': 'amber 1\nblue 2\nred 3\n',
  'string-length': '4\n0\n',
  'string-comparison': '1\n-1\n0\n1\n',
  substring: '😀é\na😀\n\n',
  'library-member-resolution': '4\n3\n3\n',
};
describe('SQLite actions', () => {
  for (const [id, sql] of Object.entries(scripts)) {
    it(`lifts and runs ${id} in SQLite`, () => {
      const checked = checkEquivalence(translator, {
        from: 'javascript',
        to: 'sql',
        source: sourceOf(id),
      });
      assert.ok(checked.equivalent, JSON.stringify(checked.differences));
      assert.equal(checked.translation, sql);
      assert.equal(execute(sql), expected[id]);
    });
  }
  it('preserves escaped Unicode keys, percent signs and signed values', () => {
    const source = sourceOf('associative-array-iteration')
      .replace("'red', 3", '"𐀀%s\'s", -73')
      .replace("'blue'", "''");
    const checked = checkEquivalence(translator, {
      from: 'javascript',
      to: 'sql',
      source,
    });
    assert.ok(checked.equivalent);
    assert.equal(execute(checked.translation), "amber 1\n 2\n𐀀%s's -73\n");
  });
  it('rejects invalid occupancy, tampered repeats and mixed scripts', () => {
    for (const [id, before, after] of [
      ['stack', 'INSERT INTO stack_stack VALUES ( 1 ) ;', ''],
      ['stack', 'max ( rowid )', 'min ( rowid )'],
      ['stack', 'FROM stack_stack )', 'FROM stack_other )'],
      ['queue-definition', 'RETURNING value', 'RETURNING 0'],
      ['associative-array-creation', "key = 'blue'", "key = 'absent'"],
      ['associative-array-iteration', 'ORDER BY v_key', 'ORDER BY value'],
      ['string-comparison', "'😀' <", "'b' <"],
      ['substring', 'max ( 0 , 1 ) +', 'max ( 0 , 2 ) +'],
      ['library-member-resolution', '65535', '65534'],
      ['string-length', 'SAVEPOINT', 'SELECT 1;\nSAVEPOINT'],
      ['stack', 'RELEASE ut_script;', 'RELEASE ut_script;\nSELECT 1;'],
    ]) {
      const changed = scripts[id].replace(before, after);
      assert.notEqual(changed, scripts[id]);
      assert.throws(() => translator.toMeta(changed, 'sql'));
    }
    for (const source of [
      sourceOf('stack').replace('stackPush(stack, 2);', ''),
      sourceOf('associative-array-creation').replace(
        "mapGet(colors, 'blue')",
        "mapGet(colors, 'absent')"
      ),
    ]) {
      assert.throws(() => translator.translate(source, 'javascript', 'sql'));
    }
  });
});
