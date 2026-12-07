import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/790.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

// Each stage runs even when another fails. For draft programs, pass a JSON
// object mapping target identifiers to independently written source strings.
const [targetList, rust, candidatesFile] = process.argv.slice(2);
if (!targetList) {
  throw new Error('Provide a comma-separated list of target identifiers');
}
const sources = candidatesFile
  ? JSON.parse(readFileSync(candidatesFile, 'utf8'))
  : task.sources;
const fixture = { ...task, sources };
const engines = [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
];

for (const target of targetList.split(',')) {
  const source = sources[target];
  if (typeof source !== 'string') {
    throw new Error(`Missing candidate source for ${target}`);
  }
  const stages = [
    [
      'native source',
      () => assertBehavior(observeProgram, source, target, task.runs),
    ],
    ...engines.flatMap((engine) => [
      [
        `${engine.name} independent`,
        () => verifySource(fixture, target, engine),
      ],
      [`${engine.name} generated`, () => verifyPair(fixture, target, engine)],
    ]),
  ];
  for (const [label, verify] of stages) {
    try {
      verify();
      console.log(`PASS ${target}: ${label}`);
    } catch (error) {
      process.exitCode = 1;
      console.error(`FAIL ${target}: ${label}: ${error.message}`);
    }
  }
}
