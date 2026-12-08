import { existsSync, readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const directory = new URL('../../examples/rosetta/', import.meta.url);
const task = JSON.parse(readFileSync(new URL('563.json', directory), 'utf8'));
const engines = [javascriptEngine(), rustEngine(process.argv[2])];
const files = {
  arm64: 'print-cycle.arm64',
  cil: 'PrintCycle.il',
  gas: 'print-cycle.s',
  jvm: 'PrintCycle.j',
  llvm: 'print-cycle.ll',
  nasm: 'print-cycle.asm',
};
const targets = process.argv[3]?.split(',') ?? Object.keys(files);

for (const target of targets) {
  const file = new URL(`fizzbuzz/${files[target]}`, directory);
  if (!existsSync(file)) {
    throw new Error(`Missing independent source fixture for ${target}`);
  }
  const source = readFileSync(file, 'utf8');
  const independent = { ...task, sources: { [target]: source } };
  const stages = [
    [
      'native source',
      () => assertBehavior(observeProgram, source, target, task.runs),
    ],
    ...engines.flatMap((engine) => [
      [
        `${engine.name} source`,
        () => verifySource(independent, target, engine),
      ],
      [`${engine.name} target`, () => verifyPair(task, target, engine)],
    ]),
  ];
  for (const [label, run] of stages) {
    try {
      run();
      console.log(`PASS ${target} ${label}`);
    } catch (error) {
      console.error(`FAIL ${target} ${label} ${error.message}`);
      process.exitCode = 1;
    }
  }
}
