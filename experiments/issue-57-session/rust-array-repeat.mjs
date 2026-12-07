import { readFile } from 'node:fs/promises';
import task from '../../examples/rosetta/564.json' with { type: 'json' };
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const source = await readFile(
  new URL('../../examples/rosetta/100-doors/doors.rs', import.meta.url),
  'utf8'
);
if (source !== task.sources.rust) {
  throw new Error('The authored Rust source differs from the pinned contract');
}
assertBehavior(observeProgram, task.source, 'javascript', task.runs);
assertBehavior(observeProgram, source, 'rust', task.runs);
console.log('Native JavaScript and fixed Rust arrays print all ten squares');

const engines = [javascriptEngine()];
const [rustBinary] = process.argv.slice(2);
if (rustBinary) {
  engines.push(rustEngine(rustBinary));
}
for (const engine of engines) {
  verifySource(task, 'rust', engine);
  verifyPair(task, 'rust', engine);
  console.log(
    `${engine.name} verifies Rust source, target and ontology read-back`
  );
}
