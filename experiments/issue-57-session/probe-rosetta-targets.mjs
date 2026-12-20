import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [page, selection, rust, candidates] = process.argv.slice(2);
if (!/^\d+$/u.test(page ?? '') || !selection) {
  throw new Error(
    'Usage: probe-rosetta-targets.mjs PAGE LANGUAGES [RUST|-] [CANDIDATES.json]'
  );
}
const task = JSON.parse(
  readFileSync(
    new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
    'utf8'
  )
);
const sources = candidates ? JSON.parse(readFileSync(candidates, 'utf8')) : {};
const engines = [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
];

function run(target, stage, verify) {
  try {
    verify();
    console.log(`PASS\t${target}\t${stage}`);
  } catch (error) {
    process.exitCode = 1;
    const message = error.stderr?.trim() || error.message;
    const detail =
      process.env.ROSETTA_VERBOSE === '1' ? message : message.split('\n')[0];
    console.log(`FAIL\t${target}\t${stage}\t${detail}`);
  }
}

for (const target of selection.split(',')) {
  const source = sources[target];
  if (source !== undefined) {
    run(target, 'native-source', () =>
      assertBehavior(observeProgram, source, target, task.runs)
    );
  }
  for (const engine of engines) {
    if (source !== undefined) {
      run(target, `${engine.name}-source`, () =>
        verifySource({ ...task, sources }, target, engine)
      );
    }
    run(target, `${engine.name}-target`, () =>
      verifyPair(task, target, engine)
    );
  }
}
