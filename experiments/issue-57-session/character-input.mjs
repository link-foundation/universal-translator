import { runs, source } from './character-samples.mjs';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import {
  assembleJvm,
  observeProgram,
} from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [
  rust,
  targets = 'ada,bash,pascal,fortran,javascript,typescript,javascript@es5,python,python@2,go,rust,ruby,c,cpp,java,java@1.4,php,php@5,perl,nasm,gas,arm64,llvm,jvm,cil,wat',
] = process.argv.slice(2);
const engines = [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
];
for (const engine of engines) {
  for (const target of targets.split(',')) {
    try {
      verifyPair({ source, runs }, target, engine);
      console.log('PASS', engine.name, target);
    } catch (error) {
      console.error('FAIL', engine.name, target, error.stderr || error.message);
      process.exitCode = 1;
    }
  }
}

for (const [target, format] of [
  ['wat', 'wasm'],
  ['jvm', 'jvm-class'],
]) {
  if (!targets.split(',').includes(target)) {
    continue;
  }
  for (const writer of engines) {
    const directory = mkdtempSync(join(tmpdir(), 'character-input-'));
    try {
      const file = join(
        directory,
        target === 'wat' ? 'input.wat' : 'Program.j'
      );
      writeFileSync(file, writer.translate(source, 'javascript', target));
      let bytes;
      if (target === 'wat') {
        bytes = assembleWat(file);
      } else {
        assembleJvm(file, directory);
        bytes = readFileSync(join(directory, 'Program.class'));
      }
      assertBehavior(observeProgram, bytes, format, runs);
      for (const reader of engines) {
        const result = reader.binary(bytes, format);
        reader.assertMeaning(bytes, result, format);
        assertBehavior(observeProgram, result, 'javascript', runs);
        console.log('PASS', writer.name, format, reader.name);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
}
