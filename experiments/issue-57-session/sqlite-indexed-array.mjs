import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/564.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const independentlyWritten = read('sqlite-indexed-array.sql');
const mutations = read('sqlite-indexed-array.js');
const mutationRuns = [{ stdout: '4\n10\n11\n12\n' }];
const observe = (source, language, runs) =>
  assertBehavior(observeProgram, source, language, runs);

observe(independentlyWritten, 'sql', task.runs);
observe(mutations, 'javascript', mutationRuns);
const engines = [
  javascriptEngine(),
  ...(process.argv[2] ? [rustEngine(process.argv[2])] : []),
];
for (const engine of engines) {
  const lowered = engine.translate(mutations, 'javascript', 'sql');
  engine.assertMeaning(mutations, lowered, 'javascript', 'sql');
  observe(lowered, 'sql', mutationRuns);
  assert.throws(
    () => engine.translate(`${lowered}\nSELECT 99;`, 'sql', 'javascript'),
    /indexed SQLite recurrence must be the only query/iu
  );
  const lifted = engine.translate(independentlyWritten, 'sql', 'javascript');
  engine.assertMeaning(independentlyWritten, lifted, 'sql', 'javascript');
  observe(lifted, 'javascript', task.runs);
  console.log(
    `${engine.name} verified indexed updates, guarded scans and native output`
  );
}
