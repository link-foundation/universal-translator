import task from '../../examples/rosetta/790.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];

assertBehavior(observeProgram, task.source, 'javascript', task.runs);
for (const [target, source] of Object.entries(task.sources)) {
  try {
    assertBehavior(observeProgram, source, target, task.runs);
    for (const engine of engines) {
      verifySource(task, target, engine);
      verifyPair(task, target, engine);
      console.log(`${engine.name}: ${target} agrees on all nine divisors`);
    }
  } catch (error) {
    console.error(`${target}: ${error.stderr?.trim() || error.message}`);
    process.exitCode = 1;
  }
}
