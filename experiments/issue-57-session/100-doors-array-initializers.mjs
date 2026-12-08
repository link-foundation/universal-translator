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

const engines = [javascriptEngine()];
const [rustBinary] = process.argv.slice(2);
if (rustBinary) {
  engines.push(rustEngine(rustBinary));
}
assertBehavior(observeProgram, task.source, 'javascript', task.runs);
for (const [language, file] of [
  ['c', 'native.c'],
  ['rust', 'doors.rs'],
]) {
  const source = await readFile(
    new URL(`../../examples/rosetta/100-doors/${file}`, import.meta.url),
    'utf8'
  );
  if (source !== task.sources[language]) {
    throw new Error(
      `The authored ${language} source differs from the contract`
    );
  }
  assertBehavior(observeProgram, source, language, task.runs);
  console.log(`Native ${language} prints all ten squares`);
  for (const engine of engines) {
    verifySource(task, language, engine);
    verifyPair(task, language, engine);
    console.log(
      `${engine.name} verifies ${language} source, target and ontology read-back`
    );
  }
}

const tail = await readFile(
  new URL('./c-array-tail.c', import.meta.url),
  'utf8'
);
const tailContract = {
  sources: { c: tail },
  runs: [{ stdout: '-0\n0\n2.5\n0\n0\n' }],
};
assertBehavior(observeProgram, tail, 'c', tailContract.runs);
for (const engine of engines) {
  verifySource(tailContract, 'c', engine);
  console.log(
    `${engine.name} verifies explicit C values and implicit zero fill`
  );
}

const prefix = await readFile(
  new URL('./for-prefix-updates.c', import.meta.url),
  'utf8'
);
const prefixContract = {
  sources: { c: prefix },
  runs: [{ stdout: '1\n2\n3\n3\n2\n1\n' }],
};
assertBehavior(observeProgram, prefix, 'c', prefixContract.runs);
for (const engine of engines) {
  verifySource(prefixContract, 'c', engine);
  console.log(
    `${engine.name} verifies prefix increments and decrements in C loops`
  );
}
