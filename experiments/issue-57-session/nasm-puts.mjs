import { readFile } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const source = await readFile(
  new URL('./nasm-puts-unicode.asm', import.meta.url),
  'utf8'
);
const contract = {
  sources: { nasm: source },
  runs: [{ stdout: 'café, world\n' }],
};
assertBehavior(observeProgram, source, 'nasm', contract.runs);
const engines = [javascriptEngine()];
const [rustBinary] = process.argv.slice(2);
if (rustBinary) {
  engines.push(rustEngine(rustBinary));
}
for (const engine of engines) {
  verifySource(contract, 'nasm', engine);
  console.log(
    `${engine.name} verifies UTF-8 NASM puts output and ontology read-back`
  );
}
