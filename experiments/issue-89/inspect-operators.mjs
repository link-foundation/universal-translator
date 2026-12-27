// Print the actual operator tree and emitted spelling for one signature.
import { createTranslator } from '../../js/src/index.js';
import {
  operatorProbes,
  probeProgram,
} from '../../scripts/parity/operators.mjs';
const [operator, signature, ...profiles] = process.argv.slice(2);
const probe = [...operatorProbes()].find(
  (p) => p.operator === operator && p.operands.join(',') === signature
);
if (!probe || !profiles.length) {
  throw new Error(
    'Expected operator, comma-separated operand types and profile names'
  );
}
const translator = createTranslator();
for (const profile of profiles) {
  try {
    const source = translator.fromMeta(probeProgram(probe), profile);
    const program = translator.toMeta(source, profile);
    const value = program.main.statements.find(
      (item) => item.kind === 'Print'
    )?.value;
    console.log(JSON.stringify({ profile, source, value }));
  } catch (error) {
    console.log(JSON.stringify({ profile, error: error.message }));
  }
}
