import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const sql = readFileSync(
  new URL('./sqlite-integer-output.sql', import.meta.url),
  'utf8'
);
const source = `console.log(9007199254740991);
console.log(-7 % 4);
console.log((3 + 2) * (8 - 1));
console.log(-(9 - 3));
console.log(5 - (2 - 1));
console.log(0);`;
const runs = [{ stdout: '9007199254740991\n-3\n35\n-6\n4\n0\n' }];
const contract = { source, sources: { sql }, runs };
const [rust] = process.argv.slice(2);
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];

assertBehavior(observeProgram, sql, 'sql', runs);
assertBehavior(observeProgram, source, 'javascript', runs);
for (const engine of engines) {
  verifyPair(contract, 'sql', engine);
  verifySource(contract, 'sql', engine);
  console.log(
    `${engine.name} verified SQLite integer output and ontology read-back`
  );
}
