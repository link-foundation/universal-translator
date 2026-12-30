import { translationOnly } from './translation-only.js';
import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createTranslator } from '../src/index.js';
import { sameMeaning } from '../src/meta/tree.js';
import { nativeExpression } from '../../examples/queries/native-expression.mjs';

const translator = createTranslator();

function continuation(source) {
  const meta = translator.toMeta(source, 'csharp');
  for (const target of ['python', 'csharp', 'english']) {
    const written = translator.fromMeta(meta, target);
    assert.ok(sameMeaning(meta, translator.toMeta(written, target)), written);
  }
  return meta;
}

it('binds each LINQ continuation to the preceding deferred projection', () => {
  const meta = continuation(
    '(from r in rows where r.b > 0 select r.a into n ' +
      'where n > 1 where n < 5 select n + 1 into x ' +
      'select new object[] {x, x + 1}).ToArray();'
  );
  const python =
    '[[x, x + 1] for x in (n + 1 for n in (r.a for r in rows if r.b > 0) if n > 1 if n < 5)]';
  assert.ok(sameMeaning(meta, translator.toMeta(python, 'python')));
});

it('rebinds a reused range name and requires a complete continuation', () => {
  const source = 'from r in rows select r.a into r where r > 1';
  const meta = continuation(`${source} select r;`);
  assert.match(translator.fromMeta(meta, 'csharp'), / into r where r > 1/u);
  const python = '(r for r in (r.a for r in rows) if r > 1)';
  assert.ok(sameMeaning(meta, translator.toMeta(python, 'python')));
  assert.throws(() => translator.toMeta(`${source};`, 'csharp'));
});

it('reuses a range across stages while respecting eager sources and locals', () => {
  const nested = '[r for r in (x + 1 for x in (r.a for r in rows)) if r > 1]';
  const meta = translator.toMeta(nested, 'python');
  const written = translator.fromMeta(meta, 'csharp');
  assert.match(written, / into x select x \+ 1 into r where r > 1/u);
  assert.ok(sameMeaning(meta, translator.toMeta(written, 'csharp')));

  const eager = translator.toMeta(
    '[x for x in [r.a for r in rows] if x > 1]',
    'python'
  );
  const separate = translator.fromMeta(eager, 'csharp');
  assert.match(separate, /\.ToArray\(\) where x > 1/u);
  assert.ok(sameMeaning(eager, translator.toMeta(separate, 'csharp')));

  const local = translator.translate(`r = 1\n${nested}`, 'python', 'csharp');
  assert.doesNotMatch(local, /(?:from|into) r /u);
});

it('keeps SQL unknown predicates and null results distinct through into', () => {
  const sql = 'SELECT a + 1 FROM rows AS r WHERE b > 0;';
  const linq = translator.translate(sql, 'sql', 'csharp');
  const meta = continuation(
    linq.replace(').ToArray()', ' into n select new object[] {n, n}).ToArray()')
  );
  const inner = meta.main.statements[0].expression.source;
  assert.equal(inner.condition.kind, 'SqlTruth');
  assert.equal(inner.projection.kind, 'SqlBinary');
  const { prefix, expression } = nativeExpression(
    translator.fromMeta(meta, 'python')
  );
  if (translationOnly) {
    return;
  }
  const result = execFileSync(
    'python3',
    [
      '-c',
      `${prefix}\nimport json
rows = [{"b": None}, {"b": 1, "a": None}, {"b": 2, "a": 3}]
print(json.dumps(${expression}))`,
    ],
    { encoding: 'utf8' }
  );
  assert.deepEqual(JSON.parse(result), [
    [null, null],
    [4, 4],
  ]);
});

it('binds qualified SQL stars to the visible range before a LINQ continuation', () => {
  const sql = 'SELECT P.* FROM people AS p WHERE p.age IS NOT NULL;';
  const meta = translator.toMeta(sql, 'sql');
  assert.ok(
    sameMeaning(meta, translator.toMeta(sql.replace('P.*', '*'), 'sql'))
  );
  const linq = translator.fromMeta(meta, 'csharp');
  const selection = continuation(
    linq.replace(').ToArray()', ' into p select p["age"]).ToArray()')
  );
  assert.equal(
    selection.main.statements[0].expression.source.projection.name,
    'p'
  );

  const read = (source) =>
    translator.toMeta(source, 'sql').main.statements[0].expression;
  assert.equal(
    read('SELECT "Staff.Today".* FROM people AS "staff.today";').projection
      .kind,
    'Name'
  );
  assert.equal(
    read('SELECT p."*" FROM people AS p;').projection.index.value,
    '*'
  );
  assert.throws(
    () => read('SELECT people.* FROM people AS p;'),
    /Unknown SQL column qualifier people/u
  );
});

it('reads projected fields before testing the next row', () => {
  const source = '[[r.a, r.b] for r in rows if r.a > 0 if r.b < 4]';
  const meta = translator.toMeta(source, 'python');
  for (const target of ['javascript', 'javascript@es6', 'typescript']) {
    const written = translator.fromMeta(meta, target);
    assert.ok(sameMeaning(meta, translator.toMeta(written, target)), written);
    const script = `
      const events = [];
      const rows = [1, 0, 2].map((value, index) => ({
        get a() { events.push('a' + index); return value; },
        get b() { events.push('b' + index); return index + 2; }
      }));
      const result = ${written}
      console.log(JSON.stringify([result, events]));`;
    if (!translationOnly) {
      const output = execFileSync(process.execPath, ['-e', script], {
        encoding: 'utf8',
      });
      assert.deepEqual(JSON.parse(output), [
        [[1, 2]],
        ['a0', 'b0', 'a0', 'b0', 'a1', 'a2', 'b2'],
      ]);
    }
  }
});
