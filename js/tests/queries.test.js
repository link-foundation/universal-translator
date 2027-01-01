import { translationOnly } from './translation-only.js';
import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  checkDescription,
  checkText,
  createTranslator,
  naturalLanguageIds,
  queryLanguageIds,
} from '../src/index.js';
import { sameMeaning } from '../src/meta/tree.js';
import { nativeExpression } from '../../examples/queries/native-expression.mjs';
import identifiers from '../../examples/queries/identifiers.json' with { type: 'json' };
import negationPredicates from '../../examples/queries/negation.json' with { type: 'json' };
import projectedRows from '../../examples/queries/projected-rows.json' with { type: 'json' };

const translator = createTranslator();
const sql =
  'SELECT age + 1 FROM people AS person WHERE age >= 18 AND age < 65;';
const query = (source, from) =>
  translator.toMeta(source, from).main.statements[0].expression;

describe('compositional selection queries', () => {
  it('keeps selectors with clause separators inside one call argument', () => {
    const source = 'print((9 + len([n for n in nums if n > 0])) // 2)\n';
    for (const language of naturalLanguageIds()) {
      const text = translator.translate(source, 'python', language);
      assert.equal(
        translator.translate(text, language, 'python'),
        source,
        text
      );
    }
  });

  it('binds SQL negation below comparisons and preserves explicit grouping', () => {
    const condition = query(
      'SELECT age FROM people WHERE NOT age = 18;',
      'sql'
    ).condition;
    assert.equal(condition.kind, 'SqlTruth');
    assert.equal(condition.operand.kind, 'SqlUnary');
    assert.equal(condition.operand.operator, 'not');
    assert.equal(condition.operand.operand.operator, 'equal');
    for (const predicate of negationPredicates) {
      const meta = translator.toMeta(
        `SELECT age FROM people AS p WHERE ${predicate};`,
        'sql'
      );
      for (const target of [
        'sql',
        'python',
        'javascript',
        'typescript',
        'csharp',
        'english',
        'russian',
      ]) {
        const written = translator.fromMeta(meta, target);
        assert.ok(
          sameMeaning(meta, translator.toMeta(written, target)),
          `${target}: ${predicate}: ${written}`
        );
      }
    }
  });

  it('registers and detects SQL with explicit query capabilities', () => {
    assert.deepEqual(queryLanguageIds, ['sql']);
    assert.equal(
      translator.languages().find(({ id }) => id === 'sql').query,
      true
    );
    assert.equal(translator.detectLanguage(sql)[0].id, 'sql');
    assert.throws(
      () => translator.translate('print(1.1)', 'python', 'sql'),
      /selection queries/u
    );
    assert.throws(
      () => translator.translate(sql, 'sql', 'sql', { commonLibrary: true }),
      /no common library/u
    );
  });

  it('keeps source, scoped variable, predicate and projection as expressions', () => {
    const result = query(sql, 'sql');
    assert.equal(result.kind, 'Query');
    assert.equal(result.variable, 'person');
    assert.equal(result.source.name, 'people');
    assert.equal(result.projection.operator, 'add');
    assert.equal(result.projection.left.kind, 'Index');
    assert.equal(result.projection.left.index.value, 'age');
    assert.equal(result.condition.operand.operator, 'and');
    assert.equal(result.eager, true);
    for (const language of [
      'sql',
      'python',
      'javascript',
      'typescript',
      'csharp',
    ]) {
      const meta = translator.toMeta(sql, 'sql');
      const written = translator.fromMeta(meta, language);
      assert.ok(
        sameMeaning(meta, translator.toMeta(written, language)),
        `${language}: ${written}`
      );
    }
  });

  it('recognizes LINQ, comprehensions and chained filter/projection', () => {
    const sources = [
      [
        'csharp',
        '(from person in people where person["age"] >= 18 select person["age"] + 1).ToArray();',
      ],
      [
        'python',
        '[person["age"] + 1 for person in people if person["age"] >= 18]',
      ],
      [
        'javascript',
        'people.filter(p => p.age >= 18).map(person => person.age + 1);',
      ],
    ];
    const meta = translator.toMeta(
      'SELECT age + 1 FROM people AS p WHERE age >= 18;',
      'sql'
    );
    for (const [language, source] of sources) {
      const read = query(source, language);
      assert.equal(read.kind, 'Query', language);
      assert.equal(read.eager, true, language);
      assert.equal(read.source.name, 'people', language);
      const written = translator.fromMeta(
        translator.toMeta(source, language),
        'sql'
      );
      assert.ok(written.includes('SELECT'), written);
    }
    assert.equal(
      query('from person in people select person.Name;', 'csharp').eager,
      false
    );
    assert.equal(query('(person for person in people)', 'python').eager, false);
    assert.equal(
      query('people.filter(p => keep(p)).map(p => project(p));', 'javascript')
        .source.kind,
      'Query'
    );
    assert.equal(meta.main.statements[0].expression.kind, 'Query');
  });
});

describe('native collection projections', () => {
  it('maps GML structs eagerly or binds an independent nullable cursor', () => {
    for (const [source, from, eager] of [
      ['-- Selection\nSELECT age FROM people;', 'sql', true],
      ['from book in books select book.Title;', 'csharp', false],
    ]) {
      const meta = translator.toMeta(source, from);
      const output = translator.fromMeta(meta, 'gml');
      assert.ok(
        output.includes(
          eager ? 'array_map(people,' : 'method({ _ut_rows: books,'
        )
      );
      assert.ok(
        output.includes(
          eager ? 'struct_get(row, "age")' : '[true, struct_get(book, "Title")]'
        )
      );
      assert.ok(
        sameMeaning(
          meta,
          translator.toMeta(
            output.replace('struct_get(', 'struct_get (  '),
            'gml'
          )
        )
      );
      assert.throws(() =>
        translator.toMeta(
          output.replace('struct_get(', 'struct_get(other_row, '),
          'gml'
        )
      );
      if (!eager) {
        assert.ok(output.includes('[false, undefined]'));
        for (const changed of [
          output.replace('[false,', '[true,'),
          output.replace('+= 1', '+= 2'),
        ]) {
          assert.throws(() => translator.toMeta(changed, 'gml'));
        }
      }
    }
    for (const source of [
      'SELECT a, b FROM items;',
      'SELECT a FROM items WHERE a IS NULL;',
      'SELECT age FROM method;',
    ]) {
      assert.throws(() => translator.translate(source, 'sql', 'gml'));
    }
  });

  it('preserves nullable fields in eager and deferred projections', () => {
    for (const [from, source, eager] of [
      ['sql', '-- Selection\nSELECT age FROM people;', true],
      ['csharp', 'from person in people select person.Name;', false],
    ]) {
      const meta = translator.toMeta(source, from);
      for (const [id, materialize] of [
        ['go', 'make('],
        ['rust', '.collect::<Vec<_>>()'],
        ['julia', 'Base.map('],
        ['r', 'lapply('],
      ]) {
        const output = translator.fromMeta(meta, id);
        assert.ok(sameMeaning(meta, translator.toMeta(output, id)), output);
        const field = eager ? '"age"' : '"Name"';
        assert.ok(output.includes(id === 'r' ? `[[${field}]]` : `[${field}]`));
        assert.equal(output.includes(materialize), eager);
        if (!eager && id === 'go') {
          assert.ok(output.includes('return nil, false'));
          assert.throws(() =>
            translator.toMeta(output.replace('nil, false', 'nil, true'), id)
          );
        }
        if (!eager && id === 'r') {
          assert.ok(output.includes('list(done = FALSE, value ='));
          assert.throws(() =>
            translator.toMeta(output.replace('done = FALSE', 'done = TRUE'), id)
          );
        }
      }
    }
  });

  it('preserves the range binding, field spelling and evaluation strategy', () => {
    for (const [from, source, eager] of [
      ['sql', '-- Selection\nSELECT age FROM people;', true],
      ['csharp', 'from person in people select person.Name;', false],
      ['python', '[item for item in items]', true],
    ]) {
      const meta = translator.toMeta(source, from);
      for (const id of ['ruby', 'kotlin', 'swift', 'swift@1', 'swift@2']) {
        const output = translator.fromMeta(meta, id);
        assert.equal(output.includes('.map {'), true);
        assert.equal(
          output.includes(
            { kotlin: '.asSequence()', 'swift@1': 'lazy(' }[id] ?? '.lazy'
          ),
          !eager
        );
        assert.ok(sameMeaning(meta, translator.toMeta(output, id)), output);
      }
    }
    const fields = translator.toMeta(
      'SELECT x, y FROM points AS point;',
      'sql'
    );
    for (const id of ['ruby', 'swift']) {
      const output = translator.fromMeta(fields, id);
      assert.ok(sameMeaning(fields, translator.toMeta(output, id)), output);
    }
    assert.throws(
      () => translator.fromMeta(fields, 'kotlin'),
      /does not support query/u
    );
  });

  it('rejects predicates, computed fields and unsafe collection names', () => {
    for (const id of ['ruby', 'kotlin', 'swift']) {
      for (const [from, source] of [
        ['sql', 'SELECT age FROM people WHERE age IS NULL;'],
        ['sql', 'SELECT age + 1 FROM people;'],
        ['sql', 'SELECT age FROM "class";'],
        ['sql', 'SELECT age FROM "two words";'],
        ['python', '[f(x) for x in items]'],
        ['python', '[x for x in read()]'],
      ]) {
        assert.throws(
          () => translator.translate(source, from, id),
          /does not support query/u
        );
      }
    }
    assert.throws(
      () =>
        translator.translate(
          'from item in lazy select item.title;',
          'csharp',
          'swift@1'
        ),
      /does not support query/u
    );
  });
});

describe('selection queries in controlled natural languages', () => {
  it('composes query questions and answers through every natural grammar', () => {
    for (const language of naturalLanguageIds()) {
      const meta = translator.toMeta(sql, 'sql');
      const text = translator.fromMeta(meta, language);
      assert.ok(text.trimEnd().endsWith('?'), `${language}: ${text}`);
      assert.deepEqual(checkDescription(language), [], language);
      const simple = translator.translate(
        'SELECT * FROM people;',
        'sql',
        language
      );
      assert.deepEqual(
        checkText(simple, language),
        [],
        `${language}: ${simple}`
      );
      assert.ok(
        sameMeaning(meta, translator.toMeta(text, language)),
        `${language}: ${text}`
      );
    }
    assert.equal(
      query(
        'Which values of person for each person in people satisfy true?',
        'english'
      ).kind,
      'Query'
    );
  });

  it('retains deferred strategy in natural questions and answer expressions', () => {
    const meta = translator.toMeta('(person for person in people)', 'python');
    for (const language of naturalLanguageIds()) {
      const text = translator.fromMeta(meta, language);
      assert.ok(
        sameMeaning(meta, translator.toMeta(text, language)),
        `${language}: ${text}`
      );
    }
    for (const language of ['python', 'csharp']) {
      const text = translator.fromMeta(meta, language);
      assert.ok(
        sameMeaning(meta, translator.toMeta(text, language)),
        `${language}: ${text}`
      );
    }
    assert.throws(() => translator.fromMeta(meta, 'sql'), /deferred iterator/u);
    assert.throws(
      () => translator.translate(sql, 'sql', 'javascript@es5'),
      /ECMAScript 2015/u
    );
    const nested =
      'Let values be the values of person for each person in people where true.';
    assert.equal(
      translator.toMeta(nested, 'english').main.statements[0].value.kind,
      'Query'
    );
  });
});

it('defers nullable projections until a SQLite cursor reads the ordered view', () => {
  const source = 'from person in people select person.Name;';
  const meta = translator.toMeta(source, 'csharp');
  const view = translator.fromMeta(meta, 'sql');
  assert.ok(sameMeaning(meta, translator.toMeta(view, 'sql')), view);
  if (!translationOnly) {
    const rows = execFileSync(
      'python3',
      [
        '-c',
        'import json,sqlite3,sys\n' +
          'db=sqlite3.connect(":memory:")\n' +
          'db.execute("CREATE TABLE people(Name TEXT)")\n' +
          'db.executemany("INSERT INTO people VALUES (?)", [(None,), ("old",)])\n' +
          'db.execute(sys.stdin.read())\n' +
          'db.execute("UPDATE people SET Name = upper(Name)")\n' +
          'db.execute("INSERT INTO people VALUES (42)")\n' +
          'print(json.dumps(list(db.execute("SELECT * FROM temp.ut_deferred"))))',
      ],
      { input: view, encoding: 'utf8' }
    );
    assert.deepEqual(JSON.parse(rows), [[null], ['OLD'], ['42']]);
  }
  for (const invalid of [
    view.replace('ut_deferred', 'other'),
    view.replace('ORDER BY _rowid_', 'ORDER BY Name'),
    view.replace('ORDER BY _rowid_', 'WHERE Name IS NULL ORDER BY _rowid_'),
    view + view,
  ]) {
    assert.throws(() => translator.toMeta(invalid, 'sql'), invalid);
  }
  for (const input of ['UT_DEFERRED', 'ut_deferred']) {
    assert.throws(() =>
      translator.translate(source.replace('people', input), 'csharp', 'sql')
    );
  }
});

it('binds qualified columns and preserves literal periods in SQL identifiers', () => {
  const queries = identifiers.cases.flatMap(({ source }) => {
    const meta = translator.toMeta(source, 'sql');
    const written = translator.fromMeta(meta, 'sql');
    assert.ok(sameMeaning(meta, translator.toMeta(written, 'sql')), written);
    return [source, written];
  });
  if (!translationOnly) {
    const rows = JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          'import json, sqlite3, sys\ndata = json.load(sys.stdin)\n' +
            'db = sqlite3.connect(":memory:")\ndb.executescript(data["schema"])\n' +
            'print(json.dumps([db.execute(query).fetchall() for query in data["queries"]]))',
        ],
        {
          encoding: 'utf8',
          input: JSON.stringify({ schema: identifiers.schema, queries }),
        }
      )
    );
    assert.deepEqual(
      rows,
      identifiers.cases.flatMap(({ rows }) => [rows, rows])
    );
  }
  assert.throws(
    () => translator.toMeta('SELECT missing.age FROM people;', 'sql'),
    /Unknown SQL column qualifier missing/u
  );
});

it('round trips ordered projection fields through SQL, host queries and prose', () => {
  const meta = translator.toMeta(projectedRows.source, 'sql');
  const { projection } = meta.main.statements[0].expression;
  assert.equal(projection.kind, 'ArrayLiteral');
  assert.deepEqual(
    projection.elements.map((field) => field.kind),
    ['Index', 'SqlBinary', 'Index']
  );
  for (const target of [
    'sql',
    'javascript',
    'typescript',
    'python',
    'csharp',
    ...naturalLanguageIds(),
  ]) {
    const written = translator.fromMeta(meta, target);
    assert.ok(
      sameMeaning(meta, translator.toMeta(written, target)),
      `${target}: ${written}`
    );
  }
  const nested = translator.toMeta(
    '[[row["age"]] for row in people]',
    'python'
  );
  assert.throws(
    () => translator.fromMeta(nested, 'sql'),
    /at least two values/u
  );
  const nestedRow = translator.toMeta(
    '[[row, row["age"]] for row in people]',
    'python'
  );
  assert.throws(() => translator.fromMeta(nestedRow, 'sql'), /must be scalar/u);
});

describe('selection data, scopes and execution', () => {
  it('preserves SQL strings and quoted identifiers without treating them as keywords', () => {
    const text =
      'SELECT "from" FROM "MixedCase" AS item WHERE "where" = \'it\'\'s ready\';';
    const meta = translator.toMeta(text, 'sql');
    const written = translator.fromMeta(meta, 'sql');
    assert.ok(written.includes('"MixedCase"'), written);
    assert.ok(written.includes("'it''s ready'"), written);
    assert.ok(sameMeaning(meta, translator.toMeta(written, 'sql')), written);
    assert.equal(
      query('SELECT "true" FROM people;', 'sql').projection.kind,
      'Index'
    );
    assert.equal(
      query('SELECT NULL FROM people;', 'sql').projection.kind,
      'Null'
    );
  });

  it('infers query collection results and keeps range variables in their own scope', () => {
    const source = 'p = 3.5\nvalues = [p + 1 for p in [1, 2]]';
    const meta = translator.toMeta(source, 'python');
    const binding = meta.main.statements[1];
    assert.equal(binding.type, 'array<integer>');
    assert.equal(binding.value.projection.left.type, 'integer');
    const csharp = translator.fromMeta(meta, 'csharp');
    assert.match(
      csharp,
      /var values = \(from pQuery2 in new\[\] \{1, 2\} select pQuery2 \+ 1\)\.ToArray\(\)/u
    );
    for (const [expression, type] of [
      ['[p + 1 for p in [1, 2]]', 'int[]'],
      [
        '(p + 1 for p in [1, 2])',
        'System.Collections.Generic.IEnumerable<int>',
      ],
      ['["ready" for p in [1, 2]]', 'string[]'],
    ]) {
      const written = translator.translate(
        `def values():\n    return ${expression}`,
        'python',
        'csharp'
      );
      assert.ok(written.includes(`static ${type} Values()`), written);
      assert.equal(
        translator.toMeta(written, 'csharp').functions[0].body.statements[0]
          .value.kind,
        'Query'
      );
    }
    const nested = translator.translate(
      '[[p.age for p in p.children] for p in people]',
      'python',
      'csharp'
    );
    assert.match(
      nested,
      /from pQuery2_ in people select \(from pQuery2 in pQuery2_\["children"\] select pQuery2\["age"\]/u
    );
    const method = translator.translate(
      'p = 1\nvalues = [p.compute() for p in people]',
      'python',
      'csharp'
    );
    assert.match(method, /from pQuery2 in people select pQuery2.compute\(\)/u);
    assert.match(
      translator.translate('SELECT * FROM row;', 'sql', 'csharp'),
      /from rowQuery2 in row select rowQuery2/u
    );
  });

  it('preserves filter-before-map side effects when either callback calls a function', () => {
    const source = 'people.filter(p => keep(p)).map(p => project(p));';
    const python = translator.translate(source, 'javascript', 'python');
    if (translationOnly) {
      return;
    }
    const result = JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          'import json,sys\nevents=[]; people=[1,2,3]\n' +
            'def keep(p):\n events.append("k"+str(p)); return p>1\n' +
            'def project(p):\n events.append("p"+str(p)); return p+1\n' +
            'values=eval(sys.argv[1]); print(json.dumps([values,events]))',
          python,
        ],
        { encoding: 'utf8' }
      )
    );
    assert.deepEqual(result, [
      [3, 4],
      ['k1', 'k2', 'k3', 'p2', 'p3'],
    ]);
  });

  it('agrees with native SQLite, Python and JavaScript on filtered projections', () => {
    const people = [{ age: 12 }, { age: 18 }, { age: 42 }, { age: 70 }];
    const python = nativeExpression(translator.translate(sql, 'sql', 'python'));
    const javascript = nativeExpression(
      translator.translate(sql, 'sql', 'javascript')
    );
    if (translationOnly) {
      return;
    }
    const native = execFileSync(
      'python3',
      [
        '-c',
        'import json,sqlite3,sys\n' +
          'data=json.loads(sys.argv[1]); people=data["people"]\n' +
          'db=sqlite3.connect(":memory:"); db.execute("create table people(age integer)")\n' +
          'db.executemany("insert into people values(?)",[(p["age"],) for p in people])\n' +
          'exec(data["python"]["prefix"]); print(json.dumps([[r[0] for r in db.execute(data["sql"])],eval(data["python"]["expression"])]))',
        JSON.stringify({ people, sql, python }),
      ],
      { encoding: 'utf8' }
    );
    const [sqlite, pythonResult] = JSON.parse(native);
    const javascriptResult = JSON.parse(
      execFileSync(
        'node',
        [
          '-e',
          `${javascript.prefix}\nconst people=${JSON.stringify(people)}; console.log(JSON.stringify(${javascript.expression}));`,
        ],
        { encoding: 'utf8' }
      )
    );
    assert.deepEqual(sqlite, [19, 43]);
    assert.deepEqual(pythonResult, sqlite);
    assert.deepEqual(javascriptResult, sqlite);
  });
});

describe('Python generator arguments', () => {
  it('shares the call parentheses only for a sole deferred argument', () => {
    const source = 'sum(x * 2 for x in xs if x > 0)';
    const explicit = 'sum((x * 2 for x in xs if x > 0))';
    const call = query(source, 'python');
    assert.equal(call.arguments[0].eager, false);
    assert.ok(sameMeaning(call, query(explicit, 'python')));
    assert.equal(
      query('sum([x for x in xs])', 'python').arguments[0].eager,
      true
    );
    assert.equal(
      query('sum((x for x in xs), 0)', 'python').arguments.length,
      2
    );
    assert.equal(query('f("for", ")", "(")', 'python').arguments.length, 3);
    assert.equal(
      translator.translate(`print(${source})`, 'python', 'python'),
      `print(${explicit})\n`
    );
  });

  it('rejects shared parentheses with a comma or a keyword argument', () => {
    for (const source of [
      'sum(x for x in xs, 0)',
      'sum(x for x in xs,)',
      'sum(1, x for x in xs)',
      'f(v=x for x in xs)',
    ]) {
      assert.throws(() => query(source, 'python'));
    }
  });
});

describe('direct callback projections', () => {
  it('keeps eager row and column order in ES5 and PHP', () => {
    const meta = translator.toMeta('SELECT y, x FROM points AS pt;', 'sql');
    for (const id of ['javascript@es5', 'php', 'php@5', 'php@7']) {
      const output = translator.fromMeta(meta, id);
      assert.ok(sameMeaning(meta, translator.toMeta(output, id)), output);
      assert.ok(!output.includes('=>'));
    }
    const { expression } = nativeExpression(
      translator.fromMeta(meta, 'javascript@es5')
    );
    if (translationOnly) {
      return;
    }
    const result = execFileSync(
      'node',
      [
        '-e',
        `var points=[{x:1,y:null},{x:2,y:4}]; console.log(JSON.stringify(${expression}));`,
      ],
      { encoding: 'utf8' }
    );
    assert.deepEqual(JSON.parse(result), [
      [null, 1],
      [4, 2],
    ]);
  });
  it('binds deferred input once and visits only requested rows', () => {
    const meta = translator.toMeta(
      'from person in people select person.Name;',
      'csharp'
    );
    for (const id of [
      'javascript',
      'javascript@es6',
      'typescript',
      'php',
      'php@7',
    ]) {
      const output = translator.fromMeta(meta, id);
      assert.ok(sameMeaning(meta, translator.toMeta(output, id)), output);
      assert.throws(() =>
        translator.toMeta(output.replace('yield ', 'return '), id)
      );
    }
    const { expression } = nativeExpression(
      translator.fromMeta(meta, 'javascript')
    );
    if (translationOnly) {
      return;
    }
    const result = execFileSync(
      'node',
      [
        '-e',
        `let reads=0;
     let people=[{get Name(){reads++;return "one"}},{get Name(){reads++;return "two"}}];
     const values=${expression};
     people=[];
     console.log(JSON.stringify([reads,values.next().value,reads,values.next().value,reads,values.next().done]));`,
      ],
      { encoding: 'utf8' }
    );
    assert.deepEqual(JSON.parse(result), [0, 'one', 1, 'two', 2, true]);
  });
  it('keeps pre-generator iterators lazy, ordered and bound to their original input', () => {
    const meta = translator.toMeta(
      'from person in people select person.Name;',
      'csharp'
    );
    for (const id of ['javascript@es5', 'php@5']) {
      const code = translator.fromMeta(meta, id);
      assert.ok(sameMeaning(meta, translator.toMeta(code, id)), code);
      assert.doesNotMatch(code, /yield|function\*|=>/u);
      assert.throws(() => translator.toMeta(code.replace('++', '--'), id));
      const tuple = translator.toMeta(
        '([x["a"],x["b"]] for x in rows)',
        'python'
      );
      const output = translator.fromMeta(tuple, id);
      assert.ok(sameMeaning(tuple, translator.toMeta(output, id)), output);
    }
    const { expression } = nativeExpression(
      translator.fromMeta(meta, 'javascript@es5')
    );
    if (translationOnly) {
      return;
    }
    const result = execFileSync(
      'node',
      [
        '-e',
        `
      var reads = 0, people = [{get Name(){reads++; return null;}},{Name: 3}];
      var it = ${expression};
      people = [];
      console.log(JSON.stringify([reads,it.next(),reads,it.next(),it.next(),it.next()]));
    `,
      ],
      { encoding: 'utf8' }
    );
    assert.deepEqual(JSON.parse(result), [
      0,
      { done: false, value: null },
      1,
      { done: false, value: 3 },
      { done: true },
      { done: true },
    ]);
  });
  it('refuses computed selectors and invalid bindings', () => {
    for (const to of [
      'javascript',
      'javascript@es5',
      'typescript',
      'php',
      'php@5',
    ]) {
      for (const source of [
        '(f(x) for x in xs)',
        '(x for x in xs if x > 1)',
        '(x for x in read())',
      ]) {
        assert.throws(() => translator.translate(source, 'python', to));
      }
    }
    const php = translator.translate('SELECT age FROM people;', 'sql', 'php');
    assert.throws(() =>
      translator.toMeta(php.replace('return $row', 'return row'), 'php')
    );
  });
});

it('packs Lua projections with explicit widths and keeps nil separate from iterator exhaustion', () => {
  const eager = translator.toMeta('SELECT y, x FROM points AS pt;', 'sql');
  const lazy = translator.toMeta(
    'from person in people select person.Name;',
    'csharp'
  );
  for (const id of ['lua', 'lua@5.1', 'lua@5.3']) {
    const table = translator.fromMeta(eager, id);
    const iterator = translator.fromMeta(lazy, id);
    assert.ok(table.includes('{ n = #_values }'), table);
    assert.ok(table.includes('{ n = 2, pt["y"], pt["x"] }'), table);
    assert.ok(iterator.includes('return _index, person["Name"]'), iterator);
    assert.ok(sameMeaning(eager, translator.toMeta(table, id)), table);
    assert.ok(sameMeaning(lazy, translator.toMeta(iterator, id)), iterator);
    assert.throws(() => translator.toMeta(table.replace('n = 2', 'n = 1'), id));
    assert.throws(() =>
      translator.toMeta(iterator.replace('_index + 1', '_index + 2'), id)
    );
    assert.throws(() =>
      translator.translate('SELECT x + 1 FROM points;', 'sql', id)
    );
  }
});

it('round trips eager and deferred keyed maps with ordered columns', () => {
  for (const id of [
    'scala',
    'scala@2.9',
    'scala@2.10',
    'perl',
    'dart',
    'groovy',
  ]) {
    for (const [source, from] of [
      ['SELECT y, x FROM points AS pt;', 'sql'],
      ['from person in people select person.Name;', 'csharp'],
      ['[row for row in rows]', 'python'],
    ]) {
      const original = translator.toMeta(source, from);
      const output = translator.fromMeta(original, id);
      assert.ok(sameMeaning(original, translator.toMeta(output, id)), output);
    }
    assert.throws(() =>
      translator.translate('SELECT x + 1 FROM points;', 'sql', id)
    );
    assert.throws(() =>
      translator.translate('SELECT x FROM points WHERE y = 2;', 'sql', id)
    );
  }
  const lazy = translator.translate(
    'from person in people select person.Name;',
    'csharp',
    'perl'
  );
  assert.throws(() =>
    translator.toMeta(lazy.replace('$_index++', '$_index'), 'perl')
  );
});

it('distinguishes a Perl iterator yielding undef from list-context exhaustion', () => {
  const expression = (source, from) =>
    nativeExpression(translator.translate(source, from, 'perl')).expression;
  const eager = expression('SELECT x,y FROM points AS p;', 'sql');
  const lazy = expression('from p in points select p.x;', 'csharp');
  if (translationOnly) {
    return;
  }
  const script = String.raw`
    use strict;
    use warnings;
    use JSON::PP;
    my $points = [{x => undef, y => 2}, {x => 3, y => 4}];
    my $rows = ${eager};
    my $next = ${lazy};
    $points->[1]->{x} = 7;
    $points = [];
    my @one = $next->();
    my @two = $next->();
    my @end = $next->();
    print encode_json([$rows, \@one, \@two, \@end]);
  `;
  let result;
  try {
    result = execFileSync('perl', ['-e', script], { encoding: 'utf8' });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return;
    }
    throw error;
  }
  assert.deepEqual(JSON.parse(result), [
    [
      [null, 2],
      [3, 4],
    ],
    [null],
    [7],
    [],
  ]);
});

describe('scoped questions and successive filters', () => {
  const roundTrips = (meta, targets) => {
    for (const target of targets) {
      const written = translator.fromMeta(meta, target);
      assert.ok(
        sameMeaning(meta, translator.toMeta(written, target)),
        `${target}: ${written}`
      );
    }
  };

  it('keeps ordered projected fields and short-circuits repeated conditions', () => {
    const python = '[[r.a, r.b] for r in rows if r.a > 1 if r.b < 4]';
    const linq =
      '(from r in rows where r.a > 1 where r.b < 4 select new object[] {r.a, r.b}).ToArray();';
    const meta = translator.toMeta(python, 'python');
    assert.ok(sameMeaning(meta, translator.toMeta(linq, 'csharp')));
    const targets = ['python', 'javascript', 'typescript', 'csharp'];
    roundTrips(meta, [...targets, ...naturalLanguageIds()]);
    const sqlMeta = translator.toMeta(
      'SELECT a, b FROM rows AS r WHERE a > 1 AND b < 4;',
      'sql'
    );
    roundTrips(sqlMeta, ['sql', ...targets, 'english']);
    // The first row has no b field. Evaluating the second predicate on it fails.
    const output = translator.fromMeta(meta, 'python');
    if (translationOnly) {
      return;
    }
    assert.equal(
      execFileSync(
        'python3',
        [
          '-c',
          `rows = [{"a":0},{"a":3,"b":2},{"a":4,"b":8}]\nprint(${output.trim()})`,
        ],
        { encoding: 'utf8' }
      ),
      '[[3, 2]]\n'
    );
  });

  it('keeps reflection inside scoped predicates and projections distinct from string keys', () => {
    const source = '[p.__doc__ for p in people if type(p) if p.age > 2]';
    const value = query(source, 'python');
    assert.equal(value.projection.aspect, 'documentation');
    assert.equal(value.condition.left.aspect, 'type');
    assert.equal(
      query('[p["__doc__"] for p in people]', 'python').projection.kind,
      'Index'
    );
    const meta = translator.toMeta(source, 'python');
    roundTrips(meta, [
      'python',
      'javascript',
      'javascript@es6',
      'typescript',
      ...naturalLanguageIds(),
    ]);
    for (const target of ['sql', 'csharp']) {
      assert.throws(
        () => translator.fromMeta(meta, target),
        /does not support question/u
      );
    }
    for (const projection of ['type(p)', 'p.__doc__']) {
      roundTrips(
        translator.toMeta(`[${projection} for p in people]`, 'python'),
        ['javascript', 'typescript']
      );
    }
  });

  it('projects each matching row immediately and keeps nulls and arrays intact', () => {
    const source = '[p.__doc__ for p in people if p.age > 2]';
    for (const target of ['javascript', 'javascript@es6', 'typescript']) {
      const written = translator.translate(source, 'python', target);
      assert.ok(!written.includes('.flatMap('));
      const script = `
        const events = [];
        const people = [null, false, [7]].map((value, index) => ({
          get age() { events.push('k' + index); return index === 1 ? 0 : 3; },
          get __doc__() { events.push('p' + index); return value; }
        }));
        const values = ${written}
        console.log(JSON.stringify([values, events]));`;
      if (!translationOnly) {
        const result = execFileSync(process.execPath, ['-e', script], {
          encoding: 'utf8',
        });
        assert.deepEqual(JSON.parse(result), [
          [null, [7]],
          ['k0', 'p0', 'k1', 'k2', 'p2'],
        ]);
      }
    }
  });

  it('requires singleton results, empty skips and exact chunk extraction', () => {
    assert.equal(
      query(
        'people.map(p => keep(p) ? [p] : []).filter(c => c.length).map(c => c[1]);',
        'javascript'
      ).source.kind,
      'Call'
    );
    assert.equal(
      query(
        'people.map(p => keep(p) ? [p] : []).filter(c => c.other).map(c => c[0]);',
        'javascript'
      ).source.kind,
      'Call'
    );
    for (const input of [
      'people.flatMap(p => keep(p) ? [p, p] : []);',
      'people.flatMap(p => keep(p) ? [p] : [null]);',
    ]) {
      assert.equal(query(input, 'javascript').kind, 'Call', input);
    }
  });

  it('introduces range bindings after the source and avoids capturing free names in maps', () => {
    for (const [prefix, variable, aspect] of [
      ['', 'type', 'type'],
      ['from inspect import getsource as read\n', 'read', 'source'],
    ]) {
      const result = query(
        `${prefix}[${variable}(x) for ${variable} in ${variable}(items) if ${variable}(x)]`,
        'python'
      );
      assert.equal(result.source.aspect, aspect);
      assert.equal(result.condition.kind, 'Call');
      assert.equal(result.projection.kind, 'Call');
    }
    const source = 'items.filter(x => x > 1).map(y => y + x);';
    const value = query(source, 'javascript');
    assert.equal(value.source.kind, 'Query');
    assert.equal(value.variable, 'y');
    assert.equal(value.projection.right.name, 'x');
    const output = translator.translate(source, 'javascript', 'python');
    if (translationOnly) {
      return;
    }
    assert.equal(
      execFileSync(
        'python3',
        ['-c', `x = 10\nitems = [0, 2, 3]\nprint(${output.trim()})`],
        { encoding: 'utf8' }
      ),
      '[12, 13]\n'
    );
  });
});
