import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const extensions = { nasm: 'asm', gas: 's', arm64: 'arm64', llvm: 'll' };
const targets = Object.keys(extensions);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const readSource = (extension) =>
  readFileSync(
    new URL(
      `../../examples/rosetta/loops-break/draw-until-ten.${extension}`,
      import.meta.url
    ),
    'utf8'
  );
for (const [target, extension] of Object.entries(extensions)) {
  assert.equal(readSource(extension), task.sources[target]);
}
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  targets,
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));

for (const target of targets) {
  for (const { bound, values, error } of [
    { bound: 19, values: [10], error: /bound differs/u },
    { bound: 20, values: [0], error: /fixture exhaustion/u },
    { bound: 20, values: [10, 0], error: /unused random draws/u },
  ]) {
    assert.throws(
      () =>
        observeProgram(task.sources[target], target, {
          randomDraws: { bound, values },
        }),
      error
    );
  }
  console.log(`PASS ${target} validates native random draw replay`);
}

const llvm = task.sources.llvm;
const missingDeclaration = llvm.replace(
  'declare i64 @ut_host_random_below(i64)\n',
  ''
);
const wrongWidth = llvm.replaceAll(
  '@ut_host_random_below(i64',
  '@ut_host_random_below(i32'
);
const earlySecondDraw = '  %second = call i64 @ut_host_random_below(i64 20)\n';
const reorderedDraws = llvm
  .replace(earlySecondDraw, '')
  .replace('  %sample =', `${earlySecondDraw}  %sample =`);
const zeroBound = llvm.replaceAll(
  '@ut_host_random_below(i64 20)',
  '@ut_host_random_below(i64 0)'
);
assert.throws(
  () => observeProgram(zeroBound, 'llvm', {}),
  /machine random draw bound/u
);
for (const engine of engines) {
  for (const source of [
    missingDeclaration,
    wrongWidth,
    reorderedDraws,
    zeroBound,
  ]) {
    assert.notEqual(source, llvm);
    assert.throws(() => engine.translate(source, 'llvm', 'javascript'));
  }
  console.log(`PASS ${engine.name} rejects invalid LLVM draw proofs`);
}
