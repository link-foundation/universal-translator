import { readFile } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const source = await readFile(
  new URL('./JasminUnicode.j', import.meta.url),
  'utf8'
);
const contract = {
  sources: { jvm: source },
  runs: [{ stdout: 'café 🌍\n' }],
};
assertBehavior(observeProgram, source, 'jvm', contract.runs);
const engines = [javascriptEngine()];
const [rustBinary] = process.argv.slice(2);
if (rustBinary) {
  engines.push(rustEngine(rustBinary));
}
for (const engine of engines) {
  verifySource(contract, 'jvm', engine);
  console.log(
    `${engine.name} verifies Unicode Jasmin println output and ontology read-back`
  );
}
