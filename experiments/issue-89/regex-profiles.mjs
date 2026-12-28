// Translate the TypeScript validator and execute its JavaScript readback.
// The separate Elixir probe executes the actual native sigil.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { createTranslator } from '../../js/src/index.js';
import { translationProfiles } from '../../scripts/parity/profiles.mjs';
import {
  inputs,
  expected,
  declaration,
  captured,
  validator,
  aliased,
  translate,
} from './regex-validator.mjs';

const profiles = translationProfiles(createTranslator());
// The SQL profile emits a parameterized query for each form. Run the query
// itself, including embedded newlines, independently of the SQL reader.
function checkSQLite(local, moduleTarget, aliasTarget, standalone) {
  const output = execFileSync(
    'python3',
    [
      '-c',
      `import json, sqlite3, sys
queries, inputs = json.load(sys.stdin)
results = {}
for encoding in ('UTF-8', 'UTF-16le', 'UTF-16be'):
    db = sqlite3.connect(':memory:')
    db.execute(f'PRAGMA encoding="{encoding}"')
    db.execute('CREATE TABLE sample(x)')
    results[encoding] = [[bool(db.execute(query, {key: value}).fetchone()[0])
                          for value in inputs] for query, key in queries]
print(json.dumps(results))`,
    ],
    {
      encoding: 'utf8',
      input: JSON.stringify([
        [
          [local, 'value'],
          [moduleTarget, 'value'],
          [aliasTarget, 'value'],
          [standalone, 'subject'],
        ],
        [...inputs, '䅁', 'a\0'],
      ]),
    }
  );
  const results = JSON.parse(output);
  for (const encoding of ['UTF-8', 'UTF-16le', 'UTF-16be']) {
    assert.deepEqual(
      results[encoding],
      Array(4).fill([...expected, false, false]),
      encoding
    );
  }
}

const selected = process.argv.length > 2 ? process.argv.slice(2) : profiles;
let passed = 0;
for (const id of selected) {
  let stage = 'emit';
  try {
    const target = translate(validator, 'typescript', id);
    stage = 'read';
    const output = translate(target, id, 'javascript');
    stage = 'execute';
    const valid = runInNewContext(`${output}\nvalid`);
    assert.deepEqual(
      inputs.map((value) => valid(value)),
      expected
    );
    stage = 'translate and execute aliased validator';
    const aliasTarget = translate(aliased, 'typescript', id);
    if (aliasTarget !== target) {
      const js = translate(aliasTarget, id, 'javascript');
      const validate = runInNewContext(`${js}\nvalid`);
      assert.deepEqual(
        inputs.map((value) => validate(value)),
        expected
      );
    }
    stage = 'emit captured validator';
    const moduleTarget = translate(captured, 'typescript', id);
    stage = 'read captured validator';
    const moduleJs =
      moduleTarget === target
        ? output
        : translate(moduleTarget, id, 'javascript');
    stage = 'execute captured validator';
    const check = runInNewContext(`${moduleJs}\nvalid`);
    assert.deepEqual(
      inputs.map((value) => check(value)),
      expected
    );
    stage = 'emit standalone literal';
    const standalone = translate(declaration, 'typescript', id);
    if (id.split('@')[0] === 'sql') {
      stage = 'execute SQLite predicates';
      checkSQLite(target, moduleTarget, aliasTarget, standalone);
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
