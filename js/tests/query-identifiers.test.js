import { translationOnly } from './translation-only.js';
import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createTranslator } from '../src/index.js';
import { sameMeaning } from '../src/meta/tree.js';

const translator = createTranslator();

it('reads delimited SQLite names and emits equivalent quoted selections', () => {
  const cases = [
    ['SELECT p."*" FROM [where] p WHERE p.[null] IS NULL;', [[7]]],
    ['SELECT key.* FROM [where] key WHERE key.[*] > 2;', [[7, 8, null]]],
    [
      'SELECT [from].[*] FROM [where] [from] WHERE [from].[null] IS NULL;',
      [[7]],
    ],
    ['SELECT `a.b`.`a``b`, `a.b`.`*` FROM `where` AS `A.B`;', [[8, 7]]],
    ['SELECT [p].* FROM [where] AS "p" WHERE p.[*] > 0;', [[7, 8, null]]],
    ['SELECT true."*" FROM [where] AS [true] WHERE true.[*] > 1;', [[7]]],
    ['SELECT false.[*], TRUE FROM [where] AS false;', [[7, 1]]],
  ];
  const queries = cases.flatMap(([source]) => {
    const meta = translator.toMeta(source, 'sql');
    const written = translator.fromMeta(meta, 'sql');
    assert.ok(sameMeaning(meta, translator.toMeta(written, 'sql')), written);
    return [source, written];
  });
  if (translationOnly) {
    return;
  }
  const rows = execFileSync(
    'python3',
    [
      '-c',
      `import json, sqlite3, sys
db = sqlite3.connect(":memory:")
db.executescript("CREATE TABLE [where]([*], [a\`b], [null]); INSERT INTO [where] VALUES (7,8,NULL);")
print(json.dumps([db.execute(sql).fetchall() for sql in json.load(sys.stdin)]))`,
    ],
    {
      encoding: 'utf8',
      input: JSON.stringify(queries),
    }
  );
  assert.deepEqual(
    JSON.parse(rows),
    cases.flatMap(([, expected]) => [expected, expected])
  );
});

it('rejects hidden qualifiers and incomplete SQLite delimiters', () => {
  for (const source of [
    'SELECT [where].[*] FROM [where] [from];',
    'SELECT [where].* FROM [where] p;',
    'SELECT * FROM people JOIN;',
    'SELECT * FROM people LIMIT;',
    'SELECT * FROM people WHERE;',
    'SELECT `where`.* FROM [where] AS `from`;',
    'SELECT [*] FROM [where] AS [missing;',
    'SELECT [*] FROM `missing;',
  ]) {
    assert.throws(() => translator.toMeta(source, 'sql'), source);
  }
});

it('treats a bare relation alias like AS through SQL and host queries', () => {
  const source = 'SELECT p.age FROM people p WHERE p.age > 1;';
  const meta = translator.toMeta(source, 'sql');
  assert.ok(
    sameMeaning(
      meta,
      translator.toMeta(source.replace('people p', 'people AS p'), 'sql')
    )
  );
  for (const target of ['sql', 'python', 'javascript', 'csharp', 'english']) {
    const written = translator.fromMeta(meta, target);
    assert.ok(sameMeaning(meta, translator.toMeta(written, target)), written);
  }
});

it('preserves output labels and qualified inputs with the same name', () => {
  const source =
    'SELECT p.age + 1 Years, p."*" [from], p.age AS "name""tag" FROM people p WHERE p.years > 1;';
  const meta = translator.toMeta(source, 'sql');
  const explicit = source
    .replace('1 Years', '1 AS Years')
    .replace('"*" [from]', '"*" AS [from]');
  assert.ok(sameMeaning(meta, translator.toMeta(explicit, 'sql')));
  const written = translator.fromMeta(meta, 'sql');
  assert.ok(sameMeaning(meta, translator.toMeta(written, 'sql')), written);
  if (!translationOnly) {
    const result = execFileSync(
      'python3',
      [
        '-c',
        `import json, sqlite3, sys
db = sqlite3.connect(":memory:")
db.executescript("CREATE TABLE people(age, years, [*]); INSERT INTO people VALUES (7,0,2),(4,2,9);")
def run(sql):
    cursor = db.execute(sql)
    return [[col[0] for col in cursor.description], cursor.fetchall()]
print(json.dumps([run(sql) for sql in json.load(sys.stdin)]))`,
      ],
      {
        encoding: 'utf8',
        input: JSON.stringify([source, written]),
      }
    );
    const expected = [['Years', 'from', 'name"tag'], [[5, 9, 4]]];
    assert.deepEqual(JSON.parse(result), [expected, expected]);
  }
  assert.throws(() => translator.fromMeta(meta, 'python'), /SqlAlias/u);
});

it('rejects schema-dependent output aliases and unsupported SQL modifiers', () => {
  for (const source of [
    'SELECT age + 1 years FROM people WHERE YEARS > 1;',
    'SELECT age AS [a.b] FROM people WHERE [A.B] > 1;',
    'SELECT DISTINCT age FROM people;',
    'SELECT age ISNULL FROM people;',
    'SELECT age AS FROM people;',
    'SELECT age FROM people AS WHERE;',
    'SELECT p.* fields FROM people p;',
  ]) {
    assert.throws(() => translator.toMeta(source, 'sql'), source);
  }
});
