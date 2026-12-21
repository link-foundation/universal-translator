import task from '../../examples/rosetta/564.json' with { type: 'json' };
import {
  observeProgram,
  selectTargets,
} from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const targets = selectTargets({
  group: process.env.NATIVE_TARGET_GROUP,
  targets: [
    'cpp',
    'go',
    'java',
    'kotlin',
    'php',
    'ruby',
    'swift',
    'typescript',
  ],
});

function check(label, run) {
  try {
    run();
    console.log(label);
  } catch (error) {
    console.error(`${label}: ${error.stderr?.trim() || error.message}`);
    process.exitCode = 1;
  }
}

for (const target of targets) {
  check(`Native ${target} prints all ten squares`, () =>
    assertBehavior(observeProgram, task.sources[target], target, task.runs)
  );
  for (const engine of engines) {
    check(`${engine.name} verifies the independent ${target} source`, () =>
      verifySource(task, target, engine)
    );
    check(`${engine.name} verifies the generated ${target} target`, () =>
      verifyPair(task, target, engine)
    );
  }
}
