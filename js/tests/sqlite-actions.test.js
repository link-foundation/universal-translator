import { translationOnly, itNative } from './translation-only.js';
import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { checkEquivalence, createTranslator } from '../src/index.js';
import wholeFile from '../../examples/rosetta/5191.json' with { type: 'json' };
import backup from '../../examples/rosetta/8068.json' with { type: 'json' };
import decimals from '../../examples/rosetta/6131.json' with { type: 'json' };
import reverseFile from '../../examples/rosetta/13766.json' with { type: 'json' };
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import scripts from '../../rust/tests/fixtures/sqlite-actions.json' with { type: 'json' };

const translator = createTranslator();
const python = (id) =>
  [
    'objects-and-concurrency/concurrent-computing',
    'objects-and-concurrency/sockets',
  ].includes(id);
const sourceOf = (id) =>
  readFileSync(
    new URL(
      `../../examples/programs/${id}.${python(id) ? 'py' : 'js'}`,
      import.meta.url
    ),
    'utf8'
  );
function execute(input, file = 'hello😀\r\n\nlast') {
  return execFileSync(
    'python3',
    [
      '-c',
      `import sqlite3,sys,subprocess,tempfile,os
db=sqlite3.connect(':memory:')
sql=sys.stdin.read()
if 'ut_parallel(' in sql or 'ut_exchange(' in sql:
    with tempfile.TemporaryDirectory() as tmp:
        library=tmp+'/ut_system.so'
        subprocess.run(['gcc', '-std=c11', '-pthread', '-shared', '-fPIC', '-Wall', '-Wextra', '-Werror', '-o',library,sys.argv[2]],check=True)
        if not hasattr(db,'enable_load_extension'):
            subprocess.run(['sqlite3','-init',os.devnull,'-batch','-bail','-noheader','-cmd','.load "'+library+'" sqlite3_utsystem_init',':memory:'],input=sql,text=True,check=True)
            sys.exit(0)
        db.enable_load_extension(True)
        db.load_extension(library)
        db.enable_load_extension(False)

files={'input.txt':sys.argv[1].encode()}
def writefile(path,text):
    files[path]=text.encode()
    return len(files[path])
db.create_function('readfile',1,files.get)
db.create_function('writefile',2,writefile)
statement=''
for char in sql:
    statement+=char
    if char==';' and sqlite3.complete_statement(statement):
        params={'ut_arguments':sys.argv[3]} if ':ut_arguments' in statement else {}
        for row in db.execute(statement,params):
            print(*row)
        statement=''
if 'output.txt' in files:
    print(files['output.txt'].decode(),end='')
assert not statement.strip()
assert not db.in_transaction
assert not list(db.execute("SELECT name FROM sqlite_temp_master"))
`,
      file,
      fileURLToPath(
        new URL('../../common-library/sqlite_system.c', import.meta.url)
      ),
      JSON.stringify(['one', "it's", '😀', '', '.quit']),
    ],
    { input, encoding: 'utf8' }
  );
}
function assertOutput(sql, expected) {
  if (!translationOnly) {
    assert.equal(execute(sql), expected);
  }
}
function javascriptOutput(source) {
  return execFileSync(
    process.execPath,
    ['--max-old-space-size=48', '--input-type=commonjs', '-'],
    { input: source, encoding: 'utf8' }
  );
}
const expected = {
  'objects-and-concurrency/concurrent-computing': '42\n22\n',
  'objects-and-concurrency/sockets': 'hé\nokay\n',
  'command-line-arguments': "one\nit's\n😀\n\n.quit\n",
  'real-array': '2\n3.75\n-40.5\n',
  'temperature-conversion': '99.5\n0.5\n37.5\n-17.5\n',
  'objects-and-concurrency/classes': '5\n7\n',
  'objects-and-concurrency/polymorphism': '16\n20\n',
  'callables/function-composition': '25\n17\n36\n',
  'callables/higher-order-functions': '28\n13\n',
  'callables/closures-value-capture': '16\n20\n26\n',
  'callables/apply-a-callback-to-an-array': '3\n6\n9\n',
  'leap-year': Array.from(
    { length: 17 },
    (_, i) =>
      `${1896 + i} is ${i % 4 === 0 && i !== 4 ? '' : 'not '}a leap year\n`
  ).join(''),
  'primality-by-trial-division':
    '2 3 5 7 11 13 17 19 23 29 31 37 41 43 47 '.replaceAll(' ', '\n'),
  factorial: [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800]
    .map((v, i) => `${i}! = ${v}\n`)
    .join(''),
  'reverse-a-string': '́e😀a\n',
  'read-a-file-line-by-line': 'hello😀\n\nlast\n',
  'write-entire-file': 'hello😀\r\n\nlast',
  'sum-and-product-of-an-array': 'Sum: 15\nProduct: 120\n',
  'greatest-element-of-a-list': 'The greatest element is 93\n',
  'linear-search': 'Found 53 at position 4\n',
  'bubble-sort': '1\n2\n3\n5\n7\n8\n9\n',
  'sieve-of-eratosthenes':
    '2\n3\n5\n7\n11\n13\n17\n19\n23\n29\n31\n37\n41\n43\n47\n53\n59\n61\n67\n71\n73\n79\n83\n89\n97\n',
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
        from: python(id) ? 'python' : 'javascript',
        to: 'sql',
        source: sourceOf(id),
      });
      assert.ok(checked.equivalent, JSON.stringify(checked.differences));
      assert.equal(checked.translation, sql);
      if (!translationOnly) {
        assert.equal(
          execute(sql),
          expected[id] ?? javascriptOutput(sourceOf(id))
        );
      }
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
    assertOutput(checked.translation, "amber 1\n 2\n𐀀%s's -73\n");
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

describe('SQLite integer arrays', () => {
  it('keeps indexed writes and subsequent reads in separate rows', () => {
    const source =
      'const a = [3, 4, 5]; a[1] = a[0] * a[2]; a[0] = a[1] + 8; console.log(a[0]);';
    const result = checkEquivalence(translator, {
      from: 'javascript',
      to: 'sql',
      source,
    });
    assert.ok(result.equivalent);
    assertOutput(result.translation, '23\n');
  });
  it('checks vector initialization, index ranges and every arithmetic step', () => {
    for (const source of [
      'const a = [2]; a[1] = 5; console.log(a[0]);',
      'const a = [2]; console.log(a[-1]);',
      'const a = [9007199254740991]; a[0] = a[0] + 1; console.log(a[0]);',
      'const a = new Array(1025).fill(1); console.log(a[2]);',
    ]) {
      assert.throws(() => translator.translate(source, 'javascript', 'sql'));
    }
    for (const [id, before, after] of [
      ['sieve-of-eratosthenes', "printf('%d,', 1)", "printf('%d;', 1)"],
      ['bubble-sort', "printf('$[%d]'", "printf('$[%s]'"],
      ['bubble-sort', 'json_set(v_numbers', 'json_set(v_count'],
    ]) {
      const changed = scripts[id].replace(before, after);
      assert.notEqual(changed, scripts[id]);
      assert.throws(() => translator.toMeta(changed, 'sql'));
    }
  });
});

itNative('separates CRLF and LF and preserves unterminated final lines', () => {
  const sql = scripts['read-a-file-line-by-line'];
  for (const [input, output] of [
    ['', ''],
    ['\n', '\n'],
    ['a\n\n', 'a\n\n'],
    ['a\r\nb', 'a\nb\n'],
  ]) {
    assert.equal(execute(sql, input), output);
  }
});

it('keeps receiver identity and snapshots earlier method results', () => {
  const source = sourceOf('objects-and-concurrency/classes').replace(
    'first.increase(2);',
    'const saved = first.read(); const alias = first; alias.increase(2); console.log(saved);'
  );
  const result = checkEquivalence(translator, {
    from: 'javascript',
    to: 'sql',
    source,
  });
  assert.ok(result.equivalent);
  assertOutput(result.translation, '3\n5\n7\n');
});
it('refuses static call expansion if an arithmetic step overflows', () => {
  const source = sourceOf('callables/higher-order-functions').replace(
    'operation, 7',
    'operation, 9007199254740991'
  );
  assert.throws(() => translator.translate(source, 'javascript', 'sql'));
});

it('round trips exact fractional literals through SQLite fixed-point output', () => {
  for (const [source, expected] of [
    [decimals.source, decimals.runs[0].stdout],
    ['console.log(1.5);', '1.5\n'],
    ['// Print in JavaScript.\nconsole.log(1.5);', '1.5\n'],
  ]) {
    const route = { source, from: 'javascript', to: 'sql' };
    const result = checkEquivalence(translator, route);
    assert.ok(result.equivalent);
    assertOutput(result.translation, expected);
    const changed = checkEquivalence(translator, {
      ...route,
      translation: result.translation.replace(
        /SELECT (8|24) AS/u,
        'SELECT 25 AS'
      ),
    });
    assert.equal(changed.equivalent, false);
  }
});

it('checks exact divisibility and the output precision of SQLite fixed-point arithmetic', () => {
  const source = sourceOf('temperature-conversion');
  for (const s of [
    source.replace('37.5', '37.1'),
    source.replace('99.5', '99.0'),
    source.replace('/ 5.0', '/ 0.0'),
    sourceOf('real-array').replace('1, 2.5', '1, 2.501'),
  ]) {
    assert.throws(() => translator.translate(s, 'javascript', 'sql'));
  }
  const checked = checkEquivalence(translator, {
    from: 'javascript',
    to: 'sql',
    source: sourceOf('real-array')
      .replace('2.75', '0.0625')
      .replace('measurements[1] -', 'measurements[0] -'),
  });
  assert.ok(checked.equivalent);
  assertOutput(checked.translation, '2\n1.0625\n-41.9375\n');
  for (const [before, after] of [
    ['%.14g', '%.1g'],
    ['16.0', '16'],
    ['16.0', '15.0'],
  ]) {
    const changed = scripts['real-array'].replace(before, after);
    assert.notEqual(changed, scripts['real-array']);
    assert.throws(() => translator.toMeta(changed, 'sql'));
  }
});

it('runs renamed recurrences with changed ranges, labels, Unicode and output multiplicity', () => {
  const variants = [
    sourceOf('ackermann-function')
      .replaceAll('ackermann', 'nested')
      .replace('second = 0', 'second = 2')
      .replace('second <= 4', 'second <= 3'),
    sourceOf('towers-of-hanoi')
      .replace('(4, 1, 3, 2)', '(3, 6, 9, 8)')
      .replace('Move disk', '%s move'),
    sourceOf('mutual-recursion')
      .replace('index = 0', 'index = 3')
      .replace('index < 20', 'index < 24'),
    sourceOf('perfect-numbers')
      .replaceAll('isPerfect', 'equalToSum')
      .replace('number = 1', 'number = 6')
      .replace('10000', '500'),
    `${sourceOf('palindrome-detection').replace(
      "'yes'",
      '"it\'s %s"'
    )}\nconsole.log(palindrome("a'😀'a"));`,
    `${sourceOf(
      'count-occurrences-of-a-substring'
    )}\nconsole.log(occurrences("a'a'a'a'","a'"));`,
  ];
  for (const source of variants) {
    const result = checkEquivalence(translator, {
      from: 'javascript',
      to: 'sql',
      source,
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    if (!translationOnly) {
      assert.equal(execute(result.translation), javascriptOutput(source));
    }
  }
});
it('refuses altered recursive work, out-of-range inputs and unmatched SQL suffixes', () => {
  for (const source of [
    sourceOf('ackermann-function').replace('first <= 3', 'first <= 4'),
    sourceOf('towers-of-hanoi').replace('count - 1', 'count - 2'),
    sourceOf('palindrome-detection').replace(
      "return 'no';",
      "console.log(3); return 'no';"
    ),
  ]) {
    assert.throws(() => translator.translate(source, 'javascript', 'sql'));
  }
  for (const [id, before, after] of [
    ['ackermann-function', 'x + 1 < 4', 'x + 1 < 5'],
    ['mutual-recursion', 'i + 1 < 20', 'i + 1 < 21'],
    ['count-occurrences-of-a-substring', 'n + 1', 'n + 2'],
    ['palindrome-detection', "'yes'", "'different'"],
    ['towers-of-hanoi', "path || '1';", "path || '1'; SELECT 1;"],
  ]) {
    const changed = scripts[id].replace(before, after);
    assert.notEqual(changed, scripts[id]);
    assert.throws(() => translator.toMeta(changed, 'sql'));
  }
});

it('runs changed worker operations and validates byte counts on local TCP streams', () => {
  const workers = sourceOf('objects-and-concurrency/concurrent-computing')
    .replace('6 * 7', '70 - 100')
    .replace('2 * 11', '20 + 31');
  const sockets = sourceOf('objects-and-concurrency/sockets')
    .replace('"hé"', '"😀a"')
    .replace('stream, 3', 'stream, 5');
  for (const [source, output] of [
    [workers, '-30\n51\n'],
    [sockets, '😀a\nokay\n'],
  ]) {
    const result = checkEquivalence(translator, {
      from: 'python',
      to: 'sql',
      source,
    });
    assert.ok(result.equivalent);
    assertOutput(result.translation, output);
  }
  assert.throws(() =>
    translator.translate(
      sockets.replace('stream, 5', 'stream, 4'),
      'python',
      'sql'
    )
  );
  assert.throws(() =>
    translator.translate(
      workers.replace('70 - 100', '70 / 100'),
      'python',
      'sql'
    )
  );
});

describe('SQLite collections', () => {
  function translate(file, change = (source) => source) {
    const source = change(
      readFileSync(
        new URL(`../../examples/programs/collections/${file}`, import.meta.url),
        'utf8'
      )
    );
    const from = file.endsWith('.rs') ? 'rust' : 'javascript';
    const checked = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(checked.equivalent, JSON.stringify(checked.differences));
    return checked.translation;
  }
  for (const [file, output] of Object.entries({
    'array-growth.js': '3\n3\n',
    'empty-array-growth.rs': '1\n3\n',
    'empty-collections.js': '0 0 0\n',
    'numeric-array-arguments.js': '9.25\n7\n0\n8\n',
    'numeric-array-assumed-shape.js': '4\n0\n8\n',
    'numeric-array-counts.js': '0\n2.25\n23.3125\n7.3125\n8\n',
    'numeric-array-lengths.js': '2.25\n1.5\n4\n0\n1\n0\n0\n',
    'record-sorts.rs': 'south false 3.5\n',
    'record-write.js': '9 2\n',
    'stack-in-branch.js': 'one\n',
  })) {
    it(`runs ${file}`, () => {
      const sql = translate(file);
      assertOutput(sql, output);
    });
  }
  it('keeps loop bounds, index reads and products in SQLite', () => {
    const sql = translate('numeric-array-counts.js', (s) =>
      s.replaceAll('squares', 'norm').replaceAll('-2.25', '-1.25')
    );
    assert.match(sql, /json_extract/u);
    assert.match(sql, /\* /u);
    assertOutput(sql, '0\n2.25\n19.8125\n3.8125\n8\n');
    assert.throws(
      () =>
        translate('numeric-array-counts.js', (s) =>
          s.replace('samples, 3', 'samples, 4')
        ),
      /does not support/u
    );
  });
  it('preserves numeric text and verifies conditional occupancy on readback', () => {
    const sql = translate('stack-in-branch.js', (s) =>
      s.replace("'one'", "'007'")
    );
    assertOutput(sql, '007\n');
    const skipped = sql.replace('= 0 ;', '= 1 ;');
    assertOutput(skipped, '');
    assert.throws(() => translator.toMeta(skipped, 'sql'));
    assert.throws(() =>
      translator.toMeta(sql.replace('CAST ( value AS TEXT )', 'value'), 'sql')
    );
  });
  it('checks membership when the key is present', () => {
    const sql = translate('empty-collections.js', (s) =>
      s
        .replace('mapCreate,', 'mapCreate, mapSet,')
        .replace('if (', "mapSet(colors, 'blue', 42);\nif (")
    );
    assertOutput(sql, '');
  });
});

it('preserves ordered text bindings in SQLite joins and checks each read', () => {
  const source =
    'const left = "it\'s"; const right = "😀"; console.log(`${right} || ${left}:${right}`);';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(result.equivalent);
  const sql = result.translation;
  assertOutput(sql, "😀 || it's:😀\n");
  const changed = sql.replace('FROM v_left', 'FROM v_missing');
  assert.notEqual(changed, sql);
  assert.throws(() => translator.toMeta(changed, 'sql'));
});

describe('SQLite typed scalar operations', () => {
  for (const [from, source, expected] of [
    [
      'javascript',
      'const x = 7.5; console.log(x + 2.5); console.log(x % 2); console.log(x ** 2); console.log(x / 2); console.log(-x); console.log(x > 2);',
      '10\n1.5\n56.25\n3.75\n-7.5\ntrue\n',
    ],
    [
      'javascript',
      'const x = true; console.log(x && false); console.log(x !== false);',
      'false\ntrue\n',
    ],
    [
      'javascript',
      'const x = "007"; console.log(x === "7"); console.log(x !== "007");',
      'false\nfalse\n',
    ],
    ['python', 'x = -7\nprint(x // 2)\nprint(x % 2)\n', '-4\n1\n'],
    ['python', 'x = 7\nprint(x // -2)\nprint(x % -2)\n', '-4\n-1\n'],
  ]) {
    it(`executes ${source.split(/[;\n]/u)[0]}`, () => {
      const result = checkEquivalence(translator, { source, from, to: 'sql' });
      assert.ok(result.equivalent);
      assertOutput(result.translation, expected);
    });
  }
  it('checks repeated divisors, operand types and whole-result casts', () => {
    for (const [from, source, before, after] of [
      ['python', 'x = -7\nprint(x // 2)\n', '/ 2', '/ 3'],
      [
        'javascript',
        'const x = true; console.log(x && false);',
        'AND FALSE',
        'AND 0',
      ],
      ['javascript', 'const x = 7.5; console.log(x + 2.5);', '+ 2.5', '+ 2.25'],
      ['javascript', 'const x = 7.5; console.log(x / 2);', '/ 2', '/ 0'],
      [
        'javascript',
        'const x = 7.5; console.log(x / 2);',
        '7.5',
        '7.5000000000000001',
      ],
    ]) {
      const { translation } = checkEquivalence(translator, {
        source,
        from,
        to: 'sql',
      });
      const changed = translation.replace(before, after);
      assert.notEqual(changed, translation);
      assert.throws(() => translator.toMeta(changed, 'sql'));
    }
  });
});

it('executes named powers and rechecks the exponent on SQLite readback', () => {
  for (const [base, exponent, expected] of [
    [0, 0, '1'],
    [0, 3, '0'],
    [2, 3, '8'],
    [2, -3, '0.125'],
    [1, 32, '1'],
  ]) {
    const source = `const factor = ${base}; const degree = ${exponent}; console.log(factor ** degree);`;
    const { equivalent, translation } = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(equivalent, source);
    assert.match(translation, /pow .*FROM v_factor .*FROM v_degree/u);
    assertOutput(translation, `${expected}\n`);
    if (exponent === 0 || exponent === 32) {
      const changed = translation.replace(
        `v_degree AS SELECT ${exponent}`,
        `v_degree AS SELECT ${exponent === 0 ? -1 : 33}`
      );
      assert.notEqual(changed, translation);
      assert.throws(() => translator.toMeta(changed, 'sql'));
    }
  }
});

it('captures indexed reads when a SQLite array is initialized', () => {
  const source = `<?php
$xs = [1, 2];
if ($xs[0] === 1) { $xs[0] = 7; }
$ys = $xs;
$xs[0] = 5;
$zs = $ys;
$ys[1] = 3;
echo $zs[1] . "\\n";
echo $ys[0] . "\\n";`;
  const { translation, equivalent } = checkEquivalence(translator, {
    source,
    from: 'php',
    to: 'sql',
  });
  assert.ok(equivalent);
  assertOutput(translation, '2\n7\n');
  const smaller = translation.replace('json_array(1, 2)', 'json_array(1)');
  assert.notEqual(smaller, translation);
  assert.throws(() => translator.toMeta(smaller, 'sql'));
});

it('checks reads against the current SQLite array after rebinding', () => {
  const source = `let xs = [1, 2];
console.log(xs[1]);
xs = [8, 9, 10];
xs[1] = 7;
console.log(xs[1]);
console.log(xs.length);
xs = [5];
console.log(xs[0]);`;
  const { translation, equivalent } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(equivalent);
  assertOutput(translation, '2\n7\n3\n5\n');
  const smaller = translation.replace('json_array(8, 9, 10)', 'json_array(8)');
  assert.notEqual(smaller, translation);
  assert.throws(() => translator.toMeta(smaller, 'sql'));
  assert.throws(() =>
    translator.translate(`${source}\nconsole.log(xs[1]);`, 'javascript', 'sql')
  );
});

it('resets loop-local vectors and follows read-only SQLite cursor tables', () => {
  const source = `const next = [2, 3, 1];
let cursor = 0;
while (cursor < 3) {
  const seen = [7, 8, 9];
  console.log(seen[cursor]);
  seen[2] = 0;
  cursor = next[cursor];
}`;
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(checked.equivalent, JSON.stringify(checked.differences));
  assertOutput(checked.translation, '7\n9\n8\n');
  for (const changed of [
    source.replace('2, 3, 1', '2, 3, 0'),
    source.replace('7, 8, 9', '7, 8'),
    source.replace('seen[2] = 0;', 'next[1] = 3;'),
    `${source}\nconsole.log(seen[0]);`,
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('renders zero-length filled arrays without a trailing element', () => {
  const source = 'const xs = new Array(0).fill(7); console.log(xs.length);';
  const { translation, equivalent } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(equivalent);
  assert.match(translation, /json_array\(\)/);
  assertOutput(translation, '0\n');
  for (const changed of [
    source.replace('xs.length', 'xs[0]'),
    source.replace('(0)', '(-1)'),
    source.replace('(0)', '(1025)'),
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('budgets recursive SQLite rows by the size of the lookup tables', () => {
  const source = `const size = 1;
const table = new Array(size).fill(7);
let n = 0;
let total = 0;
while (n < 6000) {
  total += table[0];
  n++;
}
console.log(total);`;
  const { translation, equivalent } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(equivalent);
  assertOutput(translation, '42000\n');
  const wide = source.replace('size = 1', 'size = 1024');
  assertOutput(translator.translate(wide, 'javascript', 'sql'), '42000\n');
  const long = source.replace('6000', '40000');
  assertOutput(translator.translate(long, 'javascript', 'sql'), '280000\n');
  for (const changed of [
    wide
      .replace('fill(7)', 'fill(9007199254740991)')
      .replace('total +=', 'total ='),
    source.replace('table[0]', 'table[Math.trunc(n / 5999)]'),
    long.replace('size = 1', 'size = 1024').replace('fill(7)', 'fill(1234)'),
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('checks nested SQLite array operands in reads, writes and allocation sizes', () => {
  const source = `const order = [1, 0];
const values = [3, 5];
const counts = new Array(order[0] + 1).fill(0);
counts[order[1]] = values[order[order[0]]];
console.log(counts[order[1]]);
console.log(values[order[1] + 1]);`;
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(checked.equivalent, JSON.stringify(checked.differences));
  assertOutput(checked.translation, '3\n5\n');
  for (const changed of [
    source.replace('1, 0', '1, 2'),
    source.replace('order[order[0]]', 'order[order[0] + 1]'),
    source.replace('order[0] + 1', 'order[0] + 1024'),
    source.replace('order[1] + 1', 'order[1] - 1'),
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
  const invalid = checked.translation.replace(
    'json_array(1, 0)',
    'json_array(1, 2)'
  );
  assert.notEqual(invalid, checked.translation);
  assert.throws(() => translator.toMeta(invalid, 'sql'));
});

it('advances a SQLite cursor from a bounded stack pop', () => {
  const source = `const stack = [0, 0];
let top = 0;
let cursor = 1;
while (cursor > 0) {
  console.log(cursor);
  if (cursor < 3) {
    stack[top] = cursor + 1;
    top = top + 1;
  }
  cursor = 0;
  if (top > 0) {
    top = top - 1;
    cursor = stack[top];
  }
}`;
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(checked.equivalent, JSON.stringify(checked.differences));
  assertOutput(checked.translation, '1\n2\n3\n');
  for (const changed of [
    source.replace('top = top - 1;', ''),
    source.replace('top = top + 1;', 'top = top + 2;'),
    source.replace('stack[top] =', 'stack[0] ='),
    source.replace('top > 0', 'top >= 0'),
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('prints entire SQLite files through a byte-counted write including NUL and trailing newlines', () => {
  for (const from of ['javascript', 'rust']) {
    const source =
      from === 'javascript'
        ? wholeFile.source
        : translator.translate(wholeFile.source, 'javascript', from);
    const { translation, equivalent } = checkEquivalence(translator, {
      source,
      from,
      to: 'sql',
    });
    assert.ok(equivalent);
    assert.match(translation, /ut_emit \( value \)/u);
    const readback = translator.translate(translation, 'sql', 'javascript');
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), readback, 'javascript', wholeFile.runs);
    }
    assert.throws(() =>
      translator.toMeta(translation.replace('ut_emit', 'length'), 'sql')
    );
  }
});

it('reverses SQLite file lines only for a complete descending traversal', () => {
  for (const from of ['javascript', 'rust']) {
    const source =
      from === 'javascript'
        ? reverseFile.source
        : translator.translate(reverseFile.source, 'javascript', from);
    const { translation, equivalent } = checkEquivalence(translator, {
      source,
      from,
      to: 'sql',
    });
    assert.ok(equivalent);
    assert.match(translation, /ORDER BY i DESC/u);
    const readback = translator.translate(translation, 'sql', 'javascript');
    if (!translationOnly) {
      assertBehavior(
        fixtureObserver(),
        readback,
        'javascript',
        reverseFile.runs
      );
    }
    assert.throws(() =>
      translator.toMeta(translation.replace('DESC', 'ASC'), 'sql')
    );
  }
  for (const changed of [
    reverseFile.source.replace('remaining > 0', 'remaining > 1'),
    reverseFile.source.replace('remaining--;', 'remaining = remaining - 2;'),
    reverseFile.source.replace('lines[remaining]', 'lines[0]'),
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});
it('resolves symlink chains before backing up and replacing a file', () => {
  const route = { source: backup.source, from: 'javascript', to: 'sql' };
  const report = checkEquivalence(translator, route);
  assert.ok(report.equivalent, JSON.stringify(report.differences));
  const sql = report.translation;
  assert.ok(sql.includes("ut_real_path('original')"));
  assert.equal(
    checkEquivalence(translator, {
      ...route,
      translation: sql.replace("'original'", "'other'"),
    }).equivalent,
    false
  );
  if (!translationOnly) {
    const observe = fixtureObserver();
    assertBehavior(observe, sql, 'sql', backup.runs);
    assertBehavior(
      observe,
      "SELECT ut_real_path('link') = ut_real_path('target');",
      'sql',
      [{ files: { target: '' }, symlinks: { link: 'target' }, stdout: '1\n' }]
    );
  }
});
