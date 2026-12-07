import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import task from '../../examples/rosetta/564.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const source = await readFile(
  new URL('../../examples/rosetta/100-doors/doors.f90', import.meta.url),
  'utf8'
);
assert.equal(source, task.sources.fortran);
assertBehavior(observeProgram, source, 'fortran', task.runs);
console.log('Native Fortran prints all ten squares');

const engines = [javascriptEngine()];
const [rustBinary] = process.argv.slice(2);
if (rustBinary) {
  engines.push(rustEngine(rustBinary));
}
for (const engine of engines) {
  verifySource(task, 'fortran', engine);
  verifyPair(task, 'fortran', engine);
  console.log(
    `${engine.name} verifies Fortran source, target and ontology read-back`
  );
}
