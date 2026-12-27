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
