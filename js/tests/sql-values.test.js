import { translationOnly } from './translation-only.js';
import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { observePortableOutput } from '../../experiments/issue-57-session/observe-portable-output.mjs';
import {
  createTranslator,
  checkText,
  checkEquivalence,
  naturalLanguageIds,
} from '../src/index.js';
import { name, node, number, sameMeaning, rewrite } from '../src/meta/tree.js';
import { vectorMemory } from '../src/meta/sqlite-vector.js';
import { emitProgram } from '../src/formal/emitter.js';
import { objpakRuntime } from '../src/formal/objpak-runtime.js';
import { parseProgram } from '../src/formal/parser.js';
import { languageSyntax } from '../src/formal/languages.js';
import {
  nativeExpression,
  nativeJavaScriptBatch,
} from '../../examples/queries/native-expression.mjs';
import cases from '../../examples/queries/nullable.json' with { type: 'json' };
import fibonacci from '../../examples/rosetta/1022.json' with { type: 'json' };
import betweenMethods from '../../data/runtime/sql-between.json' with { type: 'json' };
import inMethods from '../../data/runtime/sql-in.json' with { type: 'json' };

const translator = createTranslator();

it('reuses scalar trees and resolves each SQLite vector read with the current index', () => {
  const array = node('ArrayLiteral', { elements: [number(3)] });
  const i = name('i');
  const read = node('Index', { array: name('counts'), index: i });
  const scalar = node('Binary', { left: i, operator: 'add', right: number(1) });
  const values = new Map([['i', 0]]);
  const memory = vectorMemory(
    [{ key: 'counts', value: array }, { value: scalar }, { value: read }],
    values,
    assert.fail
  );
  memory.write('counts', array);
  assert.equal(memory.resolve(scalar), scalar);
  assert.equal(memory.resolve(read).value, 3);
  values.set('i', 1);
  assert.throws(() => memory.resolve(read), /array index out of bounds/u);
});

const selection = ({ projection, condition }) =>
  `SELECT ${projection} FROM people AS p${condition ? ` WHERE ${condition}` : ''};`;
const native = (command, source, input) =>
  JSON.parse(
    execFileSync(command, ['-c', source], {
      encoding: 'utf8',
      input,
      maxBuffer: 1024 * 1024,
    })
  );

const countdownSource = readFileSync(
  new URL(
    '../../experiments/issue-57-session/sqlite-recursive-sum.js',
    import.meta.url
  ),
  'utf8'
);

const conditionalRange = readFileSync(
  new URL(
    '../../experiments/issue-57-session/sqlite-conditional-range.js',
    import.meta.url
  ),
  'utf8'
);

describe('SQLite counted integer function', () => {
  it('round trips the initial values and sequential loop-local updates', () => {
    const checked = checkEquivalence(translator, {
      source: fibonacci.source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(checked.equivalent, JSON.stringify(checked.differences));
    assert.match(checked.translation, /WITH RECURSIVE/u);
  });

  it('retests a shrinking parameter bound at each iteration', () => {
    for (const [update, expected] of [
      ['index = index - 1;', '0\n'.repeat(7)],
      ['index = index - 1; previous = current;', '0\n1\n1\n3\n8\n55\n6765\n'],
    ]) {
      const source = fibonacci.source.replace('previous = current;', update);
      assertLinkedState(source, expected);
    }
  });

  it('rejects escaping locals, an unbounded loop and unsafe intermediates', () => {
    for (const [before, after] of [
      ['return previous;', 'return next;'],
      ['const next = previous + current;', 'const next = next + current;'],
      ['previous = current;', 'index = index + 1;'],
      ['previous + current', 'previous * 9007199254740991 + current'],
      ['previous + current', 'previous % 0'],
    ]) {
      const source = fibonacci.source.replace(before, after);
      assert.notEqual(source, fibonacci.source);
      assert.throws(() => translator.translate(source, 'javascript', 'sql'));
    }
  });
});

describe('SQLite conditional ranges', () => {
  it('round trips indexed branches with text and integer rows', () => {
    const result = checkEquivalence(translator, {
      source: conditionalRange,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    assert.match(result.translation, /CASE WHEN .* THEN 'it''s 🌍'/u);
    assert.match(result.translation, /ORDER BY sqlite_index ASC/u);
    assert.throws(() =>
      translator.toMeta(
        result.translation.replace(
          'ORDER BY sqlite_index ASC',
          'ORDER BY sqlite_index DESC'
        ),
        'sql'
      )
    );
  });

  it('requires safe evaluation and one complete line per branch', () => {
    for (const source of [
      conditionalRange.replace('item < 6', 'item < 20001'),
      conditionalRange.replace('item * 2', 'item % 0'),
      conditionalRange.replace('item * 2', 'item / 2'),
      conditionalRange.replace('item * 2', 'item * 9007199254740991'),
      conditionalRange.replace("console.log('');", "process.stdout.write('');"),
    ]) {
      assert.throws(() => translator.translate(source, 'javascript', 'sql'));
    }
  });
});

describe('SQLite recursive integer reductions', () => {
  it('preserves the base case and independent arguments in a countdown sum', () => {
    const result = checkEquivalence(translator, {
      source: countdownSource,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    assert.match(result.translation, /WITH RECURSIVE/u);
    assert.match(result.translation, /sqlite_state1 \+ sqlite_state2/u);
  });

  it('rejects unsafe countdown reductions', () => {
    for (const source of [
      countdownSource.replace('score(value - 1)', 'score(value + 1)'),
      countdownSource.replaceAll('score(5)', 'score(515)'),
      countdownSource.replace('return 7', 'return 9007199254740991'),
      countdownSource.replace('return 7', 'return -0'),
      countdownSource.replace('value <= 2', 'value <= -2'),
      countdownSource.replaceAll('value', 'score'),
    ]) {
      assert.throws(() => translator.translate(source, 'javascript', 'sql'));
    }
  });
});

const indexedSource = readFileSync(
  new URL(
    '../../experiments/issue-57-session/sqlite-indexed-array.js',
    import.meta.url
  ),
  'utf8'
);

describe('SQLite indexed recurrences', () => {
  it('recovers the array fill, scoped counters, updates and guarded scan from executable SQL', () => {
    const result = checkEquivalence(translator, {
      source: indexedSource,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    assert.match(result.translation, /json_insert\(/u);
    assert.match(result.translation, /json_set\(/u);
    for (const invalid of [
      result.translation.replace('ORDER BY "item" ASC', 'ORDER BY "item" DESC'),
      result.translation.replace('"cell" < 4', '"cell" < 3'),
      `${result.translation}SELECT 99;`,
    ]) {
      assert.notEqual(invalid, result.translation);
      assert.throws(
        () => translator.toMeta(invalid, 'sql'),
        /indexed.*recurrence/iu
      );
    }
  });

  it('rejects unproven indices, unsafe arithmetic and nonterminating transitions', () => {
    for (const source of [
      indexedSource.replace('while (cell < 4)', 'while (cell < 5)'),
      indexedSource.replace('cell = cell - 4 + pass', 'cell = pass - 1'),
      indexedSource.replace('cell = cell + 1', 'cell = cell + 0'),
      indexedSource.replace(
        'cells[cell] * 2',
        'cells[cell] * 9007199254740991'
      ),
      indexedSource.replace('cell = cell + 1', 'cell = cells[cell]'),
    ]) {
      assert.throws(() => translator.translate(source, 'javascript', 'sql'));
    }
  });
});

it('round trips bell and escape via byte-exact SQLite print commands', () => {
  const source = 'console.log("\\x07é"); console.log("\\x1b[2J");';
  const sql = String.raw`.print "\007\303\251"
.print "\033\133\062\112"
`;
  const expected = translator.toMeta(source, 'javascript');
  assert.ok(sameMeaning(expected, translator.toMeta(sql, 'sql')));
  assert.equal(
    translator.translate(source, 'javascript', 'sql').trim(),
    sql.trim()
  );
  for (const invalid of ['000', '377', '400', '777', '03', '033" "more']) {
    assert.throws(() => translator.toMeta(`.print "\\${invalid}"`, 'sql'));
  }
  assert.throws(() =>
    translator.translate('process.stdout.write("\\x07");', 'javascript', 'sql')
  );
});

describe('SQLite script output', () => {
  it('round trips literal rows as line output and preserves their text', () => {
    const sql =
      "SELECT 'it''s café 🌍 | C:\\tmp';\nSELECT 'a\tb\nc';\nSELECT '';\n";
    const javascript =
      'console.log("it\'s café 🌍 | C:\\\\tmp");\nconsole.log("a\\tb\\nc");\nconsole.log("");';
    const expected = translator.toMeta(javascript, 'javascript');
    const read = translator.toMeta(sql, 'sql');
    assert.ok(sameMeaning(expected, read));
    const written = translator.translate(javascript, 'javascript', 'sql');
    assert.ok(sameMeaning(expected, translator.toMeta(written, 'sql')));
  });

  it('preserves fragments and restores the normal row terminator', () => {
    const sql = `.separator "|" ""
SELECT 'café 😀';
SELECT '';
.separator "|" "\\n"
SELECT '!';
`;
    const source =
      'process.stdout.write("café 😀"); process.stdout.write(""); console.log("!");';
    const expected = translator.toMeta(source, 'javascript');
    assert.ok(sameMeaning(expected, translator.toMeta(sql, 'sql')));
    const written = translator.translate(source, 'javascript', 'sql');
    assert.ok(sameMeaning(expected, translator.toMeta(written, 'sql')));
    for (const invalid of [
      sql.replace("SELECT '';", "SELECT '' -- no semicolon"),
      sql.replace("SELECT '!';", 'SELECT name FROM users;'),
      sql.replace('.separator "|" ""', '.separator "," "!"'),
      ` ${sql}`,
    ]) {
      assert.throws(() => translator.toMeta(invalid, 'sql'));
    }
  });

  it('round trips safe integer output without folding its arithmetic', () => {
    const source =
      'console.log(9007199254740991); console.log(-7 % 4); ' +
      'console.log((3 + 2) * (8 - 1)); console.log(-(9 - 3)); ' +
      'console.log(5 - (2 - 1)); console.log(0);';
    const sql =
      'SELECT 9007199254740991; SELECT -7 % 4; SELECT (3 + 2) * (8 - 1); ' +
      'SELECT -(9 - 3); SELECT 5 - (2 - 1); SELECT -0;';
    const expected = translator.toMeta(source, 'javascript');
    assert.ok(sameMeaning(expected, translator.toMeta(sql, 'sql')));
    const written = translator.translate(source, 'javascript', 'sql');
    assert.match(written, /-7 % 4/u);
    assert.ok(sameMeaning(expected, translator.toMeta(written, 'sql')));
  });

  it('retains relational queries and declines unproven script output', () => {
    const query = translator.toMeta("SELECT 'text' FROM people;", 'sql');
    assert.equal(query.main.statements[0].expression.kind, 'Query');
    for (const sql of [
      'SELECT 1.0;',
      'SELECT 9007199254740992;',
      'SELECT 9007199254740991 + 1 - 1;',
      'SELECT 1 % 0;',
      'SELECT 3 / 2;',
      "SELECT 'left', 'right';",
      "SELECT 'text' WHERE 0;",
      "SELECT 'a\x1bb';",
      "SELECT 'text'; SELECT 'one' FROM people;",
    ]) {
      assert.throws(() => translator.toMeta(sql, 'sql'), undefined, sql);
    }
    for (const javascript of [
      'console.log("a\\x00b");',
      'console.log("a\\rb");',
      'console.log(1.51);',
      'console.log(100000000.0625);',
      'console.log(1.5); console.log(1.0);',
      'console.log(1.5); console.log(-0);',
      'console.log(-0);',
      'console.log(-4 % 2);',
      'console.log(-1 * 0);',
      'console.log(9007199254740991 + 1 - 1);',
    ]) {
      assert.throws(
        () => translator.translate(javascript, 'javascript', 'sql'),
        /non-query-program/,
        javascript
      );
    }
  });

  it('preserves both text units when specializing an output procedure', () => {
    const source = `function report(sample) {
      console.log(Array.from(sample).length);
      console.log(new TextEncoder().encode(sample).length);
    }
    report("\\uFEFF\\0é😀 ");
    report("it’s a test");`;
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const statements = translator.toMeta(result.translation, 'sql').main
      .statements;
    assert.deepEqual(
      statements.map(({ value }) => [value.kind, value.arguments[0].value]),
      [
        ['TextLength', '\uFEFF\0é😀 '],
        ['TextUtf8Length', '\uFEFF\0é😀 '],
        ['TextLength', 'it’s a test'],
        ['TextUtf8Length', 'it’s a test'],
      ]
    );
    const changed = result.translation.replace(' AS BLOB', ' AS TEXT');
    assert.throws(() => translator.toMeta(changed, 'sql'));
  });

  it('requires proven literal text and declines procedures with other effects', () => {
    for (const sql of [
      'SELECT length(NULL);',
      'SELECT length(12);',
      "SELECT length(CAST(unhex('ff') AS TEXT));",
      "SELECT length(CAST(unhex('00') AS TEXT));",
      "SELECT length(hex('é')) / 2.0;",
      "SELECT length(CAST(unhex(replace(hex('é'), '00', '80')) AS TEXT));",
    ]) {
      assert.throws(() => translator.toMeta(sql, 'sql'), undefined, sql);
    }
    const source = `function report(sample) {
      sample = "another value";
      console.log(Array.from(sample).length);
    }
    report("original value");`;
    assert.throws(
      () => translator.translate(source, 'javascript', 'sql'),
      /non-query-program/
    );
  });
});

describe('closed recursive SQLite queries', () => {
  const sql = `WITH RECURSIVE
    seeds(key, start, steps) AS (VALUES (7, 10, 2), (2, 1, 3)),
    moving(output_key, value, steps) AS (
      SELECT key, start, steps FROM seeds UNION ALL
      SELECT output_key, -value + steps, steps - 1 FROM moving WHERE steps > 0
    )
    SELECT value FROM moving WHERE steps <= 0 ORDER BY output_key ASC;`;

  it('lifts a loop with simultaneous updates and stable output ordering', () => {
    const result = checkEquivalence(translator, {
      source: sql,
      from: 'sql',
      to: 'javascript',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const tree = translator.toMeta(sql, 'sql');
    const loop = tree.functions[0].body.statements[0];
    assert.equal(loop.kind, 'While');
    assert.deepEqual(
      loop.body.statements.map(({ kind }) => kind),
      ['Declaration', 'Declaration', 'Assignment', 'Assignment']
    );
    assert.deepEqual(
      tree.main.statements.map(({ value }) => value.arguments[0].value),
      [1, 10]
    );
  });

  it('rejects ambiguous order, output cardinality, unsafe arithmetic and termination', () => {
    for (const [old, value, reason] of [
      ['(2, 1, 3)', '(7, 1, 3)', /distinct seed key/u],
      ['steps <= 0', 'steps < 0', /complement/u],
      ['-value + steps', 'value % 0', /zero divisor/u],
      ['-value + steps', '9007199254740991 + steps', /integer overflow/u],
      ['steps - 1', 'steps', /termination/u],
      ['-value + steps', 'output_key', /over the recursion state/u],
    ]) {
      assert.throws(
        () => translator.toMeta(sql.replace(old, value), 'sql'),
        reason
      );
    }
  });
});

describe('SQLite output from each scalar loop iteration', () => {
  const sql = readFileSync(
    new URL(
      '../../examples/rosetta/loops-while/loops-while.sql',
      import.meta.url
    ),
    'utf8'
  );
  const source = `let value = 1024;
    while (1 <= value) {
      console.log(value);
      value = Math.trunc(value / 2);
    }`;

  it('lifts the output effect inside the loop and writes ordered rows', () => {
    const lifted = checkEquivalence(translator, {
      source: sql,
      from: 'sql',
      to: 'javascript',
    });
    assert.ok(lifted.equivalent, JSON.stringify(lifted.differences));
    assert.match(lifted.translation, /while \([^)]+\) \{\n\s+console\.log/u);
    const emitted = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(emitted.equivalent, JSON.stringify(emitted.differences));
    assert.match(emitted.translation, /SELECT ut_key \+ 1,/u);
    assert.match(emitted.translation.trimEnd(), /ORDER BY ut_key;$/u);

    for (const [translation, equivalent] of [
      [sql, true],
      [sql.replace('SELECT amount FROM', 'SELECT amount + 1 FROM'), false],
    ]) {
      const readBack = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to: 'sql',
        translation,
      });
      assert.equal(readBack.equivalent, equivalent);
    }
  });

  it('keeps sequential recurrences isolated and in script order', () => {
    const independent = readFileSync(
      new URL(
        '../../examples/rosetta/loops-for-step/progression.sql',
        import.meta.url
      ),
      'utf8'
    );
    const [first, second] = independent.trim().split(/;\s+/u);
    const stepped = `let term = -4;
      while (term <= 7) {
        console.log(term);
        term = term + 3;
      }
      let multiple = 0;
      while (multiple <= 10) {
        console.log(multiple);
        multiple = multiple + 5;
      }`;
    const compare = (translation) =>
      checkEquivalence(translator, {
        source: stepped,
        from: 'javascript',
        to: 'sql',
        translation,
      });
    for (const translation of [undefined, independent]) {
      const result = compare(translation);
      assert.ok(result.equivalent, JSON.stringify(result.differences));
      assert.equal(result.translation.match(/WITH RECURSIVE/gu).length, 2);
    }
    assert.equal(compare(`${second}\n${first};`).equivalent, false);
    const linked = stepped.replace('let multiple = 0;', 'let multiple = term;');
    assertLinkedState(linked, '-4\n-1\n2\n5\n8\n');
  });

  it('requires a deterministic ordinal, guarded output and portable arithmetic', () => {
    for (const [before, after, reason] of [
      ['(0, 1024)', '(0, 1024), (1, 16)', /one ordered seed/u],
      ['visit + 1', 'visit + 2', /row key increment of one/u],
      [
        'WHERE 1 <= amount ORDER BY',
        'WHERE 0 <= amount ORDER BY',
        /match the recursive guard/u,
      ],
      ['ORDER BY visit', 'ORDER BY amount', /ordered by the seed key/u],
      ['amount / 2', 'amount / 0', /zero divisor/u],
      ['amount / 2', 'amount / 2.0', /portable integer arithmetic/u],
      ['amount / 2', 'amount', /termination/u],
    ]) {
      assert.throws(
        () => translator.toMeta(sql.replace(before, after), 'sql'),
        reason
      );
    }
    assert.throws(
      () =>
        translator.translate(
          source.replace('Math.trunc(value / 2)', 'value / 2'),
          'javascript',
          'sql'
        ),
      /non-query-program/u
    );
  });
});

// A dependency between loops or between assignments in one iteration must
// use ordered updates. Independent recurrence queries lose that dependency.
function assertLinkedState(source, expected) {
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  assert.match(result.translation, /WITH RECURSIVE ut_run/u);
  const back = translator.translate(result.translation, 'sql', 'javascript');
  const meta = translator.toMeta(back, 'javascript');
  if (!translationOnly) {
    assert.equal(observePortableOutput(meta), expected);
  }
}

describe('SQLite output from parallel loop state', () => {
  it('updates several columns from one prior row and keeps later queries independent', () => {
    const source = `let a = 0;
      let b = 1;
      while (a < 3) {
        console.log(b);
        const nextA = b;
        const nextB = a + b;
        a = nextA;
        b = nextB;
      }
      let remaining = 2;
      while (remaining > 0) {
        console.log(remaining);
        remaining = remaining - 1;
      }`;
    const emitted = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(emitted.equivalent, JSON.stringify(emitted.differences));
    assert.match(
      emitted.translation,
      /SELECT ut_key \+ 1, sqlite_state2, \(sqlite_state1 \+ sqlite_state2\)/u
    );
    assert.match(
      emitted.translation,
      /SELECT ut_key \+ 1, \(sqlite_state3 - 1\)/u
    );
    const formatted = emitted.translation.replace(
      'SELECT sqlite_state2 FROM ut_step WHERE (sqlite_state1 < 3) ORDER',
      'SELECT sqlite_state2\nFROM ut_step\nWHERE (sqlite_state1 < 3)\nORDER'
    );
    assert.notEqual(formatted, emitted.translation);
    assert.ok(
      checkEquivalence(translator, {
        source,
        from: 'javascript',
        to: 'sql',
        translation: formatted,
      }).equivalent
    );
    const rebound = source
      .replace('const nextA = b;', 'const a = b;')
      .replace('a = nextA;', 'a = a;');
    assert.throws(
      () => translator.translate(rebound, 'javascript', 'sql'),
      /Cannot reassign constant a/u
    );
    assertLinkedState(
      source.replace('const nextB = a + b;', 'const nextB = nextA + b;'),
      '1\n2\n4\n2\n1\n'
    );
    assertLinkedState(
      source.replace('a = nextA;', 'a = b;'),
      '1\n1\n2\n3\n2\n1\n'
    );
    assert.throws(
      () =>
        translator.translate(
          source.replace('let b = 1;', 'let b = -0;'),
          'javascript',
          'sql'
        ),
      /non-query-program/u
    );
  });
});

describe('SQLite output from nested counted loops', () => {
  const sql = readFileSync(
    new URL('../../examples/rosetta/loops-for/triangle.sql', import.meta.url),
    'utf8'
  );
  const source = `for (let width = 1; width < 6; width++) {
    for (let position = 0; position < width; position++) {
      process.stdout.write('*');
    }
    console.log('');
  }`;

  it('lifts both nested loops and writes their ordered complete rows', () => {
    for (const [from, to, input, translation] of [
      ['sql', 'javascript', sql, source],
      ['javascript', 'sql', source],
      ['javascript', 'sql', source.replace('position < width', 'position < 3')],
    ]) {
      const result = checkEquivalence(translator, {
        source: input,
        from,
        to,
        translation,
      });
      assert.equal(result.equivalent, true, JSON.stringify(result.differences));
    }
  });

  it('rejects altered seeds, steps, guards and row ordering', () => {
    for (const [before, after] of [
      ['WHERE 1 < 6', 'WHERE 2 < 6'],
      ['WHERE width + 1 < 6', 'WHERE width + 1 < 7'],
      ['position + 1', 'position + 2'],
      ['WHERE position >= width', 'WHERE position > width'],
      ['ORDER BY width ASC', 'ORDER BY width DESC'],
      ["SELECT width, 0, ''", "SELECT width, 0, '*'"],
    ]) {
      assert.throws(() => translator.toMeta(sql.replace(before, after), 'sql'));
    }
    assert.throws(() =>
      translator.toMeta(sql.replaceAll('< 6', '< 10000000'), 'sql')
    );
    for (const changed of [
      source.replace('width < 6', 'width < 10000000'),
      source.replace("console.log('');", ''),
    ]) {
      assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
    }
  });
});

describe('SQLite integer function compilation', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/sqlite-closed-integer-function.mjs',
      import.meta.url
    ),
    'utf8'
  );

  it('preserves ordered calls, loops and lazy branches in recursive SQL', () => {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    assert.match(result.translation, /WITH RECURSIVE[\s\S]+CASE WHEN/u);
    const rewrite = checkEquivalence(translator, {
      source: result.translation,
      from: 'sql',
      to: 'sql',
    });
    assert.ok(rewrite.equivalent, JSON.stringify(rewrite.differences));
    const changed = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
      translation: result.translation.replace(
        'SELECT sqlite_state3 FROM',
        'SELECT sqlite_state3 + 1 FROM'
      ),
    });
    assert.equal(changed.equivalent, false);
  });

  it('declines reached unsafe arithmetic, nontermination and signed zero', () => {
    const plain = source.replace('Math.abs(value)', 'value');
    for (const [before, after] of [
      ['total(1, 2)', 'total(1, 1)'],
      ['5 % (steps - 1)', '9007199254740991 + steps'],
      ['steps = steps - 1', 'steps = steps'],
      ['return value', 'return -value * 0'],
    ]) {
      assert.throws(
        () =>
          translator.translate(
            plain.replace(before, after),
            'javascript',
            'sql'
          ),
        /non-query-program/
      );
    }
  });
});

function translateNullableCase(test) {
  const sql = selection(test);
  return {
    sql,
    python: nativeExpression(translator.translate(sql, 'sql', 'python')),
    javascript: nativeExpression(
      translator.translate(sql, 'sql', 'javascript')
    ),
  };
}

describe('nullable SQL values', () => {
  for (const language of [
    'sql',
    'python',
    'javascript',
    'typescript',
    'csharp',
  ]) {
    it(`round trips every nullable operator through ${language}`, () => {
      for (const test of cases) {
        const source = selection(test);
        const meta = translator.toMeta(source, 'sql');
        const written = translator.fromMeta(meta, language);
        assert.ok(
          sameMeaning(meta, translator.toMeta(written, language)),
          `${source}: ${language}: ${written}`
        );
      }
    });
  }

  it('keeps nullable operations distinct from ordinary host operations', () => {
    const q = translator.toMeta(
      'SELECT NULL + age FROM people WHERE NOT age = 18;',
      'sql'
    ).main.statements[0].expression;
    assert.equal(q.projection.kind, 'SqlBinary');
    assert.equal(q.projection.left.kind, 'Null');
    assert.equal(q.condition.kind, 'SqlTruth');
    assert.equal(q.condition.operand.kind, 'SqlUnary');
    const ordinary = translator.toMeta(
      '[p + 1 for p in people if p > 0]',
      'python'
    ).main.statements[0].expression;
    assert.equal(ordinary.projection.kind, 'Binary');
    assert.equal(ordinary.condition.kind, 'Binary');
  });

  it('agrees with SQLite on nullable arithmetic, comparisons and every three-valued truth pair', () => {
    const people = [null, -7, -1, 0, 1, 2, 17, 18, 19].map((age) => ({ age }));
    const programs = cases.map(translateNullableCase);
    if (translationOnly) {
      return;
    }
    const results = native(
      'python3',
      'import json,sqlite3,sys\n' +
        'd=json.load(sys.stdin); people=d["people"]\n' +
        'db=sqlite3.connect(":memory:"); db.execute("create table people(age integer)")\n' +
        'db.executemany("insert into people values(?)",[(p["age"],) for p in people])\n' +
        'results=[]\nfor c in d["programs"]:\n exec(c["python"]["prefix"]); results.append([[r[0] for r in db.execute(c["sql"])],eval(c["python"]["expression"])])\nprint(json.dumps(results))',
      JSON.stringify({ people, programs })
    );
    const javascript = JSON.parse(
      execFileSync(
        'node',
        [
          '-e',
          `const people = ${JSON.stringify(people)};\n${nativeJavaScriptBatch(programs.map((p) => p.javascript))}`,
        ],
        { encoding: 'utf8', maxBuffer: 1024 * 1024 }
      )
    );
    results.forEach(([sqlite, python], i) => {
      assert.deepEqual(python, sqlite, programs[i].sql);
      assert.deepEqual(javascript[i], sqlite, programs[i].sql);
    });
  });

  it('matches the SQLite call sequence for a scalar BETWEEN', () => {
    const sql = 'SELECT sample() BETWEEN lower() AND upper() FROM people;';
    const { prefix, expression } = nativeExpression(
      translator.translate(sql, 'sql', 'javascript')
    );
    if (translationOnly) {
      return;
    }
    const sqlite = native(
      'python3',
      [
        'import json, sqlite3, sys',
        'db = sqlite3.connect(":memory:")',
        'db.execute("CREATE TABLE people(id)")',
        'db.execute("INSERT INTO people VALUES (0)")',
        'calls = []',
        'for name, value in [("sample", 1), ("lower", 0), ("upper", 2)]:',
        '    db.create_function(name, 0, lambda n=name, v=value: calls.append(n) or v)',
        'print(json.dumps([[row[0] for row in db.execute(sys.stdin.read())], calls]))',
      ].join('\n'),
      sql
    );
    const javascript = JSON.parse(
      execFileSync(
        'node',
        [
          '-e',
          `${prefix}
          const people = [0], calls = [];
          function sample() { calls.push('sample'); return 1; }
          function lower() { calls.push('lower'); return 0; }
          function upper() { calls.push('upper'); return 2; }
          console.log(JSON.stringify([${expression}, calls]));`,
        ],
        { encoding: 'utf8', maxBuffer: 4096 }
      )
    );
    assert.deepEqual(sqlite, [[1], ['sample', 'lower', 'upper']]);
    assert.deepEqual(javascript, sqlite);
  });

  it('uses each natural grammar vocabulary for NULL and SQL truth operations', () => {
    const source =
      'SELECT NULL + age FROM people WHERE NOT (age IS NULL) OR age IS NOT FALSE;';
    const meta = translator.toMeta(source, 'sql');
    for (const language of naturalLanguageIds()) {
      const written = translator.fromMeta(meta, language);
      for (const sql of [
        'SELECT NULL + 1 FROM people;',
        'SELECT NOT NULL FROM people;',
        'SELECT 1 FROM people WHERE NULL;',
        'SELECT 1 IS NOT FALSE FROM people;',
        'SELECT 1 BETWEEN 0 AND 2 FROM people;',
      ]) {
        const simple = translator.translate(sql, 'sql', language);
        assert.deepEqual(
          checkText(simple, language),
          [],
          `${language}: ${simple}`
        );
      }
      assert.ok(
        sameMeaning(meta, translator.toMeta(written, language)),
        `${language}: ${written}`
      );
    }
  });

  it('retains a range predicate through every natural grammar', () => {
    const meta = translator.toMeta(
      'SELECT age FROM people WHERE age BETWEEN NULL AND 2;',
      'sql'
    );
    for (const language of naturalLanguageIds()) {
      const written = translator.fromMeta(meta, language);
      assert.ok(
        sameMeaning(meta, translator.toMeta(written, language)),
        language
      );
    }
  });
});

describe('SQL value helper versions', () => {
  it('reads older value helpers and only trusts ranges from the extended helper', () => {
    for (const language of ['python', 'javascript', 'typescript', 'csharp']) {
      const meta = translator.toMeta('SELECT NULL FROM people;', 'sql');
      const written = translator.fromMeta(meta, language);
      const method = betweenMethods[language].replaceAll('$SQL$', 'UtSqlValue');
      assert.ok(written.includes(method), language);
      const legacy = written.replace(method, '');
      assert.ok(
        sameMeaning(meta, translator.toMeta(legacy, language)),
        language
      );
      assert.throws(
        () =>
          translator.toMeta(
            legacy.replace(
              'UtSqlValue.nullValue()',
              'UtSqlValue.between(1, 0, 2)'
            ),
            language
          ),
        /Unsupported SQL value library call/u
      );
    }
  });

  it('rejects a legacy Python helper that hides a newer helper of the same name', () => {
    const { prefix, expression } = nativeExpression(
      translator.translate(
        'SELECT 1 BETWEEN 0 AND 2 FROM people;',
        'sql',
        'python'
      )
    );
    const legacy = prefix.replace(
      betweenMethods.python.replaceAll('$SQL$', 'UtSqlValue'),
      ''
    );
    assert.throws(
      () =>
        translator.toMeta(
          `${prefix}\n\n${legacy}\n\n${expression}\n`,
          'python'
        ),
      /SQL value library/u
    );
  });
});

describe('literal SQL membership', () => {
  it('retains nonempty and empty choices in every controlled grammar', () => {
    const meta = translator.toMeta(
      'SELECT age IN (NULL, 18) FROM people WHERE age NOT IN ();',
      'sql'
    );
    const projection = meta.main.statements[0].expression.projection;
    assert.equal(projection.kind, 'SqlIn');
    assert.equal(projection.type, 'object');
    assert.deepEqual(
      projection.choices.elements.map(({ kind }) => kind),
      ['Null', 'Number']
    );
    for (const language of naturalLanguageIds()) {
      const written = translator.fromMeta(meta, language);
      assert.ok(
        sameMeaning(meta, translator.toMeta(written, language)),
        `${language}: ${written}`
      );
    }
  });

  it('requires a verified membership helper and nullary operands', () => {
    const meta = translator.toMeta('SELECT 1 IN (2) FROM people;', 'sql');
    for (const language of ['python', 'javascript', 'typescript', 'csharp']) {
      const written = translator.fromMeta(meta, language);
      const method = inMethods[language].replaceAll('$SQL$', 'UtSqlValue');
      const choice = language === 'python' ? 'lambda: 2' : '() => 2';
      assert.ok(written.includes(method), language);
      assert.ok(written.includes(choice), language);
      for (const invalid of [
        written.replace(method, ''),
        written.replace(choice, '2'),
      ]) {
        assert.throws(
          () => translator.toMeta(invalid, language),
          /Unsupported SQL value library call/u
        );
      }
    }
  });

  it('requires a comma-delimited list of scalar expressions', () => {
    for (const input of ['people', '(1,)', '(SELECT age FROM people)']) {
      assert.throws(() =>
        translator.toMeta(`SELECT age IN ${input} FROM people;`, 'sql')
      );
    }
  });
});

describe('SQL value helper contracts', () => {
  it('preserves Unicode source bytes and the verified helper production', () => {
    for (const language of ['python', 'javascript', 'typescript', 'csharp']) {
      const written = translator.translate(
        "SELECT 'é😀' FROM people WHERE age IS NULL;",
        'sql',
        language
      );
      const parsed = parseProgram(written, languageSyntax(language));
      assert.equal(parsed.syntax.children.map((n) => n.text).join(''), written);
      const bytes = Buffer.from(written);
      for (const child of parsed.syntax.children) {
        assert.equal(
          bytes.subarray(child.start, child.end).toString(),
          child.text
        );
      }
      assert.ok(
        parsed.syntax.productions.some((n) => n.rule === 'sqlValueLibrary')
      );
      assert.throws(() =>
        translator.toMeta(
          written.replace('numeric or NULL value', 'changed value'),
          language
        )
      );
    }
  });

  it('rejects JavaScript and TypeScript helpers with a changed return newline', () => {
    for (const language of ['javascript', 'typescript']) {
      const written = translator.translate(
        'SELECT NULL FROM people;',
        'sql',
        language
      );
      for (const newline of ['\n', '\u2028', '\u2029', '/* é😀\n */']) {
        assert.throws(() =>
          translator.toMeta(
            written.replace('return null;', `return${newline}null;`),
            language
          )
        );
      }
    }
  });

  it('retains ranges with Unicode whitespace and multiple independent helper libraries', () => {
    const { prefix, expression } = nativeExpression(
      translator.translate('SELECT NULL FROM people;', 'sql', 'javascript')
    );
    const source = `${prefix.replace('static nullValue', '/* é😀 */ static\u00a0nullValue')}\n${objpakRuntime.javascript.replaceAll('$SET$', 'UtObjpakSet').replace('static create', '/* é😀 */ static create')}\n${prefix.replaceAll('UtSqlValue', 'UtSqlValue_')}\n${expression};\n`;
    const parsed = parseProgram(source, languageSyntax('javascript'));
    assert.equal(parsed.syntax.children.map((n) => n.text).join(''), source);
    assert.equal(
      parsed.syntax.productions.filter((p) => p.concept === 'LibraryDefinition')
        .length,
      3
    );
    const bytes = Buffer.from(source);
    for (const child of parsed.syntax.children) {
      assert.equal(
        bytes.subarray(child.start, child.end).toString(),
        child.text
      );
    }
    assert.equal(
      translator.toMeta(source, 'javascript').main.statements[0].expression
        .projection.kind,
      'Null'
    );
  });

  it('avoids helper collisions and rejects reassignment, escaping, shadowing and unknown calls', () => {
    const source = 'SELECT NULL FROM UtSqlValue AS record;';
    for (const language of ['python', 'javascript', 'typescript', 'csharp']) {
      const meta = translator.toMeta(source, 'sql');
      const written = translator.fromMeta(meta, language);
      const raw = rewrite(meta, (part) =>
        part.kind === 'Name'
          ? { ...part, name: 'UtSqlValue' }
          : part.kind === 'Query'
            ? { ...part, variable: 'UtSqlValue_' }
            : part
      );
      assert.match(emitProgram(raw, language), /class UtSqlValue__/u);
      assert.ok(
        sameMeaning(meta, translator.toMeta(written, language)),
        language
      );
    }
    const { prefix, expression } = nativeExpression(
      translator.translate('SELECT NULL FROM people;', 'sql', 'javascript')
    );
    for (const body of [
      `UtSqlValue = 1;\n${expression};`,
      `UtSqlValue.binary = other;\n${expression};`,
      `const alias = UtSqlValue;\n${expression};`,
      'UtSqlValue.unknown();',
      'UtSqlValue.binary("wrong", 1, 2);',
      'people.map(UtSqlValue => UtSqlValue.nullValue());',
    ]) {
      assert.throws(
        () => translator.toMeta(`${prefix}\n${body}`, 'javascript'),
        /SQL value library/u
      );
    }
    assert.throws(
      () =>
        translator.translate(
          'SELECT NULL FROM people;',
          'sql',
          'javascript@es5'
        ),
      /ECMAScript 2015/u
    );
  });
});

describe('SQLite boolean script output', () => {
  it('round trips closed predicates and prints boolean text in SQLite', () => {
    const source = `console.log(7 < 9);
console.log(true);
console.log(false);
console.log((4 + 3) >= 8 || !true);
console.log((2 !== 3) && (6 % 4 === 2));
console.log((7 <= 9) === (8 > 9));`;
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    assert.match(
      result.translation,
      /SELECT iif\(\(7 < 9\), 'true', 'false'\);/u
    );
    if (translationOnly) {
      return;
    }
    const output = native(
      'python3',
      'import json,sqlite3,sys\n' +
        'db=sqlite3.connect(":memory:")\n' +
        'print(json.dumps([db.execute(line).fetchone()[0] for line in sys.stdin if line.strip()]))',
      result.translation
    );
    assert.deepEqual(output, [
      'true',
      'true',
      'false',
      'false',
      'true',
      'false',
    ]);
  });

  it('keeps numeric projections, nullable expressions and unsafe arithmetic distinct', () => {
    for (const projection of [
      '7 < 9',
      'TRUE',
      "iif(7 < 9, 'false', 'true')",
      "iif(NULL = 1, 'true', 'false')",
      "iif(3 % 0 = 0, 'true', 'false')",
      "iif(9007199254740991 + 1 > 0, 'true', 'false')",
      "iif(3, 'true', 'false')",
    ]) {
      assert.throws(() => translator.toMeta(`SELECT ${projection};`, 'sql'));
    }
  });
});
