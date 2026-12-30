import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [pages, selection, rust, candidates] = process.argv.slice(2);
if (
  !/^\d+(?:,\d+)*$/u.test(pages ?? '') ||
  !selection ||
  (candidates && pages.includes(','))
) {
  throw new Error(
    'Usage: probe-rosetta-targets.mjs PAGE[,PAGE...] LANGUAGES [RUST|-] [CANDIDATES.json]'
  );
}
const sources = candidates ? JSON.parse(readFileSync(candidates, 'utf8')) : {};
const engines = [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
];

function run(page, target, stage, verify) {
  const name = pages.includes(',') ? `${page}\t${target}` : target;
  if (process.env.ROSETTA_VERBOSE === '1') {
    console.error(`START\t${page}\t${target}\t${stage}`);
  }
  try {
    verify();
    console.log(`PASS\t${name}\t${stage}`);
  } catch (error) {
    process.exitCode = 1;
    const message = error.stderr?.trim() || error.message;
    const detail =
      process.env.ROSETTA_VERBOSE === '1' ? message : message.split('\n')[0];
    console.log(`FAIL\t${name}\t${stage}\t${detail}`);
  }
}

for (const page of pages.split(',')) {
  const task = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
      'utf8'
    )
  );
  for (const target of selection.split(',')) {
    const source = sources[target];
    if (source !== undefined) {
      run(page, target, 'native-source', () =>
        assertBehavior(observeProgram, source, target, task.runs)
      );
    }
    for (const engine of engines) {
      if (source !== undefined) {
        run(page, target, `${engine.name}-source`, () =>
          verifySource({ ...task, sources }, target, engine)
        );
      }
      run(page, target, `${engine.name}-target`, () =>
        verifyPair(task, target, engine)
      );
    }
  }
}
