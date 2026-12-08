import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2710.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const snapshots = readFileSync(
  new URL(
    '../../examples/rosetta/repeat-a-string/StringBuilderSnapshots.java',
    import.meta.url
  ),
  'utf8'
);
const expected = 'café\ncafé🌍café🌍\n';
const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}

for (const run of task.runs) {
  assert.equal(
    observeProgram(task.sources.java, 'java', run).stdout,
    run.stdout
  );
}
assert.equal(observeProgram(snapshots, 'java', {}).stdout, expected);

for (const engine of engines) {
  verifyPair(task, 'java', engine);
  verifySource(task, 'java', engine);
  console.log(`PASS ${engine.name} Rosetta Code Repeat a string Java source`);
  for (const target of ['javascript', 'python', 'typescript']) {
    const translated = engine.translate(snapshots, 'java', target);
    engine.assertMeaning(snapshots, translated, 'java', target);
    assert.equal(observeProgram(translated, target, {}).stdout, expected);
    console.log(
      `PASS ${engine.name} Java StringBuilder snapshots to ${target}`
    );
  }
}
