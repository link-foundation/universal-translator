import { readFileSync } from 'node:fs';

import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const directory = new URL('../../examples/programs/binary/', import.meta.url);
const fixture = readFileSync(new URL('PrimitiveArrays.class', directory));
const stdout = '0\n-12\n4\n9\n3\n';
assertBehavior(observeProgram, fixture, 'jvm-class', [{ stdout }]);
console.log(`Native JVM stdout ${JSON.stringify(stdout)}`);

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
for (const engine of engines) {
  const source = engine.binary(fixture, 'jvm-class');
  engine.assertMeaning(fixture, source, 'jvm-class');
  assertBehavior(observeProgram, source, 'javascript', [{ stdout }]);
  console.log(`${engine.name} verifies native output and ontology read-back`);
}
