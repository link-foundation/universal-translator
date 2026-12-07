import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const llvm = readFileSync(
  new URL('llvm-printf-formats.ll', import.meta.url),
  'utf8'
);
const runs = [{ stdout: '-12\ncafé café\n' }];
const [rust] = process.argv.slice(2);
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];

assertBehavior(observeProgram, llvm, 'llvm', runs);
for (const engine of engines) {
  verifySource({ sources: { llvm }, runs }, 'llvm', engine);
}
console.log(
  `Native LLVM and ${engines.map(({ name }) => name).join(' and ')} agree for signed decimal, text and literal formats`
);
