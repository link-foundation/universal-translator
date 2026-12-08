import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL('../../examples/programs/binary/Greeting𐐀.class', import.meta.url)
);
const stdout = 'native two words\n';
assertBehavior(observeProgram, source, 'jvm-class', [
  { args: ['two words'], stdout },
]);
console.log(`Native packaged JVM class stdout ${JSON.stringify(stdout)}`);
