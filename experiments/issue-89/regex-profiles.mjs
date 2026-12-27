// Translate the TypeScript validator and execute its JavaScript readback.
// The separate Elixir probe executes the actual native sigil.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import {
  createTranslator,
  languages,
  machineTargetIds,
  naturalLanguageIds,
} from '../../js/src/index.js';
import { versionsOf } from '../../js/src/formal/versions.js';
import { rustEngine } from '../../scripts/check-rosetta.mjs';

const translator = process.env.UT_RUST ? null : createTranslator();
const translate = translator
  ? (input, from, to) =>
      translator.translate(input, from, to, { allOrNothing: true })
  : rustEngine(process.env.UT_RUST).translate;
const profiles = [
  ...Object.keys(languages),
  ...Object.keys(languages).flatMap((id) =>
    versionsOf(id).map(({ version }) => `${id}@${version}`)
  ),
  ...machineTargetIds,
  ...naturalLanguageIds(),
];
const declaration = 'const pattern = /^[A-Za-z0-9_-]+$/u;';
const source = `function valid(value: string): boolean {
    ${declaration}
    return pattern.test(value);
}`;
const inputs = ['abc_X-7', '', 'abc!', 'abc\n', 'é'];
const expected = [true, false, false, false, false];

// The SQL profile emits a parameterized query for each form. Run the query
// itself, including embedded newlines, independently of the SQL reader.
function checkSQLite(validator, standalone) {
  const output = execFileSync(
    'python3',
    [
      '-c',
      `import json, sqlite3, sys
queries, inputs = json.load(sys.stdin)
db = sqlite3.connect(':memory:')
print(json.dumps([[bool(db.execute(query, {key: value}).fetchone()[0])
                   for value in inputs] for query, key in queries]))`,
    ],
    {
      encoding: 'utf8',
      input: JSON.stringify([
        [
          [validator, 'value'],
          [standalone, 'subject'],
        ],
        inputs,
      ]),
    }
  );
  assert.deepEqual(JSON.parse(output), [expected, expected]);
}

const selected = process.argv.length > 2 ? process.argv.slice(2) : profiles;
let passed = 0;
for (const id of selected) {
  let stage = 'emit';
  try {
    const target = translate(source, 'typescript', id);
    stage = 'read';
    const output = translate(target, id, 'javascript');
    stage = 'execute';
    const valid = runInNewContext(`${output}\nvalid`);
    assert.deepEqual(
      inputs.map((value) => valid(value)),
      expected
    );
    stage = 'emit standalone literal';
    const standalone = translate(declaration, 'typescript', id);
    if (id.split('@')[0] === 'sql') {
      stage = 'execute SQLite predicates';
      checkSQLite(target, standalone);
    }
    stage = 'read standalone literal';
    const readback = translate(standalone, id, 'javascript');
    stage = 'execute standalone literal';
    const pattern = runInNewContext(`${readback}\npattern`);
    assert.deepEqual(
      inputs.map((value) =>
        typeof pattern === 'function' ? pattern(value) : pattern.test(value)
      ),
      expected
    );
    console.log('ok', id);
    passed++;
  } catch (error) {
    console.error(id, stage, error.message.split('\n')[0].slice(0, 160));
    process.exitCode = 1;
  }
}
console.log(`${passed}/${selected.length} passed`);
