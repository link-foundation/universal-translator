import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const llvm = readFileSync(
  new URL('llvm-branch-layout.ll', import.meta.url),
  'utf8'
);
const runs = [{ stdout: '-1\n1\n-2\n2\n' }];
const [rust] = process.argv.slice(2);
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];

const reordered = llvm.replace(
  'take_negative:\n  ret i64 -1\ntake_nonnegative:\n  ret i64 1',
  'take_nonnegative: ; preds = %entry\n  ret i64 1\n\ntake_negative:\n  ret i64 -1'
);
for (const source of [llvm, reordered]) {
  assertBehavior(observeProgram, source, 'llvm', runs);
  for (const engine of engines) {
    verifySource({ sources: { llvm: source }, runs }, 'llvm', engine);
  }
}
console.log(
  `Native LLVM and ${engines.map(({ name }) => name).join(' and ')} agree for both layouts, including NaN`
);
