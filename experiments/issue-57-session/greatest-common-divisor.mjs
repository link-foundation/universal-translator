import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
import { nativeProbeTargets } from './native-probe-targets.mjs';
import task from '../../examples/rosetta/790.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyContract,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [rust, selection = 'native'] = process.argv.slice(2);
if (selection !== 'controlled' && selection !== 'native') {
  throw new Error('Choose the native or controlled GCD fixtures');
}
const engines = [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
];
const names = engines.map((engine) => engine.name).join(' and ');
const controlled = new Set(controlledProfiles);

if (selection === 'controlled') {
  assertBehavior(observeProgram, task.source, 'javascript', task.runs);
  for (const target of controlled) {
    for (const engine of engines) {
      verifyPair(task, target, engine);
      verifySource(task, target, engine);
      console.log(
        `${engine.name} verified generated and independent ${target} GCD`
      );
    }
  }
  console.log(
    `${names} verified nine divisors in ${controlled.size} controlled profiles`
  );
} else {
  const targets = nativeProbeTargets(task);
  verifyContract(
    task,
    { title: 'Greatest common divisor' },
    engines,
    (error) => {
      console.error(error);
      process.exitCode = 1;
    },
    targets
  );
  if (!process.exitCode) {
    console.log(
      `${names} verified nine divisors in ${targets.length} independent sources and both binaries`
    );
  }
}
