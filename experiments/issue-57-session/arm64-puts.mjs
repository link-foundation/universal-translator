import { readFile } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const source = await readFile(
  new URL('./arm64-puts.arm64', import.meta.url),
  'utf8'
);
const contract = {
  sources: { arm64: source },
  runs: [{ stdout: 'café 🌍\nagain\n' }],
};
assertBehavior(observeProgram, source, 'arm64', contract.runs);
const engines = [javascriptEngine()];
const [rustBinary] = process.argv.slice(2);
if (rustBinary) {
  engines.push(rustEngine(rustBinary));
}
for (const engine of engines) {
  verifySource(contract, 'arm64', engine);
  console.log(
    `${engine.name} verifies AArch64 UTF-8 puts output and ontology read-back`
  );
}
