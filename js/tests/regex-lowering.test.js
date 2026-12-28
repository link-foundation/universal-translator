import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();
const cases = [
  'abc_X-7',
  '',
  'abc!',
  'abc\n',
  'é',
  '䅁', // Both bytes of U+4141 look like ASCII 'A' in UTF-16.
  'aš', // U+0161 has a low byte matching /a/.
  '愀a', // U+6100 has a high byte matching /a/.
  'a\0',
  '\0a',
  'a',
  'aa',
  'aaa',
  'baba',
];
const patterns = [
  /^[A-Za-z0-9_-]+$/u,
  /^a{1,2}$/,
  /^a+/,
  /a+$/,
  /a{2,3}/,
  /a*/,
];
function source(pattern) {
  return `function valid(value: string): boolean { return ${pattern}.test(value); }`;
}
const translate = (input, from, to) =>
  translator.translate(input, from, to, { allOrNothing: true });

it('executes prefix, suffix, full and unanchored regex predicates on SQLite and Python', () => {
  const rows = patterns.map((pattern) => [
    translate(source(pattern), 'typescript', 'sql'),
    translate(source(pattern), 'typescript', 'python'),
  ]);
  if (translationOnly) {
    return;
  }
  const result = execFileSync(
    'python3',
    [
      '-c',
      `import json, sqlite3, sys
cases, rows = json.load(sys.stdin)
databases = []
for encoding in ('UTF-8', 'UTF-16le', 'UTF-16be'):
    db = sqlite3.connect(':memory:')
    db.execute(f'PRAGMA encoding="{encoding}"')
    db.execute('CREATE TABLE sample(x)')
    assert db.execute('PRAGMA encoding').fetchone()[0].lower() == encoding.lower()
    databases.append(db)
results = []
for query, program in rows:
    namespace = {}
    exec(program, namespace)
    results.append([[namespace['valid'](s)] + [
        bool(db.execute(query, {'value': s}).fetchone()[0]) for db in databases
    ] for s in cases])
print(json.dumps(results))`,
    ],
    { encoding: 'utf8', input: JSON.stringify([cases, rows]) }
  );
  assert.deepEqual(
    JSON.parse(result),
    patterns.map((pattern) =>
      cases.map((value) => Array(4).fill(pattern.test(value)))
    )
  );
});

it('checks SQL predicate bounds against the original regex', () => {
  const sql = translate(source(patterns[0]), 'typescript', 'sql');
  assert.throws(() =>
    translate(sql.replace('run >= 1', 'run >= 0'), 'sql', 'javascript')
  );
});

it('keeps regex helper names distinct from user functions and nested bindings', () => {
  const source = `function regexMatch1(value: string): boolean { return /^x$/.test(value); }
function valid(value: string): boolean {
  const pattern = /^a$/;
  if (regexMatch1(value)) {
    const pattern = /^x$/;
    return pattern.test(value);
  }
  return pattern.test(value);
}`;
  const python = translate(source, 'typescript', 'python');
  const js = translate(python, 'python', 'javascript');
  if (translationOnly) {
    return;
  }
  const valid = runInNewContext(`${js}\nvalid`);
  assert.deepEqual(
    ['a', 'x', 'b'].map((s) => valid(s)),
    [true, true, false]
  );
});

it('bounds the generated predicate for redundant character ranges', () => {
  const pattern = `/^[${'a-z'.repeat(128)}]+$/u`;
  const python = translate(source(pattern), 'typescript', 'python');
  assert.equal(python.split('ut_scalar_compare(symbol,').length - 1, 2);
});

it('keeps the active regex across a conditional assignment', () => {
  const input = `function valid(value: string, change: boolean): boolean {
  let pattern = /^a$/;
  if (change) { pattern = /^b$/; }
  return pattern.test(value);
}`;
  const python = translate(input, 'typescript', 'python');
  if (translationOnly) {
    return;
  }
  const output = execFileSync('python3', ['-'], {
    input: `${python}\nfor change in [False, True]:
    for value in ['a', 'b']:
        print(int(valid(value, change)))`,
    encoding: 'utf8',
  });
  assert.equal(output, '1\n0\n0\n1\n');
});

it('isolates shadowed mutable regex bindings in Python', () => {
  const input = `function valid(value: string, change: boolean): boolean {
  let pattern = /^a$/;
  if (change) {
    let pattern = /^b$/;
    pattern = /^c$/;
    if (pattern.test(value)) { return true; }
  }
  return pattern.test(value);
}`;
  const python = translate(input, 'typescript', 'python');
  if (translationOnly) {
    return;
  }
  const output = execFileSync('python3', ['-'], {
    input: `${python}\nfor change in [False, True]:
    for value in ['a', 'b', 'c']:
        print(int(valid(value, change)))`,
    encoding: 'utf8',
  });
  assert.equal(output, '1\n0\n0\n1\n0\n1\n');
});
