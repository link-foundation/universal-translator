import { readFile } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const source = await readFile(
  new URL('./RocqLiteralOutput.v', import.meta.url),
  'utf8'
);
const contract = {
  source:
    'console.log("He said \\"café\\". C:\\\\my folder\\\\new.\\n");\nprocess.stdout.write("without newline");\n',
  sources: { rocq: source },
  runs: [{ stdout: 'He said "café". C:\\my folder\\new.\n\nwithout newline' }],
};
assertBehavior(observeProgram, source, 'rocq', contract.runs);
const [, , rust] = process.argv;
for (const engine of [
  javascriptEngine(),
  ...(rust ? [rustEngine(rust)] : []),
]) {
  verifySource(contract, 'rocq', engine);
  verifyPair(contract, 'rocq', engine);
  console.log(
    `${engine.name} verifies ordered native Rocq literal output and recursive ontology read-back`
  );
}
