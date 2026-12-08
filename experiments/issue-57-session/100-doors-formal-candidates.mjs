import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/564.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const files = {
  'javascript@es5': 'squares.js',
  sql: 'squares.sql',
};

const [, , selector, rust] = process.argv;
const targets = selector ? selector.split(',') : Object.keys(files);
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];

function check(target, stage, run) {
  try {
    run();
    console.log(`${target}\t${stage}\tPASS`);
  } catch (error) {
    const detail = (error.stderr?.trim() || error.message).split('\n')[0];
    console.error(`${target}\t${stage}\tFAIL\t${detail}`);
    process.exitCode = 1;
  }
}

for (const target of targets) {
  const file = files[target];
  const independent = file
    ? readFileSync(
        new URL(`100-doors-candidates/${file}`, import.meta.url),
        'utf8'
      )
    : task.sources[target];
  if (!independent) {
    throw new Error(`Unknown 100 doors candidate ${target}`);
  }
  const candidate = { ...task, sources: { [target]: independent } };
  check(target, 'native-source', () =>
    assertBehavior(observeProgram, independent, target, task.runs)
  );
  for (const engine of engines) {
    check(target, `${engine.name}-source`, () =>
      verifySource(candidate, target, engine)
    );
    check(target, `${engine.name}-target`, () =>
      verifyPair(candidate, target, engine)
    );
  }
}
